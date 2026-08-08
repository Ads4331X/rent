import { Colors } from "@/constants/theme";
import { getDashboardSummary } from "@/services/floorServices";
import { useEffect, useState } from "react";
import { Text, View } from "react-native";

type Summary = {
  totalFloors: number;
  totalEarned: number;
  totalPending: number;
};

export default function FloorOverview({ refresh }: { refresh?: number }) {
  const [summary, setSummary] = useState<Summary>({
    totalFloors: 0,
    totalEarned: 0,
    totalPending: 0,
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
    <View className="bg-red-600 py-4 my-4 rounded-lg w-[95%] self-center">
      <View className="mx-5 gap-3">
        <Text className="text-white/80 text-xs font-medium uppercase tracking-wide">
          Monthly Overview
        </Text>

        <View>
          <Text className="text-white/60 text-xs">Total Earned</Text>
          <Text
            className="text-2xl font-bold text-white"
            style={{ color: Colors.text }}
          >
            NRP {summary.totalEarned.toLocaleString()}
          </Text>
        </View>

        <View className="flex-row justify-between">
          <Text
            className="font-extralight text-white/60"
            style={{ color: Colors.text }}
          >
            Total Pending
          </Text>
          <Text className="font-bold text-white" style={{ color: Colors.text }}>
            NRP {Math.max(summary.totalPending, 0).toLocaleString()}
          </Text>
        </View>

        <View className="flex-row justify-between">
          <Text
            className="font-extralight text-white/60"
            style={{ color: Colors.text }}
          >
            Total Floors
          </Text>
          <Text className="font-bold text-white" style={{ color: Colors.text }}>
            {summary.totalFloors || 0}
          </Text>
        </View>
      </View>
    </View>
  );
}
