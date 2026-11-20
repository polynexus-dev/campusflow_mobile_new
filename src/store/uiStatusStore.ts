import { create } from "zustand";

/**
 * Cross-screen UI flags that outlive a single screen. `sessionExpired` is set
 * just before the automatic logout so the login screen can explain *why* the
 * user is there instead of silently dropping them on it.
 */
interface UiStatusState {
  sessionExpired: boolean;
  setSessionExpired: (v: boolean) => void;
}

export const useUiStatusStore = create<UiStatusState>((set) => ({
  sessionExpired: false,
  setSessionExpired: (v) => set({ sessionExpired: v }),
}));
