import { IconSymbol } from "@/components/ui/icon-symbol";
import { formatNepaliMonthYear } from "@/lib/nepaliCalendar";
import {
  addCustomBillItem,
  removeCustomBillItem,
} from "@/services/floorServices";
import AntDesign from "@expo/vector-icons/AntDesign";
import { router } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";

type HistoryItem = {
  id: number;
  month: string;
  status: string;
  tenantName?: string;
  rent?: number;
  prevReading?: number;
  currReading?: number;
  units?: number;
  electricityRate?: number;
  electricityAmount?: number;
  totalBilled: number;
  totalPaid: number;
  remaining: number;
  payments?: { id: number; amount_paid: number; paid_on?: string; created_at?: string; method?: string | null }[];
};

type Props = {
  floorId: string;
  editable: boolean;
  form: Record<string, string | number>;
  onChange: (key: string, value: string) => void;
  onSave?: () => void;
  onAddPayment?: (amount: number) => void;
  onChangeMonth?: () => void;
  billId?: number | null;
  billItems?: { id: number; name: string; quantity: number; rate: number }[];
  onBillItemsChange?: () => void;
  saving?: boolean;
  month?: string | null;
  totalBilled?: number;
  totalPaid?: number;
  history?: HistoryItem[];
};

const FIELDS = [
  { key: "floorName", label: "Floor / Unit", description: "e.g. Ground Floor, 1st Floor", icon: "building.2.fill", placeholder: "Enter floor name", keyboard: "default" },
  { key: "tenantName", label: "Tenant Name", description: "Who is renting this floor", icon: "person.fill", placeholder: "Tenant name", keyboard: "default" },
  { key: "rent", label: "Monthly Rent (NRS)", description: "Fixed rent for this month", icon: "dollarsign.circle.fill", placeholder: "0", keyboard: "numeric" },
  { key: "prevReading", label: "Electricity Previous Reading", description: "Last meter reading", icon: "bolt.fill", placeholder: "0", keyboard: "numeric" },
  { key: "currReading", label: "Electricity Current Reading", description: "Current meter reading", icon: "bolt.fill", placeholder: "0", keyboard: "numeric" },
  { key: "electricityRate", label: "Electricity Rate (per unit)", description: "Rate per unit (NRS)", icon: "bolt.fill", placeholder: "0", keyboard: "numeric" },
  { key: "water", label: "Water (NRS)", description: "Monthly water charge", icon: "drop.fill", placeholder: "0", keyboard: "numeric" },
  { key: "garbage", label: "Garbage (NRS)", description: "Monthly garbage fee", icon: "trash.fill", placeholder: "0", keyboard: "numeric" },
];

export default function FloorDetails({
  floorId,
  editable,
  form,
  onChange,
  onSave,
  onAddPayment,
  onChangeMonth,
  billId,
  billItems = [],
  onBillItemsChange,
  saving,
  month,
  totalBilled = 0,
  totalPaid = 0,
  history = [],
}: Props) {
  const [paymentAmount, setPaymentAmount] = useState("");
  const [itemName, setItemName] = useState("");
  const [itemRate, setItemRate] = useState("");
  const [itemQty, setItemQty] = useState("1");

  const handleAddItem = async () => {
    if (!billId || !itemName.trim()) return;
    await addCustomBillItem(
      billId,
      itemName.trim(),
      Number(itemRate) || 0,
      Number(itemQty) || 1,
    );
    setItemName("");
    setItemRate("");
    setItemQty("1");
    onBillItemsChange?.();
  };

  const handleRemoveItem = async (itemId: number) => {
    if (!billId) return;
    await removeCustomBillItem(itemId, billId);
    onBillItemsChange?.();
  };

  const prev = Number(form.prevReading || 0);
  const curr = Number(form.currReading || 0);
  const units = Math.max(curr - prev, Number(form.electricityUnit || 0));
  const electricityTotal = Number(form.electricityRate || 0) * units;

  const monthlyTotal =
    Number(form.rent || 0) +
    Number(form.water || 0) +
    Number(form.garbage || 0) +
    electricityTotal;

  const remaining = Math.max(totalBilled - totalPaid, 0);
  const isFullyPaid = totalBilled > 0 && totalPaid >= totalBilled;

  const formatMonth = (m: string) => formatNepaliMonthYear(m);

  const handleAddPayment = () => {
    const amount = Number(paymentAmount);
    if (!amount || amount <= 0) return;
    onAddPayment?.(amount);
    setPaymentAmount("");
  };

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)");
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        className="flex-1 bg-slate-950"
        contentContainerStyle={{
          padding: 16,
          gap: 16,
          paddingBottom: 120,
        }}
        showsVerticalScrollIndicator={false}
      >
        <Pressable onPress={goBack} hitSlop={12} className="self-start">
          <AntDesign name="arrow-left" size={24} color="white" />
        </Pressable>

        {/* HEADER */}
        <View
          className={`rounded-3xl p-5 border-l-4 ${
            editable
              ? "bg-slate-800 border-l-blue-400"
              : "bg-slate-800 border-l-rose-500"
          }`}
        >
          <View className="flex-row items-center justify-between">
            <View>
              <Text className="text-white text-2xl font-bold">
                {editable ? "Edit Floor Details" : "Floor Details"}
              </Text>

              <Text className="text-slate-400 text-xs mt-1">
                Floor ID: {floorId}
              </Text>

              {onChangeMonth ? (
                <Pressable
                  onPress={onChangeMonth}
                  hitSlop={8}
                  className="flex-row items-center gap-1 mt-1 self-start"
                >
                  <AntDesign name="calendar" size={12} color="#f43f5e" />
                  <Text className="text-rose-400 text-xs font-semibold">
                    {month ? formatNepaliMonthYear(month) : "No bill for this month"}
                  </Text>
                  <AntDesign name="edit" size={12} color="#f43f5e" />
                </Pressable>
              ) : (
                <Text className="text-slate-400 text-xs mt-0.5">
                  {month ? formatNepaliMonthYear(month) : "No bill for this month"}
                </Text>
              )}
              {!!form.tenantName && <Text className="text-slate-300 text-xs mt-1">Tenant: {String(form.tenantName)}</Text>}
            </View>

            <View
              className={`px-3 py-1 rounded-full ${
                isFullyPaid ? "bg-emerald-500/15" : "bg-rose-500/15"
              }`}
            >
              <Text
                className={`text-xs font-bold ${
                  isFullyPaid ? "text-emerald-400" : "text-rose-400"
                }`}
              >
                {isFullyPaid ? "PAID" : "PENDING"}
              </Text>
            </View>
          </View>
        </View>

        {/* FIELDS */}
        {FIELDS.map((field) => (
          <View
            key={field.key}
            className={`rounded-3xl bg-slate-800 border p-4 ${
              editable ? "border-slate-700" : "border-slate-800 opacity-80"
            }`}
          >
            {/* TOP */}
            <View className="flex-row items-center gap-3 mb-3">
              <View className="w-11 h-11 rounded-2xl bg-rose-500/10 items-center justify-center">
                <IconSymbol
                  size={22}
                  name={field.icon as any}
                  color="#f43f5e"
                />
              </View>

              <View className="flex-1">
                <Text className="text-white text-[15px] font-semibold">
                  {field.label}
                </Text>

                <Text className="text-slate-400 text-xs mt-0.5">
                  {field.description}
                </Text>
              </View>
            </View>

            {/* INPUT */}
            <View
              className={`rounded-2xl px-4 py-1 bg-slate-900 border ${
                editable ? "border-slate-700" : "border-transparent"
              }`}
            >
              <TextInput
                placeholder={field.placeholder}
                placeholderTextColor="#64748b"
                editable={editable}
                value={String(form[field.key] ?? "")}
                onChangeText={(text) => onChange(field.key, text)}
                keyboardType={
                  field.keyboard === "numeric" ? "numeric" : "default"
                }
                className={`text-[15px] py-3 font-medium ${
                  editable ? "text-white" : "text-slate-400"
                }`}
              />
            </View>
          </View>
        ))}

        {/* SUMMARY CARD */}
        <View className="bg-slate-800 border border-slate-700 rounded-3xl p-5">
          <Text className="text-white text-base font-semibold">Monthly Summary</Text>
          <View className="mt-4 gap-2.5">
            <View className="flex-row justify-between"><Text className="text-slate-400">Rent</Text><Text className="text-white">Rs. {Number(form.rent||0).toLocaleString()}</Text></View>
            <View className="flex-row justify-between"><Text className="text-slate-400">Water</Text><Text className="text-white">Rs. {Number(form.water||0).toLocaleString()}</Text></View>
            <View className="flex-row justify-between"><Text className="text-slate-400">Garbage</Text><Text className="text-white">Rs. {Number(form.garbage||0).toLocaleString()}</Text></View>
            <View className="flex-row justify-between"><Text className="text-slate-400">Electricity ({units} units × Rs. {Number(form.electricityRate||0)})</Text><Text className="text-white">Rs. {electricityTotal.toLocaleString()}</Text></View>
            <View className="h-px bg-slate-700 my-1" />
            <View className="flex-row justify-between"><Text className="text-slate-200 font-semibold">Total</Text><Text className="text-white font-bold text-lg">Rs. {monthlyTotal.toLocaleString()}</Text></View>
            <View className="flex-row justify-between"><Text className="text-slate-400">Paid</Text><Text className="text-emerald-400 font-semibold">Rs. {totalPaid.toLocaleString()}</Text></View>
            <View className="flex-row justify-between"><Text className="text-slate-200 font-semibold">Remaining</Text><Text className={`font-bold text-lg ${remaining > 0 ? "text-rose-400" : "text-emerald-400"}`}>Rs. {remaining.toLocaleString()}</Text></View>
          </View>
        </View>

        {/* CUSTOM BILL ITEMS */}
        {billId && (
          <View className="rounded-3xl bg-slate-800 border border-slate-700 p-4">
            <Text className="text-white text-[15px] font-semibold mb-3">
              Custom Bill Items
            </Text>

            {billItems.length > 0 && (
              <View className="gap-2 mb-3">
                {billItems.map((item) => (
                  <View
                    key={item.id}
                    className="flex-row items-center justify-between rounded-2xl bg-slate-900 border border-slate-800 px-4 py-3"
                  >
                    <View className="flex-1">
                      <Text className="text-white font-semibold text-sm">
                        {item.name}
                      </Text>
                      <Text className="text-slate-500 text-xs mt-0.5">
                        {item.quantity} × NRS {item.rate.toLocaleString()}
                      </Text>
                    </View>
                    <Pressable
                      onPress={() => handleRemoveItem(item.id)}
                      hitSlop={8}
                      className="p-2"
                    >
                      <Text className="text-rose-400 font-bold">Remove</Text>
                    </Pressable>
                  </View>
                ))}
              </View>
            )}

            <View className="flex-row gap-2">
              <View className="flex-1 rounded-2xl px-4 py-1 bg-slate-900 border border-slate-700">
                <TextInput
                  placeholder="Item name"
                  placeholderTextColor="#64748b"
                  value={itemName}
                  onChangeText={setItemName}
                  className="text-[15px] py-3 font-medium text-white"
                />
              </View>
              <View className="w-20 rounded-2xl px-3 py-1 bg-slate-900 border border-slate-700">
                <TextInput
                  placeholder="Rate"
                  placeholderTextColor="#64748b"
                  value={itemRate}
                  onChangeText={setItemRate}
                  keyboardType="numeric"
                  className="text-[15px] py-3 font-medium text-white"
                />
              </View>
              <View className="w-16 rounded-2xl px-3 py-1 bg-slate-900 border border-slate-700">
                <TextInput
                  placeholder="Qty"
                  placeholderTextColor="#64748b"
                  value={itemQty}
                  onChangeText={setItemQty}
                  keyboardType="numeric"
                  className="text-[15px] py-3 font-medium text-white"
                />
              </View>
              <Pressable
                onPress={handleAddItem}
                className="bg-rose-600 rounded-2xl px-4 items-center justify-center"
              >
                <Text className="text-white font-bold text-sm">Add</Text>
              </Pressable>
            </View>
          </View>
        )}

        {/* RECORD PAYMENT */}
        {!isFullyPaid && (
          <View className="rounded-3xl bg-slate-800 border border-slate-700 p-4">
            <Text className="text-white text-[15px] font-semibold mb-3">
              Record Payment
            </Text>

            <View className="flex-row gap-2">
              <View className="flex-1 rounded-2xl px-4 py-1 bg-slate-900 border border-slate-700">
                <TextInput
                  placeholder="Amount received"
                  placeholderTextColor="#64748b"
                  value={paymentAmount}
                  onChangeText={setPaymentAmount}
                  keyboardType="numeric"
                  className="text-[15px] py-3 font-medium text-white"
                />
              </View>

              <Pressable
                onPress={handleAddPayment}
                className="bg-emerald-600 active:bg-emerald-700 rounded-2xl px-5 items-center justify-center"
              >
                <Text className="text-white font-bold text-sm">Add</Text>
              </Pressable>
            </View>
          </View>
        )}

        {/* PAYMENT HISTORY TABLE */}
        <View className="rounded-3xl bg-slate-800 border border-slate-700 p-4">
          <View className="flex-row items-center justify-between mb-1">
            <Text className="text-white text-[15px] font-semibold">Payment History</Text>
            <Text className="text-slate-500 text-xs">{history.length} records</Text>
          </View>
          <Text className="text-slate-500 text-xs mb-3">Month-wise rent & electricity details for this floor.</Text>

          {history.length === 0 ? (
            <View className="rounded-2xl bg-slate-900 border border-slate-800 p-4 items-center">
              <Text className="text-slate-500 text-sm">No payment records yet.</Text>
            </View>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={{ minWidth: 980 }}>
                <View className="flex-row bg-slate-900/80 border border-slate-700 rounded-t-xl px-2 py-2">
                  {[
                    ["Month", 90], ["Tenant", 100], ["Rent", 70], ["Prev", 55], ["Curr", 55],
                    ["Units", 50], ["Rate", 50], ["Elec Amt", 75], ["Total", 75], ["Paid", 70], ["Due", 70], ["Status", 70],
                  ].map(([label, w]) => (
                    <Text key={String(label)} style={{ width: Number(w) }} className="text-slate-400 text-[11px] font-semibold px-1">{label}</Text>
                  ))}
                </View>
                {history.map((h, idx) => {
                  const statusColor = h.status === "paid" ? "text-emerald-400" : h.status === "partial" ? "text-amber-400" : "text-rose-400";
                  const rowBg = idx % 2 === 0 ? "bg-slate-950/40" : "bg-slate-900/20";
                  return (
                    <View key={h.id} className={`flex-row border-x border-b border-slate-700 px-2 py-2.5 items-center ${rowBg}`}>
                      <Text style={{ width: 90 }} className="text-white text-[11px] px-1" numberOfLines={1}>{formatMonth(h.month)}</Text>
                      <Text style={{ width: 100 }} className="text-slate-300 text-[11px] px-1" numberOfLines={1}>{h.tenantName || "-"}</Text>
                      <Text style={{ width: 70 }} className="text-slate-300 text-[11px] px-1">{Number(h.rent||0).toLocaleString()}</Text>
                      <Text style={{ width: 55 }} className="text-slate-300 text-[11px] px-1">{Number(h.prevReading||0)}</Text>
                      <Text style={{ width: 55 }} className="text-slate-300 text-[11px] px-1">{Number(h.currReading||0)}</Text>
                      <Text style={{ width: 50 }} className="text-slate-300 text-[11px] px-1">{Number(h.units||0)}</Text>
                      <Text style={{ width: 50 }} className="text-slate-300 text-[11px] px-1">{Number(h.electricityRate||0)}</Text>
                      <Text style={{ width: 75 }} className="text-slate-300 text-[11px] px-1">{Number(h.electricityAmount||0).toLocaleString()}</Text>
                      <Text style={{ width: 75 }} className="text-white text-[11px] px-1 font-medium">{Number(h.totalBilled||0).toLocaleString()}</Text>
                      <Text style={{ width: 70 }} className="text-emerald-400 text-[11px] px-1">{Number(h.totalPaid||0).toLocaleString()}</Text>
                      <Text style={{ width: 70 }} className="text-rose-400 text-[11px] px-1">{Math.max(Number(h.remaining||0),0).toLocaleString()}</Text>
                      <Text style={{ width: 70 }} className={`text-[11px] px-1 font-semibold capitalize ${statusColor}`}>{h.status}</Text>
                    </View>
                  );
                })}
              </View>
            </ScrollView>
          )}
        </View>

        {/* SAVE BUTTON */}
        {editable && (
          <Pressable
            onPress={onSave}
            disabled={saving}
            className="bg-rose-500 active:bg-rose-600 rounded-2xl py-4 items-center justify-center mt-2 disabled:opacity-50"
            android_ripple={{ color: "#ffffff20" }}
          >
            {saving ? (
              <ActivityIndicator color="white" />
            ) : (
              <Text className="text-white font-bold text-base">
                Save Floor Details
              </Text>
            )}
          </Pressable>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
