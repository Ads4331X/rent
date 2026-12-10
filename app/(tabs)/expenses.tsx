import { Colors } from "@/constants/theme";
import {
  addExpense,
  deleteExpense,
  getExpenses,
  getExpensesSummary,
  Expense,
} from "@/services/expenseServices";
import AntDesign from "@expo/vector-icons/AntDesign";
import Feather from "@expo/vector-icons/Feather";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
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

const CATEGORIES = [
  "Maintenance",
  "Water",
  "Electricity",
  "Tax",
  "Internet",
  "Cleaning",
  "Furniture",
  "Other",
];

const CATEGORY_COLORS: Record<string, string> = {
  Maintenance: "#f43f5e",
  Water: "#38bdf8",
  Electricity: "#fbbf24",
  Tax: "#a78bfa",
  Internet: "#34d399",
  Cleaning: "#fb923c",
  Furniture: "#e879f9",
  Other: "#94a3b8",
};

export default function ExpensesScreen() {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [total, setTotal] = useState(0);
  const [thisMonth, setThisMonth] = useState(0);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState("");

  const [modalVisible, setModalVisible] = useState(false);
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("Maintenance");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const fetchExpenses = useCallback(async () => {
    const [listRes, sumRes] = await Promise.all([
      getExpenses(),
      getExpensesSummary(),
    ]);
    setExpenses(Array.isArray(listRes.data) ? listRes.data : []);
    setTotal(sumRes.data?.total ?? 0);
    setThisMonth(sumRes.data?.thisMonth ?? 0);
    setFetchError(!listRes.success ? (listRes.error ?? "") : "");
    setLoading(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchExpenses();
    }, [fetchExpenses]),
  );

  const openAdd = () => {
    setAmount("");
    setDescription("");
    setCategory("Maintenance");
    setError("");
    setModalVisible(true);
  };

  const handleAdd = async () => {
    const amt = Number(amount);
    if (!amt || amt <= 0) {
      setError("Enter a valid amount");
      return;
    }
    setError("");
    setSubmitting(true);
    const res = await addExpense({ amount: amt, category, description });
    setSubmitting(false);
    if (!res.success) {
      setError(res.error ?? "Failed to add expense");
      return;
    }
    setModalVisible(false);
    await fetchExpenses();
  };

  const confirmDelete = (item: Expense) => {
    Alert.alert(
      "Delete Expense",
      `Delete "${item.description || item.category}" of NRS ${item.amount.toLocaleString()}?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            await deleteExpense(item.id);
            fetchExpenses();
          },
        },
      ],
    );
  };

  const renderItem = ({ item }: { item: Expense }) => {
    const color = CATEGORY_COLORS[item.category] ?? "#94a3b8";
    return (
      <View className="rounded-2xl bg-slate-800 border border-slate-700 p-4 mb-3">
        <View className="flex-row items-center gap-3">
          <View
            className="w-9 h-9 rounded-xl items-center justify-center"
            style={{ backgroundColor: `${color}22` }}
          >
            <Text className="text-xs font-bold" style={{ color }}>
              {item.category[0]}
            </Text>
          </View>
          <View className="flex-1">
            <View className="flex-row items-center gap-2">
              <Text className="text-white font-semibold text-sm">
                {item.category}
              </Text>
              {item.description ? (
                <Text
                  className="text-slate-500 text-xs flex-1"
                  numberOfLines={1}
                >
                  · {item.description}
                </Text>
              ) : null}
            </View>
            <Text className="text-slate-500 text-xs mt-0.5">
              {item.expenseDate
                ? new Date(item.expenseDate).toLocaleDateString("en-US", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })
                : ""}
            </Text>
          </View>
          <Text className="text-rose-400 font-bold text-sm">
            - NRS {item.amount.toLocaleString()}
          </Text>
          <Pressable onPress={() => confirmDelete(item)} hitSlop={8} className="p-1">
            <Feather name="trash-2" size={16} color="#64748b" />
          </Pressable>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView className="flex-1" style={{ backgroundColor: Colors.background }}>
      <View className="px-4 pt-4">
        <Text className="text-white text-2xl font-bold">Expenses</Text>
        <Text className="text-slate-500 mt-1">
          Track maintenance, taxes and other costs.
        </Text>
      </View>

      <View className="flex-row gap-3 px-4 mt-5 mb-4">
        <View className="flex-1 rounded-2xl bg-slate-800 border border-slate-700 p-4">
          <Text className="text-slate-500 text-xs">This month</Text>
          <Text className="text-rose-400 font-bold text-lg mt-1">
            NRS {thisMonth.toLocaleString()}
          </Text>
        </View>
        <View className="flex-1 rounded-2xl bg-slate-800 border border-slate-700 p-4">
          <Text className="text-slate-500 text-xs">All time</Text>
          <Text className="text-white font-bold text-lg mt-1">
            NRS {total.toLocaleString()}
          </Text>
        </View>
      </View>

      <View className="flex-1 px-4">
        {loading ? (
          <ActivityIndicator color="#f43f5e" style={{ marginTop: 40 }} />
        ) : fetchError ? (
          <View className="rounded-2xl bg-rose-500/10 border border-rose-500/30 p-4 mt-4">
            <Text className="text-rose-400 font-semibold text-sm mb-1">
              Couldn&apos;t load expenses
            </Text>
            <Text className="text-slate-400 text-xs">
              {fetchError}. Run{" "}
              <Text className="text-slate-200 font-mono">supabase/migrations/0001_expenses.sql</Text>{" "}
              in the Supabase SQL editor to create the expenses table.
            </Text>
          </View>
        ) : expenses.length === 0 ? (
          <View className="items-center justify-center py-20">
            <Text className="text-slate-500">
              No expenses yet. Tap + to add one.
            </Text>
          </View>
        ) : (
          <FlatList
            data={expenses}
            keyExtractor={(item) => item.id.toString()}
            renderItem={renderItem}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: 100 }}
          />
        )}
      </View>

      <Pressable
        onPress={openAdd}
        style={{ backgroundColor: Colors.primary }}
        className="rounded-full p-4 m-2 items-center justify-center absolute bottom-0 right-0"
      >
        <AntDesign name="plus" size={24} color="white" />
      </Pressable>

      <Modal
        visible={modalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setModalVisible(false)}
      >
        <Pressable
          className="flex-1 justify-end bg-black/50"
          onPress={() => setModalVisible(false)}
        >
          <Pressable
            className="rounded-t-3xl bg-slate-900 p-6"
            onPress={(e) => e.stopPropagation()}
          >
            <View className="items-center pb-4">
              <View className="h-1 w-10 rounded-full bg-slate-700" />
            </View>
            <Text className="text-white text-xl font-bold text-center">
              Add Expense
            </Text>

            <View className="rounded-2xl bg-slate-800 border border-slate-700 px-4 py-1 mt-4">
              <TextInput
                placeholder="Amount (NRS)"
                placeholderTextColor="#64748b"
                value={amount}
                onChangeText={setAmount}
                keyboardType="numeric"
                className="text-[15px] py-3 font-medium text-white"
              />
            </View>

            <Text className="text-slate-400 text-xs font-semibold uppercase mt-4 mb-2">
              Category
            </Text>
            <View className="flex-row flex-wrap gap-2">
              {CATEGORIES.map((c) => {
                const active = category === c;
                const color = CATEGORY_COLORS[c] ?? "#94a3b8";
                return (
                  <Pressable
                    key={c}
                    onPress={() => setCategory(c)}
                    className={`rounded-xl px-4 py-2 border ${
                      active
                        ? "border-rose-500 bg-rose-500/15"
                        : "border-slate-700 bg-slate-800"
                    }`}
                  >
                    <Text className={active ? "text-rose-400" : "text-slate-300"}>
                      {c}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text className="text-slate-400 text-xs font-semibold uppercase mt-4 mb-2">
              Description (optional)
            </Text>
            <View className="rounded-2xl bg-slate-800 border border-slate-700 px-4 py-1">
              <TextInput
                placeholder="e.g. Water pipe repair"
                placeholderTextColor="#64748b"
                value={description}
                onChangeText={setDescription}
                className="text-[15px] py-3 font-medium text-white"
              />
            </View>

            {!!error && <Text className="text-red-500 text-sm mt-3">{error}</Text>}

            <Pressable
              onPress={handleAdd}
              disabled={submitting}
              className="mt-5 bg-rose-600 rounded-2xl py-3 items-center disabled:opacity-50"
            >
              {submitting ? (
                <ActivityIndicator color="white" />
              ) : (
                <Text className="text-white font-bold">Add Expense</Text>
              )}
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}
