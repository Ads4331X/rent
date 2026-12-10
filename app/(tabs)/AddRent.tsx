import {
  collectRent,
  ensurePaymentMethods,
  getFloorPaymentSummary,
  getFloorsForPayment,
  type FloorPaymentSummary,
} from "@/services/floorServices";
import NepaliDatePicker from "@/components/ui/NepaliDatePicker";
import {
  currentNepaliMonthOrdinal,
  formatNepaliMonthYear,
  getDaysInNepaliMonth,
  nepaliMonthOrdinal,
  nepaliToJsDate,
  toNepaliDate,
} from "@/lib/nepaliCalendar";
import { planAllocation } from "@/lib/rentAllocation";
import AntDesign from "@expo/vector-icons/AntDesign";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

type BillForPayment = {
  floorId: number;
  name: string;
  billId: number | null;
  month: string | null;
  status: string;
  prevReading: number;
  currReading: number;
  totalBilled: number;
  totalPaid: number;
  remaining: number;
};

type FloorGroup = {
  floorId: number;
  name: string;
  bills: BillForPayment[];
  totalDue: number;
};

type Step = "list" | "collect";

const money = (n: number) => `NRS ${Math.round(n).toLocaleString()}`;

const monthTitle = (month: string | null) =>
  month ? formatNepaliMonthYear(month) : "No bill";

const statusColor = (status: string) => {
  const s = status.toLowerCase();
  if (s === "paid") return "#34d399";
  if (s === "partial") return "#fbbf24";
  return "#f43f5e";
};

/**
 * Optional mid-month proration. Rent is prorated from the 1st of the current
 * Nepali month up to the chosen leaving date; selected utility charges are
 * added as-is. This only suggests an amount — allocation is still handled by
 * the normal rent planner below.
 */
const computeProration = (
  summary: FloorPaymentSummary | null,
  leaveDate: Date | null,
  include: { water: boolean; garbage: boolean; electricity: boolean },
) => {
  const empty = {
    isProrating: false,
    stayDays: 0,
    proratedRent: 0,
    other: 0,
    total: 0,
    currentBill: null as any,
  };
  if (!summary || !leaveDate) return empty;

  const currentOrdinal = currentNepaliMonthOrdinal();
  const currentBill =
    summary.bills.find((b) => nepaliMonthOrdinal(b.month) === currentOrdinal) ??
    null;
  if (!currentBill || !currentBill.month) return empty;

  const bs = toNepaliDate(currentBill.month);
  const start = new Date(nepaliToJsDate(bs.year, bs.month, 1));
  start.setHours(0, 0, 0, 0);
  const end = new Date(leaveDate);
  end.setHours(0, 0, 0, 0);
  if (end < start) return empty;

  const stayDays = Math.floor((end.getTime() - start.getTime()) / 86400000) + 1;
  let proratedRent = 0;
  let remaining = stayDays;
  let y = bs.year;
  let m = bs.month;
  while (remaining > 0) {
    const daysInMonth = getDaysInNepaliMonth(y, m);
    const used = Math.min(remaining, daysInMonth);
    proratedRent += Math.round(currentBill.rentRate * (used / daysInMonth));
    remaining -= used;
    m += 1;
    if (m > 11) {
      m = 0;
      y += 1;
    }
  }

  const other =
    (include.water ? currentBill.water : 0) +
    (include.garbage ? currentBill.garbage : 0) +
    (include.electricity ? currentBill.electricity : 0);

  return {
    isProrating: stayDays > 0,
    stayDays,
    proratedRent,
    other,
    total: proratedRent + other,
    currentBill,
  };
};

export default function AddRentScreen() {
  const [floors, setFloors] = useState<BillForPayment[]>([]);
  const [loading, setLoading] = useState(true);
  const [step, setStep] = useState<Step>("list");
  const [summary, setSummary] = useState<FloorPaymentSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);

  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("");
  const [methods, setMethods] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const [leaveDate, setLeaveDate] = useState<Date | null>(null);
  const [leavePickerOpen, setLeavePickerOpen] = useState(false);
  const [includeWater, setIncludeWater] = useState(true);
  const [includeGarbage, setIncludeGarbage] = useState(true);
  const [includeElectricity, setIncludeElectricity] = useState(true);

  const [result, setResult] = useState<any>(null);

  const { floorId } = useLocalSearchParams<{ floorId?: string }>();
  const floorIdRef = useRef(floorId);
  floorIdRef.current = floorId;

  const fetchFloors = useCallback(async () => {
    setLoading(true);
    const res = await getFloorsForPayment();
    const list = Array.isArray(res.data) ? (res.data as BillForPayment[]) : [];
    setFloors(list);
    setLoading(false);
    return list;
  }, []);

  const openFloor = useCallback(async (id: number) => {
    setStep("collect");
    setSummary(null);
    setSummaryLoading(true);
    setError("");
    setAmount("");
    setLeaveDate(null);
    setIncludeWater(true);
    setIncludeGarbage(true);
    setIncludeElectricity(true);

    const res = await getFloorPaymentSummary(id);
    setSummaryLoading(false);
    if (!res.success || !res.data) {
      setError(res.error ?? "Could not load this floor");
      setStep("list");
      return;
    }
    setSummary(res.data);
  }, []);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      (async () => {
        const list = await fetchFloors();

        ensurePaymentMethods().then((r: any) => {
          const m = Array.isArray(r?.data) ? r.data.map((x: any) => x.name) : [];
          if (!active) return;
          setMethods(m);
          setMethod((prev) => (m.includes(prev) ? prev : (m[0] ?? "")));
        });

        if (!active) return;

        const target = floorIdRef.current;
        if (target) {
          const match = list.find((f) => f.floorId === Number(target));
          if (match) {
            router.setParams({ floorId: "" });
            openFloor(Number(target));
            return;
          }
        }

        setStep("list");
        setSummary(null);
        setError("");
      })();

      return () => {
        active = false;
      };
    }, [fetchFloors, openFloor]),
  );

  const floorGroups = useMemo<FloorGroup[]>(() => {
    const map = new Map<number, FloorGroup>();
    for (const bill of floors) {
      const existing = map.get(bill.floorId);
      if (existing) {
        existing.bills.push(bill);
        existing.totalDue += Math.max(bill.remaining, 0);
      } else {
        map.set(bill.floorId, {
          floorId: bill.floorId,
          name: bill.name,
          bills: [bill],
          totalDue: Math.max(bill.remaining, 0),
        });
      }
    }
    return Array.from(map.values());
  }, [floors]);

  const preview = useMemo(() => {
    if (!summary) return null;
    const amt = Number(amount) || 0;
    // Future bills are created from the floor defaults, so use that as the
    // future-month amount to keep the preview and the recorded bills in sync.
    const futureMonthly =
      summary.defaults.rent +
      summary.defaults.water +
      summary.defaults.garbage;
    return planAllocation(
      summary.bills.map((b) => ({
        billId: b.billId,
        month: b.month,
        totalBilled: b.totalBilled,
        totalPaid: b.totalPaid,
      })),
      amt,
      {
        monthlyTotal:
          futureMonthly > 0 ? futureMonthly : summary.monthlyTotal,
      },
    );
  }, [summary, amount]);

  const proration = useMemo(
    () =>
      computeProration(summary, leaveDate, {
        water: includeWater,
        garbage: includeGarbage,
        electricity: includeElectricity,
      }),
    [summary, leaveDate, includeWater, includeGarbage, includeElectricity],
  );

  const goBackToList = () => {
    setStep("list");
    setSummary(null);
    setError("");
    setAmount("");
    setLeaveDate(null);
  };

  const handleConfirm = async () => {
    if (!summary) return;
    const amt = Number(amount);
    if (!amt || amt <= 0) {
      setError("Enter a valid amount.");
      return;
    }
    if (preview && preview.unallocated > 0) {
      setError(
        `${money(preview.unallocated)} cannot be allocated. Configure a monthly rent first.`,
      );
      return;
    }

    setSubmitting(true);
    setError("");

    const res = await collectRent(summary.floorId, amt, method || undefined);

    setSubmitting(false);
    if (!res.success) {
      setError(res.error ?? "Failed to collect rent");
      await fetchFloors();
      return;
    }

    setResult(res.data);
    await fetchFloors();
    setStep("list");
    setSummary(null);
    setAmount("");
  };

  /* -------------------------
     LIST
  -------------------------- */
  const renderGroup = ({ item }: { item: FloorGroup }) => {
    const due = Math.max(item.totalDue, 0);
    return (
      <Pressable
        onPress={() => openFloor(item.floorId)}
        className="rounded-2xl mb-3 border bg-slate-800 border-slate-700 overflow-hidden active:opacity-90"
      >
        <View className="p-4 flex-row items-center justify-between">
          <View className="flex-row items-center gap-3 flex-1">
            <View className="bg-rose-500/20 rounded-xl items-center justify-center w-10 h-10">
              <Text className="text-rose-400 font-bold">
                {item.name[0]?.toUpperCase() ?? "?"}
              </Text>
            </View>
            <View className="flex-1">
              <Text className="text-white font-bold">{item.name}</Text>
              <Text className="text-slate-500 text-xs">
                {item.bills.length} month{item.bills.length > 1 ? "s" : ""} ·{" "}
                {item.bills[0]?.month
                  ? formatNepaliMonthYear(item.bills[0].month)
                  : "No bill"}
                {item.bills.length > 1 ? " +" : ""}
              </Text>
            </View>
          </View>
          <View className="items-end">
            <Text className="text-slate-400 text-xs">Total due</Text>
            <Text
              className={
                due > 0
                  ? "text-rose-400 font-bold"
                  : "text-emerald-400 font-bold"
              }
            >
              {money(due)}
            </Text>
          </View>
        </View>

        <View className="border-t border-slate-700">
          {item.bills.map((bill) => {
            const billDue = Math.max(bill.remaining, 0);
            return (
              <View
                key={`${bill.floorId}-${bill.billId ?? bill.month}`}
                className="px-4 py-2.5 flex-row items-center justify-between border-b border-slate-700/60"
              >
                <View className="flex-row items-center gap-2 flex-1 pr-3">
                  <View
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: statusColor(bill.status) }}
                  />
                  <Text className="text-slate-200 text-sm">
                    {monthTitle(bill.month)}
                  </Text>
                </View>
                <Text
                  className={
                    billDue > 0
                      ? "text-rose-400 text-sm font-semibold"
                      : "text-emerald-400 text-sm font-semibold"
                  }
                >
                  {billDue > 0 ? money(billDue) : "Paid"}
                </Text>
              </View>
            );
          })}
        </View>

        <View className="px-4 py-3 flex-row items-center justify-end gap-1">
          <Text className="text-rose-400 text-xs font-semibold">
            Collect / advance
          </Text>
          <AntDesign name="right" size={12} color="#f43f5e" />
        </View>
      </Pressable>
    );
  };

  /* -------------------------
     COLLECT SCREEN
  -------------------------- */
  const renderCollect = () => {
    if (summaryLoading) {
      return (
        <ActivityIndicator color="#f43f5e" style={{ marginTop: 40 }} />
      );
    }
    if (!summary) return null;

    const monthly = Math.max(summary.monthlyTotal, 0);
    const amt = Number(amount) || 0;
    const futureApplied =
      preview?.allocations
        .filter((a) => a.isFuture)
        .reduce((s, a) => s + a.applied, 0) ?? 0;

    return (
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingBottom: 40 }}
        showsVerticalScrollIndicator={false}
      >
        {/* Floor summary */}
        <View className="rounded-3xl bg-slate-800 border border-slate-700 p-5">
          <View className="flex-row items-center justify-between">
            <Text className="text-white text-lg font-bold">{summary.name}</Text>
            <Text className="text-slate-500 text-xs">
              {monthTitle(summary.currentMonth ?? new Date().toISOString())}
            </Text>
          </View>

          <View className="mt-4 gap-2">
            <View className="flex-row justify-between">
              <Text className="text-slate-400 text-sm">Current month rent</Text>
              <Text className="text-white font-semibold">{money(monthly)}</Text>
            </View>
            <View className="flex-row justify-between">
              <Text className="text-slate-400 text-sm">Outstanding</Text>
              <Text className="text-rose-400 font-semibold">
                {money(summary.outstanding)}
              </Text>
            </View>
            {summary.advancePaid > 0 && (
              <View className="flex-row justify-between">
                <Text className="text-slate-400 text-sm">Advance paid</Text>
                <Text className="text-emerald-400 font-semibold">
                  {money(summary.advancePaid)}
                </Text>
              </View>
            )}
          </View>
        </View>

        {/* Amount + allocation */}
        <View className="rounded-3xl bg-slate-800 border border-slate-700 p-5 mt-4">
          <View className="flex-row items-center justify-between mb-2">
            <Text className="text-slate-400 text-xs font-semibold uppercase">
              Rent period
            </Text>
            {leaveDate && (
              <Pressable
                onPress={() => setLeaveDate(null)}
                hitSlop={8}
                className="flex-row items-center gap-1"
              >
                <AntDesign name="close" size={11} color="#94a3b8" />
                <Text className="text-slate-400 text-[11px]">This month</Text>
              </Pressable>
            )}
          </View>

          <Pressable
            onPress={() => setLeavePickerOpen(true)}
            className="rounded-2xl bg-slate-900 border border-slate-700 px-4 py-3 flex-row items-center justify-between active:bg-slate-800"
          >
            <View className="flex-row items-center gap-2 flex-1 pr-2">
              <AntDesign name="calendar" size={16} color="#f43f5e" />
              <Text
                className={
                  leaveDate
                    ? "text-white text-sm font-semibold"
                    : "text-slate-500 text-sm"
                }
              >
                {leaveDate
                  ? `Rent up to ${formatNepaliMonthYear(leaveDate)} · ${leaveDate.toLocaleDateString(
                      "en-US",
                      { day: "numeric", month: "short" },
                    )}`
                  : "Full month (tap to set end date)"}
              </Text>
            </View>
            <AntDesign name="edit" size={14} color="#64748b" />
          </Pressable>

          {proration.currentBill && (
            <View className="flex-row flex-wrap gap-2 mt-3">
              {[
                {
                  key: "water",
                  label: "Water",
                  on: includeWater,
                  amount: proration.currentBill.water,
                },
                {
                  key: "garbage",
                  label: "Garbage",
                  on: includeGarbage,
                  amount: proration.currentBill.garbage,
                },
                {
                  key: "electricity",
                  label: "Electricity",
                  on: includeElectricity,
                  amount: proration.currentBill.electricity,
                },
              ].map((opt) => (
                <Pressable
                  key={opt.key}
                  onPress={() => {
                    const next = {
                      water: includeWater,
                      garbage: includeGarbage,
                      electricity: includeElectricity,
                    };
                    next[opt.key as keyof typeof next] =
                      !next[opt.key as keyof typeof next];
                    setIncludeWater(next.water);
                    setIncludeGarbage(next.garbage);
                    setIncludeElectricity(next.electricity);
                    if (leaveDate) {
                      const p = computeProration(summary, leaveDate, next);
                      if (p.isProrating) {
                        setAmount(String(Math.round(p.total)));
                        setError("");
                      }
                    }
                  }}
                  className={`flex-row items-center gap-2 rounded-xl px-3 py-2 border ${
                    opt.on
                      ? "bg-emerald-600/20 border-emerald-500/50"
                      : "bg-slate-900 border-slate-700"
                  }`}
                >
                  <AntDesign
                    name={opt.on ? "check-circle" : "minus-circle"}
                    size={14}
                    color={opt.on ? "#34d399" : "#64748b"}
                  />
                  <Text
                    className={`text-xs font-semibold ${
                      opt.on ? "text-emerald-300" : "text-slate-400"
                    }`}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          )}

          <Text className="text-slate-400 text-xs font-semibold uppercase mt-4 mb-2">
            Amount received
          </Text>
          <View className="flex-row items-center rounded-2xl bg-slate-900 border border-slate-700 px-4">
            <Text className="text-slate-400 mr-2 font-semibold">NRS</Text>
            <TextInput
              placeholder="0"
              placeholderTextColor="#64748b"
              value={amount}
              onChangeText={(t) => {
                setAmount(t);
                setError("");
              }}
              keyboardType="numeric"
              className="flex-1 text-lg py-4 font-semibold text-white"
            />
            {summary.outstanding > 0 && (
              <Pressable
                onPress={() => setAmount(String(Math.round(summary.outstanding)))}
                hitSlop={10}
                className="bg-slate-800 border border-slate-600 rounded-xl px-3 py-2"
              >
                <Text className="text-slate-300 text-xs font-semibold">
                  Full due
                </Text>
              </Pressable>
            )}
          </View>

          {proration.isProrating && (
            <View className="mt-3 rounded-2xl bg-slate-900 border border-slate-700 p-3 gap-1.5">
              <View className="flex-row justify-between">
                <Text className="text-slate-400 text-sm">
                  Rent ({proration.stayDays} days)
                </Text>
                <Text className="text-slate-200 text-sm font-semibold">
                  {money(proration.proratedRent)}
                </Text>
              </View>
              {proration.other > 0 && (
                <View className="flex-row justify-between">
                  <Text className="text-slate-400 text-sm">Other charges</Text>
                  <Text className="text-slate-200 text-sm font-semibold">
                    {money(proration.other)}
                  </Text>
                </View>
              )}
              <View className="flex-row justify-between border-t border-slate-700 pt-1.5 mt-0.5">
                <Text className="text-slate-300 text-sm font-semibold">
                  Bill for this period
                </Text>
                <Text className="text-rose-400 font-bold">
                  {money(proration.total)}
                </Text>
              </View>
            </View>
          )}

          <View className="flex-row flex-wrap gap-2 mt-3">
            {[1, 2, 3].map((n) => (
              <Pressable
                key={n}
                onPress={() => setAmount(String(Math.round(monthly * n)))}
                className="rounded-xl px-3 py-2 border bg-slate-900 border-slate-700 active:bg-slate-800"
              >
                <Text className="text-slate-300 text-xs font-semibold">
                  {n} month{n > 1 ? "s" : ""} · {money(monthly * n)}
                </Text>
              </Pressable>
            ))}
          </View>

          {/* Allocation preview */}
          <Text className="text-slate-400 text-xs font-semibold uppercase mt-5 mb-2">
            How it will be applied
          </Text>
          {amt <= 0 ? (
            <Text className="text-slate-500 text-xs">
              Enter an amount or pick a month above to see the breakdown.
            </Text>
          ) : preview && preview.allocations.length > 0 ? (
            <View className="rounded-2xl bg-slate-900 border border-slate-700 overflow-hidden">
              {preview.allocations.map((line, idx) => (
                <View
                  key={`${line.month}-${idx}`}
                  className="px-3 py-2.5 flex-row items-center justify-between border-b border-slate-700/60"
                >
                  <View className="flex-1 pr-2">
                    <Text className="text-slate-200 text-sm">
                      {monthTitle(line.month)}
                    </Text>
                    <Text className="text-slate-500 text-[11px]">
                      {money(line.applied)} applied
                      {line.isFuture ? " · advance" : ""}
                    </Text>
                  </View>
                  <View
                    className="px-2 py-0.5 rounded-full"
                    style={{
                      backgroundColor: `${statusColor(line.statusAfter)}22`,
                    }}
                  >
                    <Text
                      className="text-[10px] font-bold capitalize"
                      style={{ color: statusColor(line.statusAfter) }}
                    >
                      {line.statusAfter}
                    </Text>
                  </View>
                </View>
              ))}
              <View className="px-3 py-2.5 flex-row items-center justify-between">
                <Text className="text-slate-400 text-xs">
                  {preview.monthsCovered} full month
                  {preview.monthsCovered === 1 ? "" : "s"} covered
                </Text>
                <Text className="text-white text-sm font-bold">
                  {money(amt - preview.unallocated)}
                </Text>
              </View>
            </View>
          ) : (
            <Text className="text-slate-500 text-xs">
              No allocation possible. Check the monthly rent.
            </Text>
          )}

          {preview && preview.unallocated > 0 && (
            <Text className="text-amber-400 text-[11px] mt-2">
              {money(preview.unallocated)} would not be allocated.
            </Text>
          )}
          {futureApplied > 0 && (
            <Text className="text-emerald-400 text-[11px] mt-2">
              {money(futureApplied)} will be kept as advance for future months.
            </Text>
          )}
        </View>

        {/* Monthly status */}
        <View className="rounded-3xl bg-slate-800 border border-slate-700 p-5 mt-4">
          <Text className="text-slate-400 text-xs font-semibold uppercase mb-3">
            Rent months
          </Text>
          {summary.bills.length === 0 ? (
            <Text className="text-slate-500 text-xs">
              No bills yet. Collecting will create the current month.
            </Text>
          ) : (
            summary.bills.map((bill) => (
              <View
                key={bill.billId}
                className="py-2.5 flex-row items-center justify-between border-b border-slate-700/60"
              >
                <View className="flex-row items-center gap-2 flex-1 pr-2">
                  <View
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: statusColor(bill.status) }}
                  />
                  <View>
                    <Text className="text-slate-200 text-sm">
                      {monthTitle(bill.month)}
                    </Text>
                    <Text className="text-slate-500 text-[11px]">
                      {money(bill.totalPaid)} / {money(bill.totalBilled)}
                    </Text>
                  </View>
                </View>
                <Text
                  className="text-xs font-semibold capitalize"
                  style={{ color: statusColor(bill.status) }}
                >
                  {bill.remaining > 0 ? `${money(bill.remaining)} due` : "paid"}
                </Text>
              </View>
            ))
          )}
        </View>

        {/* Optional mid-month proration */}
        {summary.bills.length > 0 && (
          <View className="rounded-3xl bg-slate-800 border border-slate-700 p-5 mt-4">
            <Text className="text-white text-[15px] font-semibold">
              Leaving mid-month? <Text className="text-slate-500">(optional)</Text>
            </Text>
            <Text className="text-slate-400 text-xs mt-1">
              Prorate only rent from the 1st of the current Nepali month.
            </Text>

            <Pressable
              onPress={() => setLeavePickerOpen(true)}
              className="mt-3 rounded-2xl bg-slate-900 border border-slate-700 px-4 py-3 flex-row items-center justify-between active:bg-slate-800"
            >
              <View className="flex-row items-center gap-2 flex-1 pr-2">
                <AntDesign name="calendar" size={16} color="#f43f5e" />
                <Text
                  className={
                    leaveDate
                      ? "text-white text-sm font-semibold"
                      : "text-slate-500 text-sm"
                  }
                >
                  {leaveDate
                    ? formatNepaliMonthYear(leaveDate) +
                      ` · ${leaveDate.toLocaleDateString("en-US", {
                        day: "numeric",
                        month: "short",
                      })}`
                    : "Pick leaving date (BS)"}
                </Text>
              </View>
              <AntDesign name="right" size={14} color="#64748b" />
            </Pressable>

            <View className="flex-row flex-wrap gap-2 mt-3">
              {[
                {
                  key: "water",
                  label: "Water",
                  on: includeWater,
                  toggle: () => setIncludeWater((v) => !v),
                  amount: proration.currentBill?.water ?? 0,
                },
                {
                  key: "garbage",
                  label: "Garbage",
                  on: includeGarbage,
                  toggle: () => setIncludeGarbage((v) => !v),
                  amount: proration.currentBill?.garbage ?? 0,
                },
                {
                  key: "electricity",
                  label: "Electricity",
                  on: includeElectricity,
                  toggle: () => setIncludeElectricity((v) => !v),
                  amount: proration.currentBill?.electricity ?? 0,
                },
              ].map((opt) => (
                <Pressable
                  key={opt.key}
                  onPress={opt.toggle}
                  className={`flex-row items-center gap-2 rounded-xl px-3 py-2 border ${
                    opt.on
                      ? "bg-emerald-600/20 border-emerald-500/50"
                      : "bg-slate-900 border-slate-700"
                  }`}
                >
                  <AntDesign
                    name={opt.on ? "check-circle" : "minus-circle"}
                    size={14}
                    color={opt.on ? "#34d399" : "#64748b"}
                  />
                  <Text
                    className={`text-xs font-semibold ${
                      opt.on ? "text-emerald-300" : "text-slate-400"
                    }`}
                  >
                    {opt.label}
                  </Text>
                  <Text className="text-slate-500 text-[11px]">
                    Rs {Math.round(opt.amount).toLocaleString()}
                  </Text>
                </Pressable>
              ))}
            </View>

            {proration.isProrating ? (
              <View className="mt-4 gap-1.5">
                <View className="flex-row justify-between">
                  <Text className="text-slate-400 text-sm">
                    Prorated rent ({proration.stayDays} days)
                  </Text>
                  <Text className="text-slate-200 text-sm font-semibold">
                    {money(proration.proratedRent)}
                  </Text>
                </View>
                <View className="flex-row justify-between">
                  <Text className="text-slate-300 text-sm font-semibold">
                    Suggested amount
                  </Text>
                  <Text className="text-rose-400 font-bold">
                    {money(proration.total)}
                  </Text>
                </View>
                <Pressable
                  onPress={() => {
                    setAmount(String(Math.round(proration.total)));
                    setError("");
                  }}
                  className="mt-2 rounded-2xl py-3 items-center justify-center bg-emerald-600 active:bg-emerald-700"
                >
                  <Text className="text-white font-bold">
                    Use {money(proration.total)}
                  </Text>
                </Pressable>
              </View>
            ) : (
              <Text className="text-slate-500 text-[11px] mt-3">
                Pick a date to see the prorated rent.
              </Text>
            )}
          </View>
        )}

        {/* Payment method */}
        {methods.length > 0 && (
          <View className="rounded-3xl bg-slate-800 border border-slate-700 p-5 mt-4">
            <Text className="text-slate-400 text-xs font-semibold uppercase mb-2">
              Payment method
            </Text>
            <View className="flex-row flex-wrap gap-2">
              {methods.map((m) => (
                <Pressable
                  key={m}
                  onPress={() => setMethod(m)}
                  hitSlop={6}
                  className={`rounded-xl px-4 py-2.5 border ${
                    method === m
                      ? "bg-rose-500/20 border-rose-500"
                      : "bg-slate-900 border-slate-700"
                  }`}
                >
                  <Text
                    className={
                      method === m
                        ? "text-rose-400 font-semibold"
                        : "text-slate-300"
                    }
                  >
                    {m}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}

        {!!error && (
          <Text className="text-red-500 text-sm mt-4 px-1">{error}</Text>
        )}

        <Pressable
          onPress={handleConfirm}
          disabled={submitting}
          className="mt-5 bg-emerald-600 active:bg-emerald-700 rounded-2xl py-4 items-center justify-center disabled:opacity-50"
        >
          {submitting ? (
            <ActivityIndicator color="white" />
          ) : (
            <Text className="text-white font-bold">
              {amt > 0 ? `Collect ${money(amt)}` : "Collect rent"}
            </Text>
          )}
        </Pressable>
      </ScrollView>
    );
  };

  const headerTitle = step === "list" ? "Collect Rent" : "Collect Rent";
  const headerSubtitle =
    step === "list"
      ? "Tap a floor to collect rent or take advance."
      : "Enter an amount — months are allocated automatically.";

  return (
    <SafeAreaView className="flex-1 bg-slate-950">
      <View className="px-4 pt-4 flex-row items-center">
        {step !== "list" && (
          <Pressable
            onPress={goBackToList}
            hitSlop={12}
            className="mr-3 p-1"
          >
            <AntDesign name="left" size={22} color="white" />
          </Pressable>
        )}
        <View className="flex-1">
          <Text className="text-white text-2xl font-bold">{headerTitle}</Text>
          <Text className="text-slate-400 mt-1">{headerSubtitle}</Text>
        </View>
      </View>

      <View className="flex-1 mt-4 px-4">
        {step === "list" ? (
          loading ? (
            <ActivityIndicator color="#f43f5e" style={{ marginTop: 40 }} />
          ) : floorGroups.length === 0 ? (
            <View className="items-center justify-center py-20">
              <Text className="text-slate-500">
                No floors yet. Add one from the Floors tab.
              </Text>
            </View>
          ) : (
            <FlatList
              data={floorGroups}
              keyExtractor={(item) => String(item.floorId)}
              renderItem={renderGroup}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingBottom: 20 }}
            />
          )
        ) : (
          renderCollect()
        )}
      </View>

      <NepaliDatePicker
        visible={leavePickerOpen}
        value={
          leaveDate ??
          summary?.currentMonth ??
          new Date()
        }
        onClose={() => setLeavePickerOpen(false)}
        onSelect={(d) => setLeaveDate(d)}
        title="Leaving date (BS)"
      />

      {/* Payment result */}
      <Modal
        visible={!!result}
        transparent
        animationType="slide"
        onRequestClose={() => setResult(null)}
      >
        <Pressable
          className="flex-1 justify-end bg-black/50"
          onPress={() => setResult(null)}
        >
          <Pressable
            className="rounded-t-3xl bg-slate-900 p-6"
            onPress={(e) => e.stopPropagation()}
          >
            <View className="items-center pb-4">
              <View className="h-1 w-10 rounded-full bg-slate-700" />
            </View>
            <Text className="text-white text-xl font-bold text-center">
              Payment recorded
            </Text>
            <Text className="text-slate-500 text-center text-xs mt-1">
              {result?.name} · {money(Number(result?.total ?? 0))}
            </Text>

            <View className="rounded-2xl bg-slate-800 border border-slate-700 p-4 mt-4 gap-2">
              {(result?.allocations ?? []).map((a: any, idx: number) => (
                <View
                  key={`${a.month}-${idx}`}
                  className="flex-row justify-between"
                >
                  <Text className="text-slate-300">
                    {monthTitle(a.month)}
                    {a.isFuture ? " (advance)" : ""}
                  </Text>
                  <Text className="text-white font-semibold">
                    {money(a.applied)}
                  </Text>
                </View>
              ))}
              <View className="flex-row justify-between border-t border-slate-700 pt-2 mt-1">
                <Text className="text-slate-400 text-sm">Total received</Text>
                <Text className="text-emerald-400 font-bold">
                  {money(Number(result?.total ?? 0))}
                </Text>
              </View>
              {Number(result?.monthsCovered ?? 0) > 0 && (
                <Text className="text-slate-500 text-[11px] mt-1">
                  {result.monthsCovered} full month
                  {result.monthsCovered === 1 ? "" : "s"} paid.
                </Text>
              )}
            </View>

            <Pressable
              onPress={() => setResult(null)}
              className="mt-5 bg-emerald-600 active:bg-emerald-700 rounded-2xl py-4 items-center justify-center"
            >
              <Text className="text-white font-bold">Done</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}
