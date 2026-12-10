import {
  ACCENTS,
  buildPalette,
  type AccentKey,
  type Palette,
  type ResolvedMode,
  type ThemeMode,
} from "@/constants/theme";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useColorScheme } from "react-native";

const MODE_KEY = "rent.theme.mode";
const ACCENT_KEY = "rent.theme.accent";

type ThemeContextValue = {
  mode: ThemeMode;
  resolvedMode: ResolvedMode;
  palette: Palette;
  accent: AccentKey;
  ready: boolean;
  setMode: (mode: ThemeMode) => void;
  setAccent: (accent: AccentKey) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const systemScheme = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>("dark");
  const [accent, setAccentState] = useState<AccentKey>("rose");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [storedMode, storedAccent] = await Promise.all([
          AsyncStorage.getItem(MODE_KEY),
          AsyncStorage.getItem(ACCENT_KEY),
        ]);
        if (!active) return;
        if (
          storedMode === "light" ||
          storedMode === "dark" ||
          storedMode === "system"
        ) {
          setModeState(storedMode);
        }
        if (storedAccent && storedAccent in ACCENTS) {
          setAccentState(storedAccent as AccentKey);
        }
      } finally {
        if (active) setReady(true);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const setMode = useCallback((next: ThemeMode) => {
    setModeState(next);
    AsyncStorage.setItem(MODE_KEY, next).catch(() => {});
  }, []);

  const setAccent = useCallback((next: AccentKey) => {
    setAccentState(next);
    AsyncStorage.setItem(ACCENT_KEY, next).catch(() => {});
  }, []);

  const resolvedMode: ResolvedMode =
    mode === "system" ? (systemScheme === "light" ? "light" : "dark") : mode;

  const palette = useMemo(
    () => buildPalette(resolvedMode, accent),
    [resolvedMode, accent],
  );

  const value = useMemo(
    () => ({
      mode,
      resolvedMode,
      palette,
      accent,
      ready,
      setMode,
      setAccent,
    }),
    [mode, resolvedMode, palette, accent, ready, setMode, setAccent],
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme must be used inside a ThemeProvider");
  }
  return ctx;
}
