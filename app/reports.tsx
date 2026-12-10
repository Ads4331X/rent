import { Colors } from "@/constants/theme";
import { formatNepaliMonthYear } from "@/lib/nepaliCalendar";
import { supabase } from "@/lib/supabase";
import { getExpensesSummary, ExpensesSummary } from "@/services/expenseServices";
import {
  getDashboardSummary,
  getRentStatusReport,
  RentStatusRow,
} from "@/services/floorServices";
import AntDesign from "@expo/vector-icons/AntDesign";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { BarChart } from "react-native-chart-kit";
import { SafeAreaView } from "react-native-safe-area-context";

type Summary = {
  totalFloors: number;
  totalEarned: number;
  totalPending: number;
  totalOverdue: number;
};

const EMPTY_SUMMARY: Summary = {
  totalFloors: 0,
  totalEarned: 0,
  totalPending: 0,
  totalOverdue: 0,
};

export default function ReportsScreen() {
  const { width } = useWindowDimensions();
  const [summary, setSummary] = useState<Summary>(EMPTY_SUMMARY);
  const [monthly, setMonthly] = useState<{ label: string; total: number }[]>(
    [],
  );
  const [statusRows, setStatusRows] = useState<RentStatusRow[]>([]);
  const [expenses, setExpenses] = useState<ExpensesSummary>({
    total: 0,
    thisMonth: 0,
    count: 0,
    byCategory: {},
  });
  const [loading, setLoading] = useState(true);

  const fetchReports = useCallback(async () => {
    setLoading(true);
    const res = await getDashboardSummary();
    if (res.success && res.data) setSummary(res.data);

    const statusRes = await getRentStatusReport();
    if (statusRes.success) setStatusRows(Array.isArray(statusRes.data) ? statusRes.data : []);

    const expensesRes = await getExpensesSummary();
    if (expensesRes.success && expensesRes.data) setExpenses(expensesRes.data);

    // Aggregate income by month from floor bills/payments
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (session) {
      const { data } = await supabase
        .from("bills")
        .select(`month, payments (amount_paid)`)
        .eq("owner_id", session.user.id);
      const map: Record<string, number> = {};
      for (const b of data ?? []) {
        const key =
          formatNepaliMonthYear(b.month) || b.month?.slice(0, 7) || "";
        if (!key) continue;
        const paid = (b.payments ?? []).reduce(
          (s: number, p: any) => s + Number(p.amount_paid),
          0,
        );
        map[key] = (map[key] ?? 0) + paid;
      }
      setMonthly(
        Object.entries(map)
          .sort((a, b) => a[0].localeCompare(b[0]))
          .slice(-6)
          .map(([label, total]) => ({ label, total })),
      );
    }
    setLoading(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchReports();
    }, [fetchReports]),
  );

  return (
    <SafeAreaView
      className="flex-1"
      style={{ backgroundColor: Colors.background }}
    >
      <View className="px-4 pt-4 flex-row items-center gap-3">
        <Pressable onPress={() => router.back()}>
          <AntDesign name="arrow-left" size={24} color="white" />
        </Pressable>
        <Text className="text-white text-2xl font-bold">Reports</Text>
      </View>

      {loading ? (
        <ActivityIndicator color="#f43f5e" style={{ marginTop: 40 }} />
      ) : (
        <ScrollView className="px-4 mt-6" showsVerticalScrollIndicator={false}>
          <Text className="text-white text-lg font-bold mb-4">
            Income Overview
          </Text>

          <View className="flex-row gap-3 mb-4">
            <View className="flex-1 rounded-2xl bg-slate-800 border border-slate-700 p-4">
              <Text className="text-slate-500 text-xs">Earned</Text>
              <Text className="text-emerald-400 font-bold text-lg mt-1">
                NRS {summary.totalEarned.toLocaleString()}
              </Text>
            </View>
            <View className="flex-1 rounded-2xl bg-slate-800 border border-slate-700 p-4">
              <Text className="text-slate-500 text-xs">Pending</Text>
              <Text className="text-amber-400 font-bold text-lg mt-1">
                NRS {summary.totalPending.toLocaleString()}
              </Text>
            </View>
          </View>

          <View className="flex-row gap-3 mb-4">
            <View className="flex-1 rounded-2xl bg-slate-800 border border-slate-700 p-4">
              <Text className="text-slate-500 text-xs">Net Income</Text>
              <Text
                className={`font-bold text-lg mt-1 ${
                  summary.totalEarned - expenses.thisMonth >= 0
                    ? "text-emerald-400"
                    : "text-rose-400"
                }`}
              >
                NRS{" "}
                {(summary.totalEarned - expenses.thisMonth).toLocaleString()}
              </Text>
            </View>
            <View className="flex-1 rounded-2xl bg-slate-800 border border-slate-700 p-4">
              <Text className="text-slate-500 text-xs">Overdue</Text>
              <Text className="text-rose-400 font-bold text-lg mt-1">
                NRS {summary.totalOverdue.toLocaleString()}
              </Text>
            </View>
          </View>

          {Object.keys(expenses.byCategory).length > 0 && (
            <View className="rounded-2xl bg-slate-800 border border-slate-700 p-4 mb-4">
              <View className="flex-row items-center justify-between mb-1">
                <Text className="text-white font-semibold">
                  Expenses
                </Text>
                <Text className="text-rose-400 font-bold">
                  - NRS {expenses.thisMonth.toLocaleString()}
                </Text>
              </View>
              <Text className="text-slate-500 text-xs mb-3">
                This month&apos;s spending ({expenses.count} total expenses).
              </Text>

              {Object.entries(expenses.byCategory).map(([category, amt]) => (
                <View
                  key={category}
                  className="flex-row justify-between items-center py-2 border-b border-slate-700/40"
                >
                  <Text className="text-slate-300 text-sm">{category}</Text>
                  <Text className="text-slate-200 text-sm font-semibold">
                    NRS {amt.toLocaleString()}
                  </Text>
                </View>
              ))}
            </View>
          )}

          {statusRows.length > 0 && (
            <View className="rounded-2xl bg-slate-800 border border-slate-700 overflow-hidden mb-4">
              <Text className="text-white font-semibold px-4 pt-4 mb-1">
                Floor-wise Rent Status
              </Text>
              <Text className="text-slate-500 text-xs px-4 pb-3">
                Which month each floor has paid rent up to, and what is still
                due this month.
              </Text>

              <View className="flex-row px-4 py-2.5 bg-slate-900/60 border-t border-b border-slate-700">
                <Text className="text-slate-500 text-xs font-semibold flex-[1.1]">
                  Floor
                </Text>
                <Text className="text-slate-500 text-xs font-semibold flex-[1.3]">
                  Paid up to
                </Text>
                <Text className="text-slate-500 text-xs font-semibold flex-1 text-right">
                  This month
                </Text>
              </View>

              {statusRows.map((row, index) => (
                <View
                  key={row.floorId}
                  className={`flex-row px-4 py-3 items-center ${
                    index % 2 === 1 ? "bg-slate-900/40" : ""
                  } ${index === statusRows.length - 1 ? "" : "border-b border-slate-700/40"}`}
                >
                  <View className="flex-[1.1] pr-2">
                    <Text
                      className="text-white text-sm font-semibold"
                      numberOfLines={1}
                    >
                      {row.name}
                    </Text>
                  </View>
                  <View className="flex-[1.3] pr-2">
                    <Text className="text-slate-300 text-sm" numberOfLines={1}>
                      {row.paidUpToLabel}
                    </Text>
                  </View>
                  <View className="flex-1 items-end">
                    {row.thisMonthRemaining > 0 ? (
                      <Text className="text-rose-400 text-sm font-bold">
                        NRS {row.thisMonthRemaining.toLocaleString()}
                      </Text>
                    ) : row.hasCurrentBill ? (
                      <Text className="text-emerald-400 text-sm font-bold">
                        Paid
                      </Text>
                    ) : (
                      <Text className="text-slate-500 text-sm">No bill</Text>
                    )}
                  </View>
                </View>
              ))}

              <View className="flex-row px-4 py-3 items-center bg-rose-500/10 border-t border-slate-700">
                <View className="flex-[1.1]">
                  <Text className="text-slate-300 text-sm font-bold">
                    Total due
                  </Text>
                </View>
                <View className="flex-[1.3]" />
                <View className="flex-1 items-end">
                  <Text className="text-rose-400 text-sm font-bold">
                    NRS{" "}
                    {statusRows
                      .reduce((s, r) => s + r.thisMonthRemaining, 0)
                      .toLocaleString()}
                  </Text>
                </View>
              </View>
            </View>
          )}

          {monthly.length > 0 && (
            <View className="rounded-2xl bg-slate-800 border border-slate-700 p-4">
              <Text className="text-white font-semibold mb-4">
                Income by Month
              </Text>
              <BarChart
                data={{
                  labels: monthly.map((m) => m.label).slice(0, 6),
                  datasets: [{ data: monthly.map((m) => m.total) }],
                }}
                width={Math.min(width - 48, 360)}
                height={220}
                yAxisLabel=""
                yAxisSuffix=""
                fromZero
                showValuesOnTopOfBars
                chartConfig={{
                  backgroundColor: "#1e293b",
                  backgroundGradientFrom: "#1e293b",
                  backgroundGradientTo: "#1e293b",
                  color: (opacity = 1) => `rgba(225, 29, 72, ${opacity})`,
                  labelColor: (_opacity = 1) => "#94a3b8",
                  barPercentage: 0.6,
                }}
                style={{ borderRadius: 12 }}
              />
            </View>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
