import { getDashboardSummary } from "@/services/floorServices";
import { useEffect, useState } from "react";
import { Text, View } from "react-native";

type Summary = {
  totalFloors: number;
  totalEarned: number;
  totalPending: number;
  totalOverdue: number;
};

export default function FloorOverview({ refresh }: { refresh?: number }) {
  const [summary, setSummary] = useState<Summary>({
    totalFloors: 0,
    totalEarned: 0,
    totalPending: 0,
    totalOverdue: 0,
  });

  useEffect(() => {
    (async () => {
      const res = await getDashboardSummary();
      if (res.success && res.data) {
        setSummary(res.data);
      }
    })();
  }, [refresh]);

  return (
    <View className="mx-4 my-4 rounded-2xl bg-slate-800 border border-slate-700 p-4">
      <Text className="text-slate-500 text-xs font-semibold uppercase tracking-wide mb-3">
        This Month
      </Text>

      <View className="flex-row gap-3">
        <View className="flex-1 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 p-3">
          <Text className="text-emerald-400/70 text-xs">Earned</Text>
          <Text
            className="text-emerald-400 font-bold text-lg mt-0.5"
            numberOfLines={1}
          >
            NRS {summary.totalEarned.toLocaleString()}
          </Text>
        </View>
        <View className="flex-1 rounded-2xl bg-amber-500/10 border border-amber-500/20 p-3">
          <Text className="text-amber-400/70 text-xs">Due</Text>
          <Text
            className="text-amber-400 font-bold text-lg mt-0.5"
            numberOfLines={1}
          >
            NRS {summary.totalPending.toLocaleString()}
          </Text>
        </View>
      </View>

      <View className="flex-row gap-3 mt-3">
        <View className="flex-1 rounded-2xl bg-rose-500/10 border border-rose-500/20 p-3">
          <Text className="text-rose-400/70 text-xs">Overdue</Text>
          <Text
            className="text-rose-400 font-bold text-lg mt-0.5"
            numberOfLines={1}
          >
            NRS {summary.totalOverdue.toLocaleString()}
          </Text>
        </View>
        <View className="flex-1 rounded-2xl bg-slate-900 border border-slate-700 p-3">
          <Text className="text-slate-500 text-xs">Floors</Text>
          <Text className="text-white font-bold text-lg mt-0.5">
            {summary.totalFloors}
          </Text>
        </View>
      </View>
    </View>
  );
}
