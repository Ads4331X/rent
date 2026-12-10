import { Platform } from "react-native";

export type ThemeMode = "light" | "dark" | "system";
export type ResolvedMode = "light" | "dark";

/** Accent colors available in Settings → Appearance. */
export const ACCENTS = {
  rose: "#E11D48",
  indigo: "#4F46E5",
  emerald: "#059669",
  amber: "#D97706",
  sky: "#0284C7",
  violet: "#7C3AED",
} as const;

export type AccentKey = keyof typeof ACCENTS;

export type Palette = {
  mode: ResolvedMode;
  primary: string;
  primarySoft: string;
  onPrimary: string;
  background: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  text: string;
  subtext: string;
  muted: string;
  inputBg: string;
  placeholder: string;
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSoft: string;
  info: string;
  overlay: string;
  tabBar: string;
  tabInactive: string;
};

export function buildPalette(mode: ResolvedMode, accent: AccentKey): Palette {
  const dark = mode === "dark";
  const primary = ACCENTS[accent];
  return {
    mode,
    primary,
    primarySoft: `${primary}26`,
    onPrimary: "#FFFFFF",
    background: dark ? "#0B1220" : "#F6F8FB",
    surface: dark ? "#111C2E" : "#FFFFFF",
    surfaceAlt: dark ? "#16243A" : "#EEF2F7",
    border: dark ? "#22344D" : "#E2E8F0",
    text: dark ? "#F1F5F9" : "#0F172A",
    subtext: dark ? "#94A3B8" : "#475569",
    muted: dark ? "#64748B" : "#94A3B8",
    inputBg: dark ? "#0B1220" : "#FFFFFF",
    placeholder: dark ? "#64748B" : "#94A3B8",
    success: dark ? "#34D399" : "#059669",
    successSoft: dark ? "#34D39926" : "#0596691A",
    warning: dark ? "#FBBF24" : "#D97706",
    warningSoft: dark ? "#FBBF2426" : "#D977061A",
    danger: dark ? "#FB7185" : "#E11D48",
    dangerSoft: dark ? "#FB718526" : "#E11D481A",
    info: dark ? "#38BDF8" : "#0284C7",
    overlay: "rgba(2,6,23,0.6)",
    tabBar: dark ? "#0B1220" : "#FFFFFF",
    tabInactive: dark ? "#64748B" : "#94A3B8",
  };
}

/**
 * Legacy palette used by older screens/components. Kept for backwards
 * compatibility while screens migrate to the ThemeProvider.
 */
export const Colors = {
  primary: "#E11D48",
  background: "#0B1220",
  card: "#111C2E",
  border: "#22344D",
  inputBg: "#0B1220",
  placeholder: "#64748B",
  label: "#94A3B8",
  text: "#F1F5F9",
  subtext: "#64748B",
  icon: "#64748B",
  pending: "red",
  noPending: "green",
  light: {
    text: "#0F172A",
    background: "#F6F8FB",
    tint: "#E11D48",
    icon: "#475569",
    tabIconDefault: "#94A3B8",
    tabIconSelected: "#E11D48",
  },
  dark: {
    text: "#F1F5F9",
    background: "#0B1220",
    tint: "#E11D48",
    icon: "#94A3B8",
    tabIconDefault: "#64748B",
    tabIconSelected: "#E11D48",
  },
};

export const Input = {
  inputContainer:
    "flex-row items-center gap-3 rounded-2xl border border-slate-700 bg-slate-900 px-4 h-14",
  inputStyle: "flex-1 text-white ",
  labelStyle: "mb-2 text-sm font-medium text-white",
};

export const OtherLogin = {
  socialButton: "rounded-2xl border border-slate-700 bg-slate-900 p-3",
};

export const Fonts = Platform.select({
  ios: {
    sans: "system-ui",
    serif: "ui-serif",
    rounded: "ui-rounded",
    mono: "ui-monospace",
  },
  default: {
    sans: "normal",
    serif: "serif",
    rounded: "normal",
    mono: "monospace",
  },
  web: {
    sans: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    serif: "Georgia, 'Times New Roman', serif",
    rounded:
      "'SF Pro Rounded', 'Hiragino Maru Gothic ProN', Meiryo, 'MS PGothic', sans-serif",
    mono: "SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace",
  },
});
