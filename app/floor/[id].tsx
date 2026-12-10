import { Colors } from "@/constants/theme";
import {
  addPayment,
  getBillItems,
  getFloorDetailWithId,
  updateBillMonth,
  updateFloorDetails,
} from "@/services/floorServices";
import NepaliDatePicker from "@/components/ui/NepaliDatePicker";
import { nepaliToJsDate, toNepaliDate } from "@/lib/nepaliCalendar";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Text } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import FloorDetails from "./FloorDetails";

export default function Page() {
  const { id, edit } = useLocalSearchParams();
  const isEdit = edit === "true";

  const [form, setForm] = useState({
    floorName: "",
    tenantName: "",
    rent: 0,
    electricityRate: 0,
    electricityUnit: 0,
    prevReading: 0,
    currReading: 0,
    water: 0,
    garbage: 0,
  });
  const [billMonth, setBillMonth] = useState<string | null>(null);
  const [billId, setBillId] = useState<number | null>(null);
  const [totalBilled, setTotalBilled] = useState(0);
  const [totalPaid, setTotalPaid] = useState(0);
  const [history, setHistory] = useState<any[]>([]);
  const [billItems, setBillItems] = useState<any[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [monthPickerOpen, setMonthPickerOpen] = useState(false);

  const fetchBillItems = async (billId: number | null) => {
    if (!billId) {
      setBillItems([]);
      return;
    }
    const res = await getBillItems(billId);
    setBillItems(
      (Array.isArray(res.data) ? res.data : []).map((i: any) => ({
        id: i.id,
        name: i.name,
        quantity: i.quantity,
        rate: i.rate,
      })),
    );
  };

  const fetchDetails = async () => {
    const res = await getFloorDetailWithId(id);

    if (res.success) {
      const elec = res.data?.billItems.find((i: any) => i.name === "Electricity Units");
      const data = {
        floorName: res.data?.name || "",
        tenantName: res.data?.tenantName || "",
        rent: res.data?.billItems.find((i: any) => i.name === "Rent")?.rate || 0,
        electricityRate: elec?.rate || 0,
        electricityUnit: elec?.quantity || 0,
        prevReading: res.data?.prevReading || 0,
        currReading: res.data?.currReading || 0,
        water: res.data?.billItems.find((i: any) => i.name === "Water")?.rate || 0,
        garbage: res.data?.billItems.find((i: any) => i.name === "Garbage")?.rate || 0,
      };

      setForm(data);
      setBillMonth(res.data?.month ?? null);
      setBillId(res.data?.id ?? null);
      setTotalBilled(res.data?.totalBilled ?? 0);
      setTotalPaid(res.data?.totalPaid ?? 0);
      setHistory(res.data?.history ?? []);
      fetchBillItems(res.data?.id ?? null);
    }
  };

  useEffect(() => {
    fetchDetails();
  }, []);

  const handleChange = (key: string, value: string) => {
    setForm((prev) => ({
      ...prev,
      [key]: value,
    }));
  };

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    setError("");

    const res = await updateFloorDetails(id, form, billId);

    setSaving(false);

    if (!res.success) {
      setError(res.error ?? "Failed to save");
      return;
    }

    await fetchDetails();
    router.replace(`/floor/${id}` as any);
  };

  const handleAddPayment = async (amount: number) => {
    if (!billId) {
      setError("No bill found for this month yet");
      return;
    }
    setError("");

    const res = await addPayment(billId, amount, totalBilled, totalPaid);

    if (!res.success) {
      setError(res.error ?? "Failed to record payment");
      return;
    }

    await fetchDetails();
  };

  const handleMonthPicked = async (picked: Date) => {
    setMonthPickerOpen(false);
    if (!billId) {
      setError("No bill found for this month yet");
      return;
    }

    const pickedBs = toNepaliDate(picked);
    const first = nepaliToJsDate(pickedBs.year, pickedBs.month, 1);
    const pad = (n: number) => String(n).padStart(2, "0");
    const iso = `${first.getFullYear()}-${pad(first.getMonth() + 1)}-${pad(
      first.getDate(),
    )}`;

    const res = await updateBillMonth(billId, iso);
    if (!res.success) {
      setError(res.error ?? "Failed to change month");
      return;
    }
    setError("");
    await fetchDetails();
  };

  return (
    <SafeAreaView
      className="flex-1"
      style={{ backgroundColor: Colors.background }}
    >
      <FloorDetails
        floorId={String(id)}
        editable={isEdit}
        form={form}
        onChange={handleChange}
        onSave={handleSave}
        onAddPayment={handleAddPayment}
        onChangeMonth={billId ? () => setMonthPickerOpen(true) : undefined}
        billId={billId}
        billItems={billItems}
        onBillItemsChange={() => fetchBillItems(billId)}
        saving={saving}
        month={billMonth}
        totalBilled={totalBilled}
        totalPaid={totalPaid}
        history={history}
      />
      {!!error && (
        <Text className="text-red-500 text-center px-4 pb-4">{error}</Text>
      )}
      <NepaliDatePicker
        visible={monthPickerOpen}
        value={billMonth ?? new Date()}
        onClose={() => setMonthPickerOpen(false)}
        onSelect={handleMonthPicked}
        title="Select rent month (BS)"
      />
    </SafeAreaView>
  );
}
