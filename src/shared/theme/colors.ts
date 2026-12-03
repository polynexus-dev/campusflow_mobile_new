export const COLORS = {
  // Brand Colors (Modern Indigo-Violet Design System)
  primary: "#5300B7",
  primaryDark: "#3F008D",
  secondary: "#7E22CE",
  accent: "#5300B7",

  // Neutral Colors
  background: "#F8FAFC",
  surface: "#F4F3F6",
  surfaceDark: "#E8E6EE",
  border: "#DCD9E4",

  // Text Colors (High-Contrast)
  text: "#0F172A",
  textSecondary: "#334155",
  textMuted: "#64748B",

  // Status Colors
  success: "#006C4A",
  warning: "#B45309",
  error: "#B91C1C",
  info: "#2563EB",

  // Overlays / Highlights
  white: "#FFFFFF",
  transparent: "transparent",
  overlay: "rgba(83, 0, 183, 0.35)",
  glass: "rgba(248, 250, 252, 0.92)",
} as const;

export type ThemeColors = typeof COLORS;
export default COLORS;
