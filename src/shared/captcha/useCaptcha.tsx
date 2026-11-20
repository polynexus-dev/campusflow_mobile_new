import React, { useCallback, useRef, useState } from "react";
import { View, Text, TouchableOpacity, ActivityIndicator, StyleSheet } from "react-native";
import { WebView, WebViewMessageEvent } from "react-native-webview";
import { ENV } from "@/config/env";
import { COLORS } from "@/shared/theme/colors";

/**
 * Cap CAPTCHA for the app. The backend replies `captcha_required: true` when a
 * request needs a token (login after a few failed attempts, parent-link
 * requests). We show the backend's /captcha/ page in a WebView, get the token
 * back as a message, and retry the request with `cap_token`.
 *
 *   const { withCaptcha, captchaView } = useCaptcha();
 *   await withCaptcha((cap_token) => authApi.login({ username, password, cap_token }));
 *   ...render {captchaView} last inside the screen's root View (it's an overlay,
 *   so it also works inside an open Modal).
 */

// Only the "refused for a missing/invalid token" reply carries this code. A
// failed login may also say captcha_required: true (= the next try needs one),
// but retrying the same wrong password with a token would be pointless.
export const isCaptchaRequired = (err: any): boolean => err?.data?.code === "captcha_required";

export class CaptchaCancelled extends Error {
  constructor() {
    super("Security check cancelled.");
    this.name = "CaptchaCancelled";
  }
}

type Pending = { resolve: (token: string) => void; reject: (err: Error) => void };

export const useCaptcha = () => {
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef<Pending | null>(null);

  const finish = useCallback((result: { token?: string; error?: Error }) => {
    const p = pending.current;
    pending.current = null;
    setVisible(false);
    setError("");
    if (!p) return;
    if (result.error) p.reject(result.error);
    else p.resolve(result.token || "");
  }, []);

  const requestToken = useCallback(
    () =>
      new Promise<string>((resolve, reject) => {
        pending.current?.reject(new CaptchaCancelled());
        pending.current = { resolve, reject };
        setError("");
        setVisible(true);
      }),
    []
  );

  /** Run `call` without a token; if the server asks for one, solve and retry once. */
  const withCaptcha = useCallback(
    async <T,>(call: (capToken?: string) => Promise<T>): Promise<T> => {
      try {
        return await call();
      } catch (err) {
        if (!isCaptchaRequired(err)) throw err;
        const token = await requestToken();
        return call(token || undefined);
      }
    },
    [requestToken]
  );

  const onMessage = (event: WebViewMessageEvent) => {
    let msg: any;
    try {
      msg = JSON.parse(event.nativeEvent.data);
    } catch {
      return;
    }
    if (msg?.type === "cap-token" && msg.token) finish({ token: msg.token });
    else if (msg?.type === "cap-disabled") finish({ token: "" });
    else if (msg?.type === "cap-error") setError(msg.message || "Could not complete the check.");
  };

  const captchaView = visible ? (
    <View style={styles.overlay}>
      <View style={styles.sheet}>
        <View style={styles.header}>
          <Text style={styles.title}>Security check</Text>
          <TouchableOpacity onPress={() => finish({ error: new CaptchaCancelled() })} hitSlop={10}>
            <Text style={styles.cancel}>Cancel</Text>
          </TouchableOpacity>
        </View>
        <WebView
          source={{ uri: `${ENV.DEFAULT_PUBLIC_API.replace(/\/$/, "")}/captcha/` }}
          onMessage={onMessage}
          style={styles.webview}
          startInLoadingState
          renderLoading={() => <ActivityIndicator style={StyleSheet.absoluteFill} color={COLORS.primary} />}
          onError={() => setError("Couldn't load the security check. Check your connection.")}
        />
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </View>
    </View>
  ) : null;

  return { withCaptcha, requestToken, captchaView };
};

const styles = StyleSheet.create({
  overlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    padding: 20,
    zIndex: 1000,
    elevation: 1000,
  },
  sheet: { backgroundColor: "#FFFFFF", borderRadius: 16, overflow: "hidden", height: 320 },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
  },
  title: { fontSize: 16, fontWeight: "700", color: "#1f2937" },
  cancel: { fontSize: 14, fontWeight: "600", color: COLORS.primary },
  webview: { flex: 1 },
  error: { color: COLORS.error, fontSize: 12, padding: 12, textAlign: "center" },
});
