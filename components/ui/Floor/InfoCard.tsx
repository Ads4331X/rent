import { supabase } from "@/lib/supabase";
import {
  deleteFloor,
  ensureCurrentBills,
  getFloorWithBills,
} from "@/services/floorServices";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  FlatList,
  RefreshControl,
  Text,
  TextInput,
  View,
} from "react-native";
import FloorCard from "./FloorCard";
import FloorCardSkeleton from "./FloorCardSkeleton";
import { Floor, FloorMenuAction } from "./utils/types";

export default function InfoCard({ refresh }: { refresh: number }) {
  const [floors, setFloors] = useState<Floor[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState("");
  const loadedRef = useRef(false);

  const filtered = useMemo(
    () =>
      query.trim()
        ? floors.filter((f) =>
            f.name.toLowerCase().includes(query.trim().toLowerCase()),
          )
        : floors,
    [floors, query],
  );

  const fetchFloors = useCallback(async (opts?: { pull?: boolean }) => {
    if (opts?.pull) setRefreshing(true);
    else if (!loadedRef.current) setLoading(true);
    try {
      const res = await getFloorWithBills();
      setFloors(Array.isArray(res.data) ? res.data : []);
    } catch {
      setFloors([]);
    } finally {
      loadedRef.current = true;
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    // Auto-adder: ensure this month's bills exist, then fetch.
    ensureCurrentBills().then(() => fetchFloors());
  }, [refresh, fetchFloors]);

  // Realtime subscription lives for the lifetime of the component so that
  // refreshes don't tear it down and rebuild it every time.
  useEffect(() => {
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
  }, [fetchFloors]);

  const handleAction = async (action: FloorMenuAction, floorId: number) => {
    if (action === "view") {
      router.push(`/floor/${floorId}` as any);
    }

    if (action === "collect") {
      router.push(`/(tabs)/AddRent?floorId=${floorId}` as any);
    }

    if (action === "setting") {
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
    <View className="flex-1">
      <View className="px-4 py-2">
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search floors by name..."
          placeholderTextColor="#64748b"
          className="bg-slate-800 border border-slate-700 rounded-2xl px-4 py-3 text-white"
        />
      </View>

      {filtered.length === 0 ? (
        <View className="items-center justify-center py-16">
          <Text style={{ color: "#475569" }}>No matching floors.</Text>
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id.toString()}
          renderItem={({ item }) => (
            <FloorCard floor={item} onAction={handleAction} />
          )}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 100 }}
          className="mt-2"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => fetchFloors({ pull: true })}
              tintColor="#64748b"
            />
          }
        />
      )}
    </View>
  );
}
