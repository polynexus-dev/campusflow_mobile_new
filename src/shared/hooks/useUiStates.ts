import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigation } from "expo-router";
import { httpClient } from "@/services/api/httpClient";
import { getErrorMessage } from "@/errors/errorHandler";
import { showToast } from "@/shared/ui/states/Toast";
import type { SaveStatusValue } from "@/shared/ui/states/Feedback";
import type { TransferItem } from "@/shared/ui/states/Feedback";

/**
 * Unsaved changes: intercepts back gestures, the Android back button and
 * router.back()/replace while `isDirty`, and shows <UnsavedChangesDialog>.
 *
 *   const guard = useUnsavedChanges(isDirty, { onSave });
 *   <UnsavedChangesDialog {...guard.dialogProps} itemName="leave request" />
 */
export const useUnsavedChanges = (isDirty: boolean, { onSave }: { onSave?: () => Promise<unknown> } = {}) => {
  const navigation = useNavigation();
  const [pendingAction, setPendingAction] = useState<any>(null);
  const [saving, setSaving] = useState(false);
  const bypass = useRef(false);

  useEffect(() => {
    const unsub = navigation.addListener("beforeRemove", (e: any) => {
      if (!isDirty || bypass.current) return;
      e.preventDefault();
      setPendingAction(e.data.action);
    });
    return unsub;
  }, [navigation, isDirty]);

  const leave = useCallback(() => {
    const action = pendingAction;
    setPendingAction(null);
    bypass.current = true;
    if (action) navigation.dispatch(action);
  }, [navigation, pendingAction]);

  return {
    dialogProps: {
      visible: !!pendingAction,
      saving,
      onStay: () => setPendingAction(null),
      onDiscard: leave,
      onSave: onSave
        ? async () => {
            setSaving(true);
            try {
              await onSave();
              leave();
            } catch (err) {
              setPendingAction(null);
              showToast(getErrorMessage(err), { kind: "error" });
            } finally {
              setSaving(false);
            }
          }
        : undefined,
    },
  };
};

/** Debounced autosave that reports idle → saving → saved | error | offline. */
export const useAutosave = (saveFn: () => Promise<unknown>, { delayMs = 1200 } = {}) => {
  const [status, setStatus] = useState<SaveStatusValue>("idle");
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(saveFn);
  latest.current = saveFn;

  const flush = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    setStatus("saving");
    try {
      await latest.current();
      setStatus("saved");
      setSavedAt(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
    } catch (err: any) {
      // No response at all → we're offline; anything else is a save error.
      setStatus(err?.statusCode === 500 && /network|no response/i.test(err?.message || "") ? "offline" : "error");
    }
  }, []);

  const save = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, delayMs);
  }, [flush, delayMs]);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  return { status, savedAt, save, retry: flush };
};

/**
 * Background processing: start a server job, poll its status, let the user
 * keep using the app, toast when done. Status endpoint returns
 * { status: "pending"|"running"|"done"|"failed", progress?, result_url?, error? }.
 */
export const useBackgroundJob = ({ intervalMs = 3000 } = {}) => {
  const [job, setJob] = useState<{ status: "idle" | "running" | "done" | "failed"; progress?: number | null; resultUrl?: string; error?: string }>({
    status: "idle",
  });
  const stopped = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      stopped.current = true;
      if (timer.current) clearTimeout(timer.current);
    },
    []
  );

  const start = useCallback(
    async ({ startRequest, statusUrl, label = "Your task" }: { startRequest: () => Promise<any>; statusUrl: (res: any) => string; label?: string }) => {
      stopped.current = false;
      setJob({ status: "running", progress: null });
      showToast(`${label} is being prepared. You can keep using the app.`);
      try {
        const res = await startRequest();
        const url = statusUrl(res);
        const poll = async () => {
          if (stopped.current) return;
          try {
            const { data } = await httpClient.get(url, { silent: true } as any);
            if (data.status === "done") {
              setJob({ status: "done", progress: 100, resultUrl: data.result_url });
              showToast(`${label} is ready.`, { kind: "success" });
              return;
            }
            if (data.status === "failed") {
              setJob({ status: "failed", error: data.error });
              showToast(`${label} failed: ${data.error || "please try again."}`, { kind: "error" });
              return;
            }
            setJob((j) => ({ ...j, progress: data.progress ?? j.progress }));
          } catch {
            /* transient — GlobalStatus shows connectivity; keep polling */
          }
          timer.current = setTimeout(poll, intervalMs);
        };
        poll();
      } catch (err) {
        setJob({ status: "failed", error: getErrorMessage(err) });
        showToast(getErrorMessage(err), { kind: "error" });
      }
    },
    [intervalMs]
  );

  return { ...job, start };
};

/**
 * Multi-file upload with real per-file progress, cancel and retry. Pair with
 * <TransferList items={t.items} onRetry={t.retry} onCancel={t.cancel} />.
 *
 *   const t = useTransfers((file, onProgress, signal) =>
 *     httpClient.post("api/docs/", toFormData(file), { onUploadProgress: onProgress, signal }));
 */
export const useTransfers = <F extends { name: string; size?: number }>(
  send: (file: F, onProgress: (e: { loaded: number; total?: number }) => void, signal: AbortSignal) => Promise<unknown>
) => {
  const [items, setItems] = useState<TransferItem[]>([]);
  const files = useRef<Record<string, F>>({});
  const ctrls = useRef<Record<string, AbortController>>({});

  const update = (id: string, patch: Partial<TransferItem>) => setItems((l) => l.map((i) => (i.id === id ? { ...i, ...patch } : i)));

  const run = useCallback(
    async (id: string) => {
      const ctrl = new AbortController();
      ctrls.current[id] = ctrl;
      update(id, { status: "active", loaded: 0, error: null });
      try {
        await send(files.current[id], (e) => update(id, { loaded: e.loaded, total: e.total ?? files.current[id].size }), ctrl.signal);
        update(id, { status: "done", loaded: files.current[id].size });
      } catch (err) {
        update(id, { status: "error", error: ctrl.signal.aborted ? "Cancelled" : getErrorMessage(err) });
      } finally {
        delete ctrls.current[id];
      }
    },
    [send]
  );

  const add = useCallback(
    async (list: F[]) => {
      const added = list.map((f) => {
        const id = `${f.name}-${Math.random().toString(36).slice(2, 7)}`;
        files.current[id] = f;
        return { id, name: f.name, total: f.size, loaded: 0, status: "queued" as const };
      });
      setItems((l) => [...l, ...added]);
      for (const it of added) await run(it.id); // one at a time on mobile data
    },
    [run]
  );

  return {
    items,
    add,
    retry: (i: TransferItem) => run(i.id),
    cancel: (i: TransferItem) => ctrls.current[i.id]?.abort(),
    failed: items.filter((i) => i.status === "error").map((i) => ({ id: i.id, name: i.name, reason: i.error || undefined })),
    succeeded: items.filter((i) => i.status === "done").length,
  };
};
