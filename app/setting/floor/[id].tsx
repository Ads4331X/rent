import { Colors } from "@/constants/theme";
import {
  deleteFloor,
  getFloorDefaults,
  getFloorDetailWithId,
  updateFloorDefaults,
} from "@/services/floorServices";
import { scheduleMonthlyRentReminder } from "@/services/notificationServices";
import AntDesign from "@expo/vector-icons/AntDesign";
import Feather from "@expo/vector-icons/Feather";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

type Field = {
  key: string;
  label: string;
};

const FIELDS: Field[] = [
  { key: "rent", label: "Default Rent (NRS)" },
  { key: "water", label: "Default Water (NRS)" },
  { key: "garbage", label: "Default Garbage (NRS)" },
  { key: "electricityRate", label: "Electricity Rate (NRS/unit)" },
];

export default function FloorSettingPage() {
  const { id } = useLocalSearchParams();
  const floorId = useMemo(() => String(id ?? ""), [id]);

  const [form, setForm] = useState<Record<string, string>>({
    rent: "0",
    water: "0",
    garbage: "0",
    electricityRate: "0",
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [reminderDay, setReminderDay] = useState("1");
  const [reminderMsg, setReminderMsg] = useState("");

  const loadDefaults = async () => {
    setLoading(true);
    const res = await getFloorDefaults(floorId);
    if (res.success && res.data) {
      setForm({
        rent: String(res.data.rent),
        water: String(res.data.water),
        garbage: String(res.data.garbage),
        electricityRate: String(res.data.electricityRate),
      });
    } else if (res.error) {
      setError(res.error);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadDefaults();
  }, [floorId]);

  const handleChange = (key: string, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setSuccess("");
  };

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    setError("");
    setSuccess("");

    const res = await updateFloorDefaults(floorId, {
      rent: Number(form.rent) || 0,
      water: Number(form.water) || 0,
      garbage: Number(form.garbage) || 0,
      electricityRate: Number(form.electricityRate) || 0,
    });

    setSaving(false);
    if (!res.success) {
      setError(res.error ?? "Failed to save defaults");
      return;
    }
    setSuccess("Defaults saved successfully.");
  };

  const handleDelete = async () => {
    const res = await deleteFloor(Number(floorId));
    if (res.success) {
      router.replace("/");
    } else {
      setError(res.error ?? "Failed to delete floor");
    }
  };

  const handleSetReminder = async () => {
    const day = Math.max(1, Math.min(31, Number(reminderDay) || 1));
    const detail = await getFloorDetailWithId(floorId);
    const floorName = detail.success ? (detail.data?.name ?? "Floor") : "Floor";
    const id = await scheduleMonthlyRentReminder(floorName, day);
    setReminderMsg(`Reminder set for day ${day} (id: ${id})`);
  };

  const inputClass =
    "bg-slate-900 border border-slate-700 rounded-xl px-4 py-3 text-white mt-1";

  return (
    <SafeAreaView
      className="flex-1"
      style={{ backgroundColor: Colors.background }}
    >
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingBottom: 40 }}
        showsVerticalScrollIndicator={false}
      >
        <View className="px-4 pt-14 pb-6">
          <Pressable
            hitSlop={12}
            onPress={() => {
              if (router.canGoBack()) router.back();
              else router.replace("/(tabs)");
            }}
            className="self-start"
          >
            <AntDesign name="arrow-left" size={24} color="white" />
          </Pressable>

          <View className="flex-row items-center gap-3 mt-4">
            <View className="bg-rose-500/10 rounded-xl p-3">
              <Feather name="settings" size={20} color="#f43f5e" />
            </View>
            <View>
              <Text className="text-white text-2xl font-bold">Settings</Text>
              <Text className="text-slate-400">
                Floor defaults &amp; management
              </Text>
            </View>
          </View>
          <Text className="text-slate-500 text-xs mt-2">
            Floor ID: {floorId || "-"}
          </Text>
        </View>

        {loading ? (
          <ActivityIndicator color="#f43f5e" style={{ marginTop: 40 }} />
        ) : (
          <View className="px-4 gap-4">
            {/* Defaults card */}
            <View className="rounded-3xl bg-slate-800 border border-slate-700 p-4">
              <Text className="text-white text-[15px] font-semibold mb-1">
                Default Values
              </Text>
              <Text className="text-slate-400 text-xs mb-4">
                These auto-fill each month&apos;s bill.
              </Text>

              {FIELDS.map((field) => (
                <View key={field.key} className="mb-3">
                  <Text className="text-slate-300 text-sm">{field.label}</Text>
                  <TextInput
                    value={form[field.key]}
                    onChangeText={(t) => handleChange(field.key, t)}
                    keyboardType="numeric"
                    placeholder="0"
                    placeholderTextColor="#475569"
                    className={inputClass}
                  />
                </View>
              ))}

              <Pressable
                onPress={handleSave}
                disabled={saving}
                className="mt-2 bg-rose-600 active:bg-rose-700 rounded-xl py-4 items-center justify-center disabled:opacity-50"
              >
                {saving ? (
                  <ActivityIndicator color="white" />
                ) : (
                  <Text className="text-white font-bold">Save Defaults</Text>
                )}
              </Pressable>

              {!!success && (
                <Text className="text-emerald-400 text-sm mt-3">{success}</Text>
              )}
            </View>

            {/* Rent reminder */}
            <View className="rounded-3xl bg-slate-800 border border-slate-700 p-4">
              <Text className="text-white text-[15px] font-semibold mb-1">
                Rent Reminder
              </Text>
              <Text className="text-slate-400 text-xs mb-4">
                Schedule a monthly reminder for this floor.
              </Text>
              <TextInput
                value={reminderDay}
                onChangeText={setReminderDay}
                keyboardType="numeric"
                placeholder="Day of month"
                placeholderTextColor="#475569"
                className={inputClass}
              />
              <Pressable
                onPress={handleSetReminder}
                className="mt-2 bg-rose-600 active:bg-rose-700 rounded-xl py-4 items-center justify-center"
              >
                <Text className="text-white font-bold">Set Reminder</Text>
              </Pressable>
              {!!reminderMsg && (
                <Text className="text-emerald-400 text-sm mt-3">
                  {reminderMsg}
                </Text>
              )}
            </View>

            {/* Danger zone */}
            <View className="rounded-3xl bg-slate-800 border border-rose-500/30 p-4">
              <Text className="text-rose-400 text-[15px] font-semibold mb-1">
                Danger Zone
              </Text>
              <Text className="text-slate-400 text-xs mb-4">
                Permanently remove this floor and all its bills.
              </Text>
              <Pressable
                onPress={handleDelete}
                className="bg-rose-500/15 border border-rose-500/40 rounded-xl py-3 items-center justify-center"
              >
                <Text className="text-rose-400 font-bold">Delete Floor</Text>
              </Pressable>
            </View>

            {!!error && <Text className="text-red-500">{error}</Text>}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
