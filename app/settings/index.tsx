import {
  ACCENTS,
  type AccentKey,
  type ThemeMode,
} from "@/constants/theme";
import { useTheme } from "@/lib/ThemeContext";
import {
  AppSettings,
  getAppSettings,
  saveAppSettings,
} from "@/services/settingsServices";
import { supabase } from "@/lib/supabase";
import AntDesign from "@expo/vector-icons/AntDesign";
import Feather from "@expo/vector-icons/Feather";
import { router } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import {
  Pressable,
  ScrollView,
  Switch,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const DEFAULT_SETTINGS: AppSettings = {
  language: "en",
  currency: "NPR",
  numberFormat: "lakh",
  notifications: {
    enabled: true,
    rentReminder: true,
    electricityReminder: true,
    paymentReminder: true,
    dueDateReminder: true,
    recurringReminder: true,
    calendarReminder: true,
  },
};

type NotificationKey = keyof NonNullable<AppSettings["notifications"]>;

const NOTIFICATION_ROWS: {
  key: NotificationKey;
  label: string;
  desc: string;
}[] = [
  { key: "rentReminder", label: "Rent reminders", desc: "Monthly rent due alerts" },
  {
    key: "electricityReminder",
    label: "Electricity reminders",
    desc: "When the electricity bill is due",
  },
  {
    key: "paymentReminder",
    label: "Payment reminders",
    desc: "Outstanding payment alerts",
  },
  {
    key: "dueDateReminder",
    label: "Due-date reminders",
    desc: "Remind before a bill is due",
  },
  {
    key: "recurringReminder",
    label: "Recurring payments",
    desc: "Fixed monthly charge alerts",
  },
  {
    key: "calendarReminder",
    label: "Calendar events",
    desc: "Reminders from the calendar",
  },
];

function mergeSettings(partial: any): AppSettings {
  return {
    ...DEFAULT_SETTINGS,
    ...partial,
    notifications: {
      ...DEFAULT_SETTINGS.notifications,
      ...(partial?.notifications ?? {}),
    } as AppSettings["notifications"],
  };
}

export default function SettingsScreen() {
  const { palette, mode, setMode, accent, setAccent } = useTheme();
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [savedNote, setSavedNote] = useState("");

  useEffect(() => {
    (async () => {
      const res = await getAppSettings();
      if (res.success && res.data) setSettings(mergeSettings(res.data));
    })();
  }, []);

  const persist = (next: AppSettings, note = "Saved") => {
    setSettings(next);
    setSavedNote(note);
    saveAppSettings(next).catch(() => {});
  };

  const update = (patch: Partial<AppSettings>) =>
    persist(mergeSettings({ ...settings, ...patch }));

  const updateNotification = (key: NotificationKey, value: boolean) => {
    const notifications = {
      ...(settings.notifications ?? DEFAULT_SETTINGS.notifications),
      [key]: value,
    };
    persist(mergeSettings({ ...settings, notifications }));
  };

  const notifications = (settings.notifications ??
    DEFAULT_SETTINGS.notifications)!;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: palette.background }}>
      <View className="px-4 pt-4 flex-row items-center gap-3">
        <Pressable onPress={() => router.back()} hitSlop={8}>
          <AntDesign name="arrow-left" size={24} color={palette.text} />
        </Pressable>
        <Text style={{ color: palette.text }} className="text-2xl font-bold">
          Settings
        </Text>
      </View>

      <ScrollView
        className="px-4 mt-5"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 40 }}
      >
        {/* APPEARANCE */}
        <Section title="Appearance" palette={palette}>
          <Text style={{ color: palette.subtext }} className="text-xs mb-2">
            Theme
          </Text>
          <Segmented
            palette={palette}
            options={[
              { value: "light", label: "Light" },
              { value: "dark", label: "Dark" },
              { value: "system", label: "System" },
            ]}
            value={mode}
            onChange={(v) => setMode(v as ThemeMode)}
          />

          <Text style={{ color: palette.subtext }} className="text-xs mt-4 mb-2">
            Accent color
          </Text>
          <View className="flex-row flex-wrap gap-3">
            {(Object.keys(ACCENTS) as AccentKey[]).map((key) => {
              const selected = accent === key;
              return (
                <Pressable
                  key={key}
                  onPress={() => setAccent(key)}
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 17,
                    backgroundColor: ACCENTS[key],
                    borderWidth: 3,
                    borderColor: selected ? palette.text : "transparent",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  {selected && (
                    <AntDesign name="check" size={16} color="#fff" />
                  )}
                </Pressable>
              );
            })}
          </View>
        </Section>

        {/* FIXED RATES */}
        <Pressable
          onPress={() => router.push("/settings/rates")}
          style={{
            backgroundColor: palette.surface,
            borderColor: palette.border,
            borderWidth: 1,
            borderRadius: 16,
            padding: 16,
            marginTop: 14,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <View className="flex-row items-center gap-3">
            <View
              style={{
                backgroundColor: palette.primarySoft,
                borderRadius: 12,
                padding: 10,
              }}
            >
              <Feather name="tag" size={18} color={palette.primary} />
            </View>
            <View>
              <Text style={{ color: palette.text }} className="font-semibold">
                Fixed Rates &amp; Pricing
              </Text>
              <Text style={{ color: palette.subtext }} className="text-xs mt-0.5">
                Electricity, rent and recurring charges
              </Text>
            </View>
          </View>
          <Feather name="chevron-right" size={20} color={palette.muted} />
        </Pressable>

        {/* NOTIFICATIONS */}
        <Section title="Notifications" palette={palette}>
          <ToggleRow
            palette={palette}
            label="Enable notifications"
            desc="Master switch for all alerts"
            value={!!notifications.enabled}
            onChange={(v) => updateNotification("enabled", v)}
          />
          <View
            style={{ opacity: notifications.enabled ? 1 : 0.45 }}
            pointerEvents={notifications.enabled ? "auto" : "none"}
          >
            {NOTIFICATION_ROWS.map((row) => (
              <ToggleRow
                key={row.key}
                palette={palette}
                label={row.label}
                desc={row.desc}
                value={!!notifications[row.key]}
                onChange={(v) => updateNotification(row.key, v)}
              />
            ))}
          </View>
          <Pressable
            onPress={() => router.push("/settings/notifications")}
            className="mt-3 flex-row items-center justify-between"
          >
            <Text style={{ color: palette.primary }} className="text-sm font-medium">
              Notification history
            </Text>
            <Feather name="chevron-right" size={18} color={palette.primary} />
          </Pressable>
        </Section>

        {/* GENERAL */}
        <Section title="General" palette={palette}>
          <Text style={{ color: palette.subtext }} className="text-xs mb-2">
            Language
          </Text>
          <Segmented
            palette={palette}
            options={[
              { value: "en", label: "English" },
              { value: "np", label: "नेपाली" },
            ]}
            value={settings.language ?? "en"}
            onChange={(v) => update({ language: v as "en" | "np" })}
          />

          <Text style={{ color: palette.subtext }} className="text-xs mt-4 mb-2">
            Currency
          </Text>
          <View
            style={{
              backgroundColor: palette.surfaceAlt,
              borderColor: palette.border,
              borderWidth: 1,
              borderRadius: 12,
              paddingHorizontal: 14,
              paddingVertical: 12,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <Text style={{ color: palette.text }} className="font-medium">
              Nepalese Rupee
            </Text>
            <Text style={{ color: palette.subtext }}>NPR (Rs.)</Text>
          </View>

          <Text style={{ color: palette.subtext }} className="text-xs mt-4 mb-2">
            Number format
          </Text>
          <Segmented
            palette={palette}
            options={[
              { value: "comma", label: "1,000,000" },
              { value: "lakh", label: "10,00,000" },
            ]}
            value={settings.numberFormat ?? "lakh"}
            onChange={(v) => update({ numberFormat: v as "comma" | "lakh" })}
          />

          <Text style={{ color: palette.muted }} className="text-[11px] mt-4">
            All dates use the Nepali Bikram Sambat calendar.
          </Text>
        </Section>

        {/* ACCOUNT */}
        <Section title="Account" palette={palette}>
          <Pressable
            onPress={() => router.push("/profile")}
            className="flex-row items-center justify-between py-1"
          >
            <View className="flex-row items-center gap-3">
              <Feather name="user" size={18} color={palette.subtext} />
              <Text style={{ color: palette.text }}>Edit profile</Text>
            </View>
            <Feather name="chevron-right" size={18} color={palette.muted} />
          </Pressable>
        </Section>

        {/* DANGER / SIGN OUT */}
        <Pressable
          onPress={() => supabase.auth.signOut()}
          style={{
            borderColor: palette.dangerSoft,
            borderWidth: 1,
            backgroundColor: palette.dangerSoft,
            borderRadius: 16,
            paddingVertical: 14,
            marginTop: 14,
            alignItems: "center",
          }}
        >
          <Text style={{ color: palette.danger }} className="font-semibold">
            Sign out
          </Text>
        </Pressable>

        {!!savedNote && (
          <Text style={{ color: palette.success }} className="text-center text-xs mt-4">
            {savedNote}
          </Text>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function Section({
  title,
  palette,
  children,
}: {
  title: string;
  palette: ReturnType<typeof useTheme>["palette"];
  children: ReactNode;
}) {
  return (
    <View
      style={{
        backgroundColor: palette.surface,
        borderColor: palette.border,
        borderWidth: 1,
        borderRadius: 16,
        padding: 16,
        marginTop: 14,
      }}
    >
      <Text
        style={{ color: palette.muted }}
        className="text-[11px] font-semibold uppercase tracking-wider mb-3"
      >
        {title}
      </Text>
      {children}
    </View>
  );
}

function Segmented({
  options,
  value,
  onChange,
  palette,
}: {
  options: { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
  palette: ReturnType<typeof useTheme>["palette"];
}) {
  return (
    <View
      style={{
        flexDirection: "row",
        backgroundColor: palette.surfaceAlt,
        borderRadius: 12,
        padding: 4,
        gap: 4,
      }}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            onPress={() => onChange(opt.value)}
            style={{
              flex: 1,
              paddingVertical: 9,
              borderRadius: 9,
              backgroundColor: active ? palette.primary : "transparent",
              alignItems: "center",
            }}
          >
            <Text
              style={{ color: active ? palette.onPrimary : palette.subtext }}
              className="text-sm font-medium"
            >
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function ToggleRow({
  label,
  desc,
  value,
  onChange,
  palette,
}: {
  label: string;
  desc?: string;
  value: boolean;
  onChange: (value: boolean) => void;
  palette: ReturnType<typeof useTheme>["palette"];
}) {
  return (
    <View className="flex-row items-center justify-between py-2">
      <View className="flex-1 pr-3">
        <Text style={{ color: palette.text }} className="text-sm font-medium">
          {label}
        </Text>
        {!!desc && (
          <Text style={{ color: palette.subtext }} className="text-xs mt-0.5">
            {desc}
          </Text>
        )}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ false: palette.border, true: palette.primary }}
        thumbColor="#FFFFFF"
      />
    </View>
  );
}
