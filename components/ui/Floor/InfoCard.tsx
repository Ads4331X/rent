import { supabase } from "@/lib/supabase";
import {
  deleteFloor,
  ensureCurrentBills,
  getFloorWithBills,
} from "@/services/floorServices";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { FlatList, Text, View } from "react-native";
import FloorCard from "./FloorCard";
import FloorCardSkeleton from "./FloorCardSkeleton";
import { Floor, FloorMenuAction } from "./utils/types";

export default function InfoCard({ refresh }: { refresh: number }) {
  const [floors, setFloors] = useState<Floor[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    // Auto-adder: ensure this month's bills exist, then fetch.
    ensureCurrentBills().then(() => fetchFloors());

    const existing = supabase
      .getChannels()
      .find((c) => c.topic === "realtime:floors-changes");
    if (existing) supabase.removeChannel(existing);

    const channel = supabase
      .channel("floors-changes")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "floors" },
        (payload) => {
          if (payload.eventType === "INSERT") fetchFloors();
          if (payload.eventType === "DELETE") {
            setFloors((prev) =>
              prev.filter((f) => f.id !== (payload.old as any).id),
            );
          }
          if (payload.eventType === "UPDATE") fetchFloors();
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [refresh]);

  const fetchFloors = async () => {
    setLoading(true);
    try {
      const res = await getFloorWithBills();
      setFloors(Array.isArray(res.data) ? res.data : []);
    } catch {
      setFloors([]);
    } finally {
      setLoading(false);
    }
  };

  const handleAction = async (action: FloorMenuAction, floorId: number) => {
    if (action === "view") {
      // View Details → navigate to floor details page
      router.push(`/floor/${floorId}` as any);
    }

    if (action === "setting") {
      // Setting → navigate to floor settings page
      router.push(`/setting/floor/${floorId}` as any);
    }

    if (action === "edit") router.push(`/floor/${floorId}?edit=true` as any);
    if (action === "delete") {
      const res = await deleteFloor(floorId);

      if (res.success)
        setFloors((prev) => prev.filter((f) => f.id !== floorId));
    }
  };

  if (loading)
    return (
      <View>
        {[1, 2, 3].map((i) => (
          <FloorCardSkeleton key={i} />
        ))}
      </View>
    );

  if (floors.length === 0)
    return (
      <View className="items-center justify-center py-16">
        <Text style={{ color: "#475569" }}>
          No floors yet. Tap + to add one!
        </Text>
      </View>
    );

  return (
    <FlatList
      data={floors}
      keyExtractor={(item) => item.id.toString()}
      renderItem={({ item }) => (
        <FloorCard floor={item} onAction={handleAction} />
      )}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingBottom: 100 }}
      className="mt-2"
    />
  );
}
