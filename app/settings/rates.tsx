import NepaliDatePicker from "@/components/ui/NepaliDatePicker";
import { formatNepaliDate } from "@/lib/nepaliCalendar";
import { useTheme } from "@/lib/ThemeContext";
import {
  FixedRate,
  createFixedRate,
  deleteFixedRate,
  getFixedRates,
  setFixedRateActive,
  updateFixedRate,
} from "@/services/settingsServices";
import AntDesign from "@expo/vector-icons/AntDesign";
import Feather from "@expo/vector-icons/Feather";
import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const CATEGORIES = [
  "Electricity",
  "Rent",
  "Water",
  "Internet",
  "Maintenance",
  "Garbage",
  "Service",
  "Parking",
  "Other",
];

const CATEGORY_ICON: Record<string, any> = {
  Electricity: "zap",
  Rent: "home",
  Water: "droplet",
  Internet: "wifi",
  Maintenance: "tool",
  Garbage: "trash-2",
  Service: "briefcase",
  Parking: "map-pin",
  Other: "tag",
};

type FormState = {
  name: string;
  category: string;
  amount: string;
  unit: "month" | "unit";
  effectiveDate: Date;
  description: string;
  active: boolean;
};

const emptyForm = (): FormState => ({
  name: "",
  category: "Electricity",
  amount: "",
  unit: "month",
  effectiveDate: new Date(),
  description: "",
  active: true,
});

export default function FixedRatesScreen() {
  const { palette } = useTheme();
  const [rates, setRates] = useState<FixedRate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [modalVisible, setModalVisible] = useState(false);
  const [editing, setEditing] = useState<FixedRate | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm());
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [pickerVisible, setPickerVisible] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await getFixedRates();
    setRates(Array.isArray(res.data) ? res.data : []);
    setError(res.success ? "" : (res.error ?? ""));
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openAdd = () => {
    setEditing(null);
    setForm(emptyForm());
    setFormError("");
    setModalVisible(true);
  };

  const openEdit = (rate: FixedRate) => {
    setEditing(rate);
    setForm({
      name: rate.name,
      category: rate.category,
      amount: String(rate.amount),
      unit: rate.unit,
      effectiveDate: rate.effectiveDate
        ? new Date(rate.effectiveDate)
        : new Date(),
      description: rate.description ?? "",
      active: rate.active,
    });
    setFormError("");
    setModalVisible(true);
  };

  const handleSave = async () => {
    if (saving) return;
    if (!form.name.trim()) {
      setFormError("Name is required");
      return;
    }
    const amount = Number(form.amount);
    if (!Number.isFinite(amount) || amount < 0) {
      setFormError("Enter a valid amount");
      return;
    }
    setFormError("");
    setSaving(true);

    const payload = {
      name: form.name.trim(),
      category: form.category,
      amount,
      unit: form.unit,
      effectiveDate: form.effectiveDate.toISOString().slice(0, 10),
      description: form.description,
      active: form.active,
    };

    const res = editing
      ? await updateFixedRate(editing.id, payload)
      : await createFixedRate(payload);

    setSaving(false);
    if (!res.success) {
      setFormError(res.error ?? "Failed to save rate");
      return;
    }
    setModalVisible(false);
    load();
  };

  const confirmDelete = (rate: FixedRate) => {
    Alert.alert(
      "Delete rate",
      `Delete "${rate.name}"? Historical bills keep their saved amounts.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            await deleteFixedRate(rate.id);
            load();
          },
        },
      ],
    );
  };

  const toggleActive = async (rate: FixedRate) => {
    setRates((prev) =>
      prev.map((r) => (r.id === rate.id ? { ...r, active: !r.active } : r)),
    );
    await setFixedRateActive(rate.id, !rate.active);
  };

  const inputStyle = {
    backgroundColor: palette.inputBg,
    borderColor: palette.border,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: palette.text,
    marginTop: 6,
  } as const;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: palette.background }}>
      <View className="px-4 pt-4 flex-row items-center justify-between">
        <View className="flex-row items-center gap-3">
          <Pressable onPress={() => router.back()} hitSlop={8}>
            <AntDesign name="arrow-left" size={24} color={palette.text} />
          </Pressable>
          <Text style={{ color: palette.text }} className="text-2xl font-bold">
            Fixed Rates
          </Text>
        </View>
        <Pressable
          onPress={openAdd}
          style={{ backgroundColor: palette.primary, borderRadius: 12 }}
          className="flex-row items-center gap-1 px-3 py-2"
        >
          <AntDesign name="plus" size={16} color="#fff" />
          <Text className="text-white text-sm font-semibold">Add</Text>
        </Pressable>
      </View>

      <ScrollView
        className="px-4 mt-4"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 40 }}
      >
        <View
          style={{
            backgroundColor: palette.primarySoft,
            borderColor: palette.border,
            borderWidth: 1,
            borderRadius: 14,
            padding: 14,
          }}
        >
          <Text style={{ color: palette.text }} className="text-sm font-semibold mb-1">
            Defaults for future bills
          </Text>
          <Text style={{ color: palette.subtext }} className="text-xs leading-5">
            These rates are applied automatically to new bills. Changing a rate
            never alters bills or payments that were already recorded.
          </Text>
        </View>

        {loading ? (
          <ActivityIndicator color={palette.primary} style={{ marginTop: 40 }} />
        ) : error ? (
          <View
            style={{
              backgroundColor: palette.dangerSoft,
              borderColor: palette.danger,
              borderWidth: 1,
              borderRadius: 14,
              padding: 16,
              marginTop: 16,
            }}
          >
            <Text style={{ color: palette.danger }} className="text-sm font-semibold mb-1">
              Couldn&apos;t load rates
            </Text>
            <Text style={{ color: palette.subtext }} className="text-xs">
              {error}. Run supabase/migrations/0004_fixed_rates.sql in the SQL
              editor.
            </Text>
          </View>
        ) : rates.length === 0 ? (
          <View className="items-center justify-center py-16">
            <Feather name="tag" size={28} color={palette.muted} />
            <Text style={{ color: palette.subtext }} className="mt-3">
              No fixed rates yet.
            </Text>
            <Pressable onPress={openAdd} className="mt-3">
              <Text style={{ color: palette.primary }} className="font-semibold">
                Add your first rate
              </Text>
            </Pressable>
          </View>
        ) : (
          <View className="mt-4 gap-3">
            {rates.map((rate) => (
              <View
                key={rate.id}
                style={{
                  backgroundColor: palette.surface,
                  borderColor: palette.border,
                  borderWidth: 1,
                  borderRadius: 16,
                  padding: 14,
                  opacity: rate.active ? 1 : 0.55,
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
                    <Feather
                      name={CATEGORY_ICON[rate.category] ?? "tag"}
                      size={18}
                      color={palette.primary}
                    />
                  </View>
                  <View className="flex-1">
                    <Text style={{ color: palette.text }} className="font-semibold">
                      {rate.name}
                    </Text>
                    <Text style={{ color: palette.subtext }} className="text-xs mt-0.5">
                      {rate.category} ·{" "}
                      {rate.unit === "unit" ? "per unit" : "per month"}
                    </Text>
                  </View>
                  <View className="items-end">
                    <Text style={{ color: palette.text }} className="font-bold">
                      Rs {rate.amount.toLocaleString()}
                    </Text>
                    <Text style={{ color: palette.muted }} className="text-[11px]">
                      {rate.unit === "unit" ? "/unit" : "/month"}
                    </Text>
                  </View>
                </View>

                <View className="flex-row items-center justify-between mt-3">
                  <Text style={{ color: palette.muted }} className="text-[11px]">
                    Effective {formatNepaliDate(rate.effectiveDate)}
                  </Text>
                  <View className="flex-row items-center gap-4">
                    <Switch
                      value={rate.active}
                      onValueChange={() => toggleActive(rate)}
                      trackColor={{ false: palette.border, true: palette.primary }}
                      thumbColor="#fff"
                    />
                    <Pressable onPress={() => openEdit(rate)} hitSlop={8}>
                      <Feather name="edit-2" size={16} color={palette.subtext} />
                    </Pressable>
                    <Pressable onPress={() => confirmDelete(rate)} hitSlop={8}>
                      <Feather name="trash-2" size={16} color={palette.danger} />
                    </Pressable>
                  </View>
                </View>
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      {/* Add / Edit modal */}
      <Modal
        visible={modalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setModalVisible(false)}
      >
        <Pressable
          style={{ flex: 1, backgroundColor: palette.overlay, justifyContent: "flex-end" }}
          onPress={() => setModalVisible(false)}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={{
              backgroundColor: palette.surface,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              padding: 20,
              maxHeight: "90%",
            }}
          >
            <View className="items-center pb-3">
              <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: palette.border }} />
            </View>
            <Text style={{ color: palette.text }} className="text-xl font-bold mb-4">
              {editing ? "Edit rate" : "New rate"}
            </Text>

            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={{ color: palette.subtext }} className="text-xs">Name</Text>
              <TextInput
                value={form.name}
                onChangeText={(t) => setForm((f) => ({ ...f, name: t }))}
                placeholder="e.g. Electricity rate"
                placeholderTextColor={palette.placeholder}
                style={inputStyle}
              />

              <Text style={{ color: palette.subtext }} className="text-xs mt-4">Category</Text>
              <View className="flex-row flex-wrap gap-2 mt-2">
                {CATEGORIES.map((c) => {
                  const active = form.category === c;
                  return (
                    <Pressable
                      key={c}
                      onPress={() => setForm((f) => ({ ...f, category: c }))}
                      style={{
                        paddingHorizontal: 12,
                        paddingVertical: 7,
                        borderRadius: 10,
                        borderWidth: 1,
                        borderColor: active ? palette.primary : palette.border,
                        backgroundColor: active ? palette.primarySoft : palette.surfaceAlt,
                      }}
                    >
                      <Text
                        style={{ color: active ? palette.primary : palette.subtext }}
                        className="text-xs"
                      >
                        {c}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View className="flex-row gap-3 mt-4">
                <View className="flex-1">
                  <Text style={{ color: palette.subtext }} className="text-xs">Amount (NPR)</Text>
                  <TextInput
                    value={form.amount}
                    onChangeText={(t) => setForm((f) => ({ ...f, amount: t }))}
                    keyboardType="numeric"
                    placeholder="0"
                    placeholderTextColor={palette.placeholder}
                    style={inputStyle}
                  />
                </View>
                <View className="flex-1">
                  <Text style={{ color: palette.subtext }} className="text-xs">Unit</Text>
                  <View className="flex-row gap-2 mt-1.5">
                    {(["month", "unit"] as const).map((u) => {
                      const active = form.unit === u;
                      return (
                        <Pressable
                          key={u}
                          onPress={() => setForm((f) => ({ ...f, unit: u }))}
                          style={{
                            flex: 1,
                            paddingVertical: 11,
                            borderRadius: 12,
                            borderWidth: 1,
                            borderColor: active ? palette.primary : palette.border,
                            backgroundColor: active ? palette.primarySoft : palette.inputBg,
                            alignItems: "center",
                          }}
                        >
                          <Text
                            style={{ color: active ? palette.primary : palette.subtext }}
                            className="text-xs"
                          >
                            {u === "month" ? "/month" : "/unit"}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              </View>

              <Text style={{ color: palette.subtext }} className="text-xs mt-4">Effective date (BS)</Text>
              <Pressable
                onPress={() => setPickerVisible(true)}
                style={{
                  ...inputStyle,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                }}
              >
                <Text style={{ color: palette.text }}>
                  {formatNepaliDate(form.effectiveDate, { devanagari: true })}
                </Text>
                <Feather name="calendar" size={16} color={palette.subtext} />
              </Pressable>

              <Text style={{ color: palette.subtext }} className="text-xs mt-4">Description (optional)</Text>
              <TextInput
                value={form.description}
                onChangeText={(t) => setForm((f) => ({ ...f, description: t }))}
                placeholder="Notes about this rate"
                placeholderTextColor={palette.placeholder}
                style={inputStyle}
              />

              <View className="flex-row items-center justify-between mt-4">
                <Text style={{ color: palette.text }}>Active</Text>
                <Switch
                  value={form.active}
                  onValueChange={(v) => setForm((f) => ({ ...f, active: v }))}
                  trackColor={{ false: palette.border, true: palette.primary }}
                  thumbColor="#fff"
                />
              </View>

              {!!formError && (
                <Text style={{ color: palette.danger }} className="text-sm mt-3">
                  {formError}
                </Text>
              )}

              <Pressable
                onPress={handleSave}
                disabled={saving}
                style={{
                  marginTop: 20,
                  backgroundColor: palette.primary,
                  borderRadius: 14,
                  paddingVertical: 14,
                  alignItems: "center",
                  opacity: saving ? 0.6 : 1,
                }}
              >
                {saving ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text className="text-white font-bold">
                    {editing ? "Save changes" : "Add rate"}
                  </Text>
                )}
              </Pressable>
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      <NepaliDatePicker
        visible={pickerVisible}
        value={form.effectiveDate}
        onClose={() => setPickerVisible(false)}
        onSelect={(date) => setForm((f) => ({ ...f, effectiveDate: date }))}
        title="Effective date"
      />
    </SafeAreaView>
  );
}
