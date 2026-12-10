import { formatNepaliMonthYear } from "@/lib/nepaliCalendar";
import { supabase } from "@/lib/supabase";

type FloorDefaults = {
  rent: number;
  water: number;
  garbage: number;
  electricityRate: number;
};

/* -------------------------
   AUTO-RENT ADDER HELPERS
-------------------------- */
// Current month key in "YYYY-MM" form (used to identify "this month").
const monthKeyOf = (dateStr?: string | null): string =>
  dateStr ? String(dateStr).slice(0, 7) : "";

const currentMonthStartISO = (): string => {
  const now = new Date();
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), 1)).toISOString();
};

export const currentYearMonth = (): string => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
};

/**
 * Auto-generates this month's bill for every floor that doesn't have one yet,
 * using each floor's saved defaults (rent, water, garbage, electricity_rate).
 * This is the "auto rent adder" — call it when the app loads so each floor's
 * rent is automatically billed every month.
 */
export const ensureCurrentBills = async () => {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return { success: false, error: "Not logged in" };

  const current = currentYearMonth();

  // Fetch all floors (with their defaults and existing bills) for this owner.
  const { data: floors, error } = await supabase
    .from("floors")
    .select(`id, name, floor_defaults (*), bills (id, month)`)
    .eq("owner_id", session.user.id);

  if (error) return { success: false, error: error.message };

  const created = [];
  for (const floor of floors ?? []) {
    // Does this floor already have a bill for the current month?
    const hasThisMonthBill = (floor.bills ?? []).some(
      (b: any) => monthKeyOf(b.month) === current,
    );
    if (hasThisMonthBill) continue;

    const defaults = floor.floor_defaults?.[0] ?? {};

    // Create the month's bill
    const { data: bill, error: billError } = await supabase
      .from("bills")
      .insert({
        floor_id: floor.id,
        month: currentMonthStartISO(),
        status: "pending",
        total_billed:
          Number(defaults.rent ?? 0) +
          Number(defaults.water ?? 0) +
          Number(defaults.garbage ?? 0) +
          Number(defaults.electricity_rate ?? 0) * 1,
      })
      .select("id")
      .single();

    if (billError) continue;

    // Attach the standard bill_items
    const items = [
      {
        bill_id: bill.id,
        name: "Rent",
        quantity: 1,
        rate: Number(defaults.rent ?? 0),
      },
      {
        bill_id: bill.id,
        name: "Water",
        quantity: 1,
        rate: Number(defaults.water ?? 0),
      },
      {
        bill_id: bill.id,
        name: "Garbage",
        quantity: 1,
        rate: Number(defaults.garbage ?? 0),
      },
      {
        bill_id: bill.id,
        name: "Electricity Units",
        quantity: 1,
        rate: Number(defaults.electricity_rate ?? 0),
      },
    ];

    const { error: itemsError } = await supabase
      .from("bill_items")
      .insert(items);

    if (!itemsError) created.push({ floorId: floor.id, billId: bill.id });
  }

  return { success: true, created };
};

export const createFloor = async (name: string, defaults: FloorDefaults) => {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return { success: false, error: "Not logged in" };

  // 1. Create the floor, and get its id back so we can attach defaults to it.
  const { data: floor, error: floorError } = await supabase
    .from("floors")
    .insert({ name, owner_id: session.user.id })
    .select("id")
    .single();

  if (floorError) {
    if (floorError.code === "23505")
      return {
        success: false,
        error: "A floor with this name already exists",
      };
    return { success: false, error: floorError.message };
  }

  // 2. Attach the default values the user set in the "Add Floor" form.
  const { error: defaultsError } = await supabase
    .from("floor_defaults")
    .insert({
      floor_id: floor.id,
      rent: defaults.rent,
      water: defaults.water,
      garbage: defaults.garbage,
      electricity_rate: defaults.electricityRate,
    });

  if (defaultsError) {
    // Floor was created but defaults failed to save — clean up so we don't
    // leave a floor with no defaults row behind.
    await supabase.from("floors").delete().eq("id", floor.id);
    return { success: false, error: defaultsError.message };
  }

  return { success: true, error: "" };
};

export const getFloorWithBills = async () => {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return { success: false, error: "Not logged in", data: [] };

  const { data, error } = await supabase
    .from("floors")
    .select(`*, bills (*, bill_items (*), payments (*))`)
    .eq("owner_id", session.user.id)
    .order("created_at", { ascending: true });

  if (error) return { success: false, error: error.message, data: [] };

  const transformed = data.map((floor) => {
    // Pick the CURRENT month's bill (most recent), not the oldest one.
    const bills = [...(floor.bills ?? [])].sort((a: any, b: any) =>
      String(b.month).localeCompare(String(a.month)),
    );
    const bill = bills[0] ?? null;
    const totalBilled = (bill?.bill_items ?? []).reduce(
      (s: number, i: any) => s + Number(i.rate) * Number(i.quantity),
      0,
    );
    const totalPaid =
      bill?.payments.reduce(
        (s: number, p: any) => s + Number(p.amount_paid),
        0,
      ) ?? 0;

    const tenantName = bill?.tenant_name ?? floor.tenant_name ?? "";
    return {
      id: floor.id,
      name: floor.name,
      tenantName,
      status: bill?.status ?? "no bill",
      totalBilled,
      totalPaid,
      remaining: totalBilled - totalPaid,
    };
  });

  return { success: true, data: transformed };
};

export const getAllFloors = async () => {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return { success: false, error: "Not logged in", data: [] };

  const { data, error } = await supabase
    .from("floors")
    .select(`id, name, bills (id, month, status)`)
    .eq("owner_id", session.user.id)
    .order("created_at", { ascending: true });

  if (error) return { success: false, error: error.message, data: [] };

  const current = currentYearMonth();
  const transformed = (data ?? []).map((floor: any) => {
    const bills = [...(floor.bills ?? [])].sort((a: any, b: any) =>
      String(b.month).localeCompare(String(a.month)),
    );
    const currentBill = bills.find((b: any) => monthKeyOf(b.month) === current);
    return {
      id: floor.id,
      name: floor.name,
      billId: currentBill?.id ?? bills[0]?.id ?? null,
      status: currentBill?.status ?? "no bill",
    };
  });

  return { success: true, data: transformed };
};

export const deleteFloor = async (id: number) => {
  const { data, error } = await supabase.from("floors").delete().eq("id", id);
  if (error) return { success: false, error: error.message, data: [] };
  return {
    success: true,
    data: data,
  };
};

export const getFloorDefaults = async (floorId: any) => {
  const { data, error } = await supabase
    .from("floor_defaults")
    .select("*")
    .eq("floor_id", floorId)
    .maybeSingle();

  if (error) return { success: false, error: error.message, data: null };

  return {
    success: true,
    data: {
      rent: Number(data?.rent ?? 0),
      water: Number(data?.water ?? 0),
      garbage: Number(data?.garbage ?? 0),
      electricityRate: Number(data?.electricity_rate ?? 0),
    },
  };
};

export const updateFloorDefaults = async (
  floorId: any,
  defaults: {
    rent: number;
    water: number;
    garbage: number;
    electricityRate: number;
  },
) => {
  const { error } = await supabase.from("floor_defaults").upsert({
    floor_id: floorId,
    rent: defaults.rent,
    water: defaults.water,
    garbage: defaults.garbage,
    electricity_rate: defaults.electricityRate,
    updated_at: new Date().toISOString(),
  });

  if (error) return { success: false, error: error.message };
  return { success: true };
};

export const getFloorDetailWithId = async (floorID: any) => {
  const { data, error } = await supabase
    .from("floors")
    .select(
      `name, tenant_name, bills (id, month, status, tenant_name, prev_reading, curr_reading, notes, bill_items (id, name, quantity, rate), payments (id, amount_paid, method, paid_on, note, created_at))`,
    )
    .eq("id", floorID)
    .single();

  if (error) return { success: false, error: error.message, data: null };

  const bills = data.bills?.length
    ? [...data.bills].sort((a: any, b: any) =>
        String(b.month).localeCompare(String(a.month)),
      )
    : [];
  const bill = bills[0] ?? null;

  const totalBilled =
    bill?.bill_items?.reduce(
      (s: number, i: any) => s + Number(i.quantity) * Number(i.rate),
      0,
    ) ?? 0;
  const totalPaid =
    bill?.payments?.reduce(
      (s: number, p: any) => s + Number(p.amount_paid),
      0,
    ) ?? 0;

  const history = bills.map((b: any) => {
    const billed =
      b.bill_items?.reduce(
        (s: number, i: any) => s + Number(i.quantity) * Number(i.rate),
        0,
      ) ?? 0;
    const paid =
      b.payments?.reduce((s: number, p: any) => s + Number(p.amount_paid), 0) ??
      0;
    const rentItem = (b.bill_items ?? []).find((i: any) => i.name === "Rent");
    const elecItem = (b.bill_items ?? []).find(
      (i: any) => i.name === "Electricity Units",
    );
    return {
      id: b.id,
      month: b.month,
      status: b.status,
      tenantName: b.tenant_name ?? data.tenant_name ?? "",
      rent: Number(rentItem?.rate ?? 0),
      prevReading: Number(b.prev_reading ?? 0),
      currReading: Number(b.curr_reading ?? 0),
      units: Number(elecItem?.quantity ?? 0),
      electricityRate: Number(elecItem?.rate ?? 0),
      electricityAmount: Number(elecItem?.quantity ?? 0) * Number(elecItem?.rate ?? 0),
      totalBilled: billed,
      totalPaid: paid,
      remaining: billed - paid,
      payments: b.payments ?? [],
    };
  });

  return {
    success: true,
    data: {
      id: bill?.id ?? null,
      name: data.name,
      tenantName: bill?.tenant_name ?? data.tenant_name ?? "",
      status: bill?.status ?? "no bill",
      month: bill?.month ?? null,
      prevReading: Number(bill?.prev_reading ?? 0),
      currReading: Number(bill?.curr_reading ?? 0),
      notes: bill?.notes ?? "",
      totalBilled,
      totalPaid,
      remaining: totalBilled - totalPaid,
      billItems: bill?.bill_items ?? [],
      payments: bill?.payments ?? [],
      history,
    },
  };
};

export const updateFloorDetails = async (
  floorId: any,
  form: Record<string, string | number>,
  billId: number | null,
) => {
  const { error: nameError } = await supabase
    .from("floors")
    .update({ name: form.floorName, tenant_name: String(form.tenantName ?? "") })
    .eq("id", floorId);
  if (nameError) return { success: false, error: nameError.message };

  const { error: defaultsError } = await supabase
    .from("floor_defaults")
    .upsert({
      floor_id: floorId,
      rent: Number(form.rent) || 0,
      water: Number(form.water) || 0,
      garbage: Number(form.garbage) || 0,
      electricity_rate: Number(form.electricityRate) || 0,
      updated_at: new Date().toISOString(),
    });
  if (defaultsError) return { success: false, error: defaultsError.message };

  if (billId) {
    const prev = Number(form.prevReading) || 0;
    const curr = Number(form.currReading) || 0;
    const units = Math.max(curr - prev, 0);
    const rate = Number(form.electricityRate) || 0;
    const rent = Number(form.rent) || 0;
    const water = Number(form.water) || 0;
    const garbage = Number(form.garbage) || 0;
    const total = rent + water + garbage + units * rate;

    const { error: billErr } = await supabase
      .from("bills")
      .update({
        tenant_name: String(form.tenantName ?? ""),
        prev_reading: prev,
        curr_reading: curr,
        total_billed: total,
      })
      .eq("id", billId);
    if (billErr) return { success: false, error: billErr.message };

    const standard = [
      { name: "Rent", quantity: 1, rate: rent },
      { name: "Water", quantity: 1, rate: water },
      { name: "Garbage", quantity: 1, rate: garbage },
      { name: "Electricity Units", quantity: units, rate },
    ];

    // Update existing standard items; insert missing ones. Preserve custom items.
    const { data: existing } = await supabase
      .from("bill_items")
      .select("id, name")
      .eq("bill_id", billId);
    const byName = new Map((existing ?? []).map((i: any) => [i.name, i.id]));

    for (const item of standard) {
      const existingId = byName.get(item.name);
      if (existingId) {
        const { error } = await supabase
          .from("bill_items")
          .update({ quantity: item.quantity, rate: item.rate })
          .eq("id", existingId);
        if (error) return { success: false, error: error.message };
      } else {
        const { error } = await supabase
          .from("bill_items")
          .insert({ bill_id: billId, ...item });
        if (error) return { success: false, error: error.message };
      }
    }

    // Recompute total including any custom items.
    await recomputeBillTotal(billId);

    // Sync status based on payments.
    const { data: payments } = await supabase
      .from("payments")
      .select("amount_paid")
      .eq("bill_id", billId);
    const paid = (payments ?? []).reduce((s: number, p: any) => s + Number(p.amount_paid), 0);
    const { data: billRow } = await supabase
      .from("bills")
      .select("total_billed")
      .eq("id", billId)
      .single();
    const billed = Number(billRow?.total_billed ?? total);
    const status = billed <= 0 ? "pending" : paid >= billed ? "paid" : paid > 0 ? "partial" : "pending";
    await supabase.from("bills").update({ status }).eq("id", billId);
  }

  return { success: true };
};

export const getOverdueTotal = async () => {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return { success: false, error: "Not logged in", data: 0 };

  const { data, error } = await supabase
    .from("floors")
    .select(
      `bills (month, bill_items (rate, quantity), payments (amount_paid))`,
    )
    .eq("owner_id", session.user.id);

  if (error) return { success: false, error: error.message, data: 0 };

  const currentStart = currentMonthStartISO();
  let overdue = 0;

  for (const floor of data ?? []) {
    for (const b of (floor.bills ?? []) as any[]) {
      // Skip the current month and any future bills.
      if (String(b.month).localeCompare(currentStart) >= 0) continue;
      const billed = (b.bill_items ?? []).reduce(
        (s: number, i: any) => s + Number(i.rate) * Number(i.quantity),
        0,
      );
      const paid = (b.payments ?? []).reduce(
        (s: number, p: any) => s + Number(p.amount_paid),
        0,
      );
      overdue += Math.max(billed - paid, 0);
    }
  }

  return { success: true, data: overdue };
};

export const getDashboardSummary = async () => {
  const res = await getFloorWithBills();
  if (!res.success) return { success: false, error: res.error, data: null };

  const floors = res.data;
  const totalFloors = floors.length;
  const totalEarned = floors.reduce(
    (s: number, f: any) => s + Number(f.totalPaid),
    0,
  );
  const totalPending = floors.reduce(
    (s: number, f: any) => s + Number(f.remaining),
    0,
  );

  const overdueRes = await getOverdueTotal();
  const totalOverdue = overdueRes.success ? Number(overdueRes.data) : 0;

  return {
    success: true,
    data: { totalFloors, totalEarned, totalPending, totalOverdue },
  };
};

/* -------------------------
   FLOOR-WISE RENT STATUS REPORT
---------------------------- */
export type RentStatusRow = {
  floorId: number;
  name: string;
  paidUpToLabel: string;
  thisMonthRemaining: number;
  hasCurrentBill: boolean;
};

export const getRentStatusReport = async () => {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return { success: false, error: "Not logged in", data: [] };

  const { data, error } = await supabase
    .from("floors")
    .select(
      `id, name, bills (id, month, status, bill_items (rate, quantity), payments (amount_paid))`,
    )
    .eq("owner_id", session.user.id)
    .order("created_at", { ascending: true });

  if (error) return { success: false, error: error.message, data: [] };

  const current = currentYearMonth();

  const rows: RentStatusRow[] = (data ?? []).map((floor) => {
    const bills = [...(floor.bills ?? [])].sort((a: any, b: any) =>
      String(a.month).localeCompare(String(b.month)),
    );

    let paidUpTo: string | null = null;
    let thisMonthRemaining = 0;
    let hasCurrentBill = false;

    for (const b of bills as any[]) {
      const billed = (b.bill_items ?? []).reduce(
        (s: number, i: any) => s + Number(i.rate) * Number(i.quantity),
        0,
      );
      const paid = (b.payments ?? []).reduce(
        (s: number, p: any) => s + Number(p.amount_paid),
        0,
      );
      const monthKey = monthKeyOf(b.month);

      if (billed > 0 && paid >= billed) paidUpTo = b.month;
      if (monthKey === current) {
        hasCurrentBill = true;
        thisMonthRemaining = Math.max(billed - paid, 0);
      }
    }

    return {
      floorId: floor.id,
      name: floor.name,
      paidUpToLabel: paidUpTo ? formatNepaliMonthYear(paidUpTo) : "Not paid yet",
      thisMonthRemaining,
      hasCurrentBill,
    };
  });

  return { success: true, data: rows };
};

export const getFloorsForPayment = async () => {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return { success: false, error: "Not logged in", data: [] };

  const { data, error } = await supabase
    .from("floors")
    .select(
      `id, name, bills (id, month, status, payments (amount_paid), bill_items (rate, quantity))`,
    )
    .eq("owner_id", session.user.id);

  if (error) return { success: false, error: error.message, data: [] };

  const transformed = (data ?? []).map((floor) => {
    const bills = [...(floor.bills ?? [])].sort((a: any, b: any) =>
      String(b.month).localeCompare(String(a.month)),
    );
    const bill = bills[0] ?? null;
    const totalBilled = (bill?.bill_items ?? []).reduce(
      (s: number, i: any) => s + Number(i.rate) * Number(i.quantity),
      0,
    );
    const totalPaid = (bill?.payments ?? []).reduce(
      (s: number, p: any) => s + Number(p.amount_paid),
      0,
    );

    return {
      floorId: floor.id,
      name: floor.name,
      billId: bill?.id ?? null,
      month: bill?.month ?? null,
      status: bill?.status ?? "no bill",
      totalBilled,
      totalPaid,
      remaining: totalBilled - totalPaid,
    };
  });

  return { success: true, data: transformed };
};

export const addPayment = async (
  billId: number,
  amount: number,
  totalBilled: number,
  currentTotalPaid: number,
  method?: string,
) => {
  if (!billId) return { success: false, error: "No bill found" };
  if (!amount || amount <= 0)
    return { success: false, error: "Enter a valid amount" };

  const payload: any = { bill_id: billId, amount_paid: amount, method: method ?? null };
  // paid_on column exists in new schema; ignore if missing by retrying without it
  let { data: payment, error: insertError } = await supabase
    .from("payments")
    .insert({ ...payload, paid_on: new Date().toISOString().slice(0, 10) })
    .select("id")
    .single();

  if (insertError && /paid_on/.test(insertError.message)) {
    const retry = await supabase
      .from("payments")
      .insert(payload)
      .select("id")
      .single();
    payment = retry.data as any;
    insertError = retry.error as any;
  }

  if (insertError) return { success: false, error: insertError.message };

  const newTotalPaid = currentTotalPaid + amount;
  let status = "pending";
  if (totalBilled > 0 && newTotalPaid >= totalBilled) status = "paid";
  else if (newTotalPaid > 0) status = "partial";
  await supabase.from("bills").update({ status }).eq("id", billId);

  return { success: true, data: { id: payment?.id ?? null } };
};

/* -------------------------
   CUSTOM BILL ITEMS
-------------------------- */
export const getBillItems = async (billId: number) => {
  const { data, error } = await supabase
    .from("bill_items")
    .select("*")
    .eq("bill_id", billId)
    .order("created_at", { ascending: true });

  if (error) return { success: false, error: error.message, data: [] };
  return { success: true, data: data ?? [] };
};

export const addCustomBillItem = async (
  billId: number,
  name: string,
  rate: number,
  quantity: number,
) => {
  if (!name.trim()) return { success: false, error: "Item name is required" };

  const { data, error } = await supabase
    .from("bill_items")
    .insert({ bill_id: billId, name, rate, quantity })
    .select("id")
    .single();

  if (error) return { success: false, error: error.message };

  // Recompute the bill's total
  await recomputeBillTotal(billId);

  return { success: true, data: { id: data.id } };
};

export const removeCustomBillItem = async (itemId: number, billId: number) => {
  const { error } = await supabase.from("bill_items").delete().eq("id", itemId);
  if (error) return { success: false, error: error.message };

  await recomputeBillTotal(billId);
  return { success: true };
};

const recomputeBillTotal = async (billId: number) => {
  const { data: items } = await supabase
    .from("bill_items")
    .select("rate, quantity")
    .eq("bill_id", billId);

  const total = (items ?? []).reduce(
    (s: number, i: any) => s + Number(i.rate) * Number(i.quantity),
    0,
  );

  await supabase.from("bills").update({ total_billed: total }).eq("id", billId);
};

/* -------------------------
   PAYMENT METHODS & RECEIPTS
-------------------------- */
export const getPaymentMethods = async () => {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return { success: false, error: "Not logged in", data: [] };

  const { data, error } = await supabase
    .from("payment_methods")
    .select("*")
    .eq("owner_id", session.user.id)
    .order("created_at", { ascending: true });

  if (error) return { success: false, error: error.message, data: [] };
  return { success: true, data: data ?? [] };
};

export const getPaymentHistory = async (billId: number) => {
  const { data, error } = await supabase
    .from("payments")
    .select("*")
    .eq("bill_id", billId)
    .order("created_at", { ascending: false });

  if (error) return { success: false, error: error.message, data: [] };
  return { success: true, data: data ?? [] };
};

export const ensurePaymentMethods = async () => {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return { success: false, error: "Not logged in", data: [] };
  const defaults = ["Cash", "Bank Transfer", "eSewa", "Khalti"];
  // insert defaults if none exist
  const { data: existing } = await supabase
    .from("payment_methods")
    .select("name")
    .eq("owner_id", session.user.id);
  const names = new Set((existing ?? []).map((m: any) => m.name));
  const toInsert = defaults.filter((n) => !names.has(n)).map((name) => ({ owner_id: session.user.id, name }));
  if (toInsert.length) await supabase.from("payment_methods").insert(toInsert);
  return getPaymentMethods();
};

export const generateReceipt = async (paymentId: number) => {
  const { data, error } = await supabase
    .from("payments")
    .select(`*, bills (floor_id, month, total_billed, floors (name))`)
    .eq("id", paymentId)
    .single();

  if (error) return { success: false, error: error.message, data: null };

  return { success: true, data };
};
