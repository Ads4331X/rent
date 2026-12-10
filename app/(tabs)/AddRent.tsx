import {
  addPayment,
  generateReceipt,
  getFloorsForPayment,
  ensurePaymentMethods,
} from "@/services/floorServices";
import AntDesign from "@expo/vector-icons/AntDesign";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

type FloorForPayment = {
  floorId: number;
  name: string;
  billId: number | null;
  month: string | null;
  status: string;
  totalBilled: number;
  totalPaid: number;
  remaining: number;
};

export default function AddRentScreen() {
  const [floors, setFloors] = useState<FloorForPayment[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedFloor, setSelectedFloor] = useState<FloorForPayment | null>(
    null,
  );
  const [amount, setAmount] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [methods, setMethods] = useState<string[]>([]);
  const [method, setMethod] = useState("");
  const [receipt, setReceipt] = useState<any>(null);

  const fetchFloors = useCallback(async () => {
    setLoading(true);
    const res = await getFloorsForPayment();
    setFloors(Array.isArray(res.data) ? res.data : []);
    setLoading(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchFloors();
      ensurePaymentMethods().then((r: any) => {
        const m = Array.isArray(r?.data) ? r.data.map((x: any) => x.name) : [];
        setMethods(m);
        setMethod((prev) => (m.includes(prev) ? prev : (m[0] ?? "")));
      });
    }, [fetchFloors]),
  );

  const { floorId } = useLocalSearchParams<{ floorId?: string }>();

  useEffect(() => {
    if (!floorId) return;
    const match = floors.find((f) => f.floorId === Number(floorId));
    if (match) setSelectedFloor(match);
  }, [floorId, floors]);

  const handleSubmit = async () => {
    if (!selectedFloor?.billId) {
      setError("No bill found for this floor yet.");
      return;
    }
    const amt = Number(amount);
    if (!amt || amt <= 0) {
      setError("Please enter a valid amount.");
      return;
    }
    setError("");
    setSubmitting(true);

    const res = await addPayment(
      selectedFloor.billId,
      amt,
      selectedFloor.totalBilled,
      selectedFloor.totalPaid,
      method || undefined,
    );

    if (!res.success) {
      setSubmitting(false);
      setError(res.error ?? "Failed to record payment");
      return;
    }

    setSubmitting(false);
    Alert.alert("Success", "Payment recorded successfully.");
    setAmount("");
    setSelectedFloor(null);

    // Fetch receipt for the recorded payment
    if (res.data?.id) {
      const rec = await generateReceipt(res.data.id);
      if (rec.success && rec.data) setReceipt(rec.data);
    }

    fetchFloors();
  };

  const renderFloor = ({ item }: { item: FloorForPayment }) => {
    const isSelected = selectedFloor?.floorId === item.floorId;
    return (
      <Pressable
        onPress={() => setSelectedFloor(item)}
        className={`rounded-2xl p-4 mb-3 border ${
          isSelected
            ? "bg-rose-500/10 border-rose-500/50"
            : "bg-slate-800 border-slate-700"
        }`}
      >
        <View className="flex-row items-center justify-between">
          <View className="flex-row items-center gap-3 flex-1">
            <View className="bg-rose-500/20 rounded-xl items-center justify-center w-9 h-9">
              <Text className="text-rose-400 font-bold">
                {item.name[0]?.toUpperCase() ?? "?"}
              </Text>
            </View>
            <View className="flex-1">
              <Text className="text-white font-bold">{item.name}</Text>
              <Text className="text-slate-500 text-xs">
                {item.month
                  ? new Date(item.month).toLocaleDateString("en-US", {
                      month: "short",
                      year: "numeric",
                    })
                  : "No bill"}
              </Text>
            </View>
          </View>
          <View className="items-end">
            <Text className="text-slate-400 text-xs">Due</Text>
            <Text className="text-rose-400 font-bold">
              NRS {Math.max(item.remaining, 0).toLocaleString()}
            </Text>
          </View>
        </View>
      </Pressable>
    );
  };

  return (
    <SafeAreaView className="flex-1 bg-slate-950">
      <View className="px-4 pt-4">
        <Text className="text-white text-2xl font-bold">Collect Rent</Text>
        <Text className="text-slate-400 mt-1">Select a floor, enter amount, and save payment.</Text>
      </View>

      <View className="flex-1 mt-4 px-4">
        {loading ? (
          <ActivityIndicator color="#f43f5e" style={{ marginTop: 40 }} />
        ) : floors.length === 0 ? (
          <View className="items-center justify-center py-20">
            <Text className="text-slate-500">
              No floors yet. Add one from the Floors tab.
            </Text>
          </View>
        ) : (
          <FlatList
            data={floors}
            keyExtractor={(item) => item.floorId.toString()}
            renderItem={renderFloor}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: 20 }}
          />
        )}

        {selectedFloor && (
          <View className="rounded-3xl bg-slate-800 border border-slate-700 p-4 mb-6">
            <Text className="text-white text-[15px] font-semibold mb-1">
              Payment for {selectedFloor.name}
            </Text>
            <Text className="text-slate-400 text-xs mb-3">
              Due: NRS {Math.max(selectedFloor.remaining, 0).toLocaleString()}
            </Text>

            <View className="flex-row gap-2 mb-3">
              <View className="flex-1 rounded-2xl px-4 py-1 bg-slate-900 border border-slate-700">
                <TextInput
                  placeholder="Amount received"
                  placeholderTextColor="#64748b"
                  value={amount}
                  onChangeText={setAmount}
                  keyboardType="numeric"
                  className="text-[15px] py-3 font-medium text-white"
                />
              </View>

              <Pressable
                onPress={handleSubmit}
                disabled={submitting}
                className="bg-emerald-600 active:bg-emerald-700 rounded-2xl px-5 items-center justify-center disabled:opacity-50"
              >
                {submitting ? (
                  <ActivityIndicator color="white" />
                ) : (
                  <AntDesign name="check" size={22} color="white" />
                )}
              </Pressable>
            </View>

            {/* Payment method selector */}
            {methods.length > 0 && (
              <View className="flex-row flex-wrap gap-2 mb-1">
                {methods.map((m) => (
                  <Pressable
                    key={m}
                    onPress={() => setMethod(m)}
                    className={`rounded-xl px-4 py-2 border ${
                      method === m
                        ? "bg-rose-500/20 border-rose-500"
                        : "bg-slate-900 border-slate-700"
                    }`}
                  >
                    <Text
                      className={
                        method === m ? "text-rose-400" : "text-slate-300"
                      }
                    >
                      {m}
                    </Text>
                  </Pressable>
                ))}
              </View>
            )}

            {!!error && (
              <Text className="text-red-500 text-sm mt-3">{error}</Text>
            )}
          </View>
        )}
      </View>

      {/* Receipt modal */}
      <Modal
        visible={!!receipt}
        transparent
        animationType="slide"
        onRequestClose={() => setReceipt(null)}
      >
        <Pressable
          className="flex-1 justify-end bg-black/50"
          onPress={() => setReceipt(null)}
        >
          <Pressable
            className="rounded-t-3xl bg-slate-900 p-6"
            onPress={(e) => e.stopPropagation()}
          >
            <View className="items-center pb-4">
              <View className="h-1 w-10 rounded-full bg-slate-700" />
            </View>
            <Text className="text-white text-xl font-bold text-center">
              Payment Receipt
            </Text>
            <Text className="text-slate-500 text-center text-xs mt-1">
              {receipt?.bills?.floors?.name ?? "Rent Payment"}
            </Text>

            <View className="rounded-2xl bg-slate-800 border border-slate-700 p-4 mt-4 gap-2">
              <View className="flex-row justify-between">
                <Text className="text-slate-400">Amount</Text>
                <Text className="text-white font-bold">
                  NRS {Number(receipt?.amount_paid ?? 0).toLocaleString()}
                </Text>
              </View>
              {receipt?.method && (
                <View className="flex-row justify-between">
                  <Text className="text-slate-400">Method</Text>
                  <Text className="text-white">{receipt.method}</Text>
                </View>
              )}
              <View className="flex-row justify-between">
                <Text className="text-slate-400">Date</Text>
                <Text className="text-white">
                  {receipt?.created_at
                    ? new Date(receipt.created_at).toLocaleDateString()
                    : "-"}
                </Text>
              </View>
            </View>

            <Pressable
              onPress={() => setReceipt(null)}
              className="mt-5 bg-rose-600 rounded-2xl py-3 items-center"
            >
              <Text className="text-white font-bold">Close</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}
