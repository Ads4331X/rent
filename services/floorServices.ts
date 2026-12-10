import {
  currentNepaliMonthKey,
  currentNepaliMonthOrdinal,
  formatNepaliMonthYear,
  nepaliMonthKeyOf,
  nepaliMonthOrdinal,
  nepaliToJsDate,
  toNepaliDate,
} from "@/lib/nepaliCalendar";
import { planAllocation } from "@/lib/rentAllocation";
import { supabase } from "@/lib/supabase";
import { getDefaultRates } from "./settingsServices";

type FloorDefaults = {
  rent: number;
  water: number;
  garbage: number;
  electricityRate: number;
};

/* -------------------------
   AUTO-RENT ADDER HELPERS
-------------------------- */
/** Start date (YYYY-MM-DD) of the current Nepali month. */
const currentNepaliMonthStartISO = (): string => {
  const bs = toNepaliDate(new Date());
  const d = nepaliToJsDate(bs.year, bs.month, 1);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const billScore = (bill: any): number => {
  const itemsTotal = (bill?.bill_items ?? []).reduce(
    (s: number, i: any) => s + Number(i.rate) * Number(i.quantity),
    0,
  );
  const total = Number(bill?.total_billed ?? itemsTotal) || itemsTotal;
  return (bill?.bill_items?.length ?? 0) * 100000 + total;
};

/**
 * Keeps a single bill per Nepali month (duplicates are possible when a bill
 * was moved between months). The richest bill — most items / highest total —
 * wins, so an empty/duplicate stub never hides the real bill.
 */
const dedupeBillsByMonth = <T extends { month?: string | null }>(
  bills: T[],
): T[] => {
  const byMonth = new Map<string, T>();
  for (const bill of bills ?? []) {
    const key = nepaliMonthKeyOf(bill.month);
    const prev = byMonth.get(key);
    if (!prev) {
      byMonth.set(key, bill);
      continue;
    }
    if (billScore(bill as any) > billScore(prev as any)) {
      byMonth.set(key, bill);
    }
  }
  return Array.from(byMonth.values()).sort((a, b) =>
    String((b as any).month).localeCompare(String((a as any).month)),
  );
};

export type MonthlyBillValues = {
  rent: number;
  water: number;
  garbage: number;
  electricityRate: number;
};

/**
 * Creates a pending bill for a floor together with its standard bill items.
 * The rates are snapshotted onto the items, so later changes to floor/global
 * defaults never rewrite an existing bill.
 */
const insertMonthlyBill = async (
  floorId: number,
  values: MonthlyBillValues,
  monthISO?: string,
): Promise<{ success: boolean; billId?: number; error?: string }> => {
  const rent = Number(values.rent) || 0;
  const water = Number(values.water) || 0;
  const garbage = Number(values.garbage) || 0;
  const electricityRate = Number(values.electricityRate) || 0;

  // Electricity is a per-unit rate; the number of units is unknown until the
  // month's meter readings are entered. So the first bill starts with 0 units
  // (rate is still snapshotted for later) and only fixed monthly charges are
  // billed up front.
  const { data: bill, error } = await supabase
    .from("bills")
    .insert({
      floor_id: floorId,
      month: monthISO ?? currentNepaliMonthStartISO(),
      status: "pending",
      total_billed: rent + water + garbage,
    })
    .select("id")
    .single();

  if (error) return { success: false, error: error.message };

  const items = [
    { bill_id: bill.id, name: "Rent", quantity: 1, rate: rent },
    { bill_id: bill.id, name: "Water", quantity: 1, rate: water },
    { bill_id: bill.id, name: "Garbage", quantity: 1, rate: garbage },
    {
      bill_id: bill.id,
      name: "Electricity Units",
      quantity: 0,
      rate: electricityRate,
    },
  ];

  const { error: itemsError } = await supabase
    .from("bill_items")
    .insert(items);

  if (itemsError) {
    return { success: false, error: itemsError.message, billId: bill.id };
  }

  return { success: true, billId: bill.id };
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

  const current = currentNepaliMonthKey();

  // Fetch all floors (with their defaults and existing bills) for this owner.
  const { data: floors, error } = await supabase
    .from("floors")
    .select(`id, name, floor_defaults (*), bills (id, month)`)
    .eq("owner_id", session.user.id);

  if (error) return { success: false, error: error.message };

  // Global defaults from Settings → Fixed Rates, used when a floor has no
  // explicit default of its own.
  const globalRates = await getDefaultRates();

  const created = [];
  for (const floor of floors ?? []) {
    // Does this floor already have a bill for the current Nepali month?
    const hasThisMonthBill = (floor.bills ?? []).some(
      (b: any) => nepaliMonthKeyOf(b.month) === current,
    );
    if (hasThisMonthBill) continue;

    const defaults = floor.floor_defaults?.[0] ?? {};

    const rent = Number(defaults.rent ?? 0) || (globalRates.Rent ?? 0);
    const water = Number(defaults.water ?? 0) || (globalRates.Water ?? 0);
    const garbage = Number(defaults.garbage ?? 0) || (globalRates.Garbage ?? 0);
    const electricityRate =
      Number(defaults.electricity_rate ?? 0) || (globalRates.Electricity ?? 0);

    const billRes = await insertMonthlyBill(floor.id, {
      rent,
      water,
      garbage,
      electricityRate,
    });

    if (billRes.success && billRes.billId) {
      created.push({ floorId: floor.id, billId: billRes.billId });
    }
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

  // 3. Create this month's pending bill immediately so the floor shows its
  //    rent/pending amount right away (not only after a later refresh).
  const billRes = await insertMonthlyBill(floor.id, defaults);

  return {
    success: true,
    error: "",
    billId: billRes.success ? billRes.billId : undefined,
  };
};

export const getFloorWithBills = async () => {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return { success: false, error: "Not logged in", data: [] };

  const { data, error } = await supabase
    .from("floors")
    .select(`*, tenant_name, bills (*, bill_items (*), payments (*))`)
    .eq("owner_id", session.user.id)
    .order("created_at", { ascending: true });

  if (error) return { success: false, error: error.message, data: [] };

  const transformed = data.map((floor) => {
    // Dedupe by Nepali month, then aggregate ALL months so the dashboard
    // shows the true pending amount across every unpaid month.
    const bills = dedupeBillsByMonth((floor.bills ?? []) as any[]);

    let totalBilled = 0;
    let totalPaid = 0;
    let allPaid = bills.length > 0;

    for (const b of bills) {
      const billed = (b.bill_items ?? []).reduce(
        (s: number, i: any) => s + Number(i.rate) * Number(i.quantity),
        0,
      );
      const paid = (b.payments ?? []).reduce(
        (s: number, p: any) => s + Number(p.amount_paid),
        0,
      );
      totalBilled += billed;
      totalPaid += paid;
      if (paid < billed) allPaid = false;
    }

    const latest = bills[0] ?? null;
    const status = !bills.length
      ? "no bill"
      : allPaid
        ? "paid"
        : totalPaid > 0
          ? "partial"
          : "pending";
    const tenantName = latest?.tenant_name ?? floor.tenant_name ?? "";

    return {
      id: floor.id,
      name: floor.name,
      tenantName,
      status,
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
    .select(`id, name, bills (id, month, status, total_billed)`)
    .eq("owner_id", session.user.id)
    .order("created_at", { ascending: true });

  if (error) return { success: false, error: error.message, data: [] };

  const current = currentNepaliMonthKey();
  const transformed = (data ?? []).map((floor: any) => {
    const bills = dedupeBillsByMonth((floor.bills ?? []) as any[]);
    const currentBill = bills.find(
      (b: any) => nepaliMonthKeyOf(b.month) === current,
    );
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

  if (!data) {
    // No floor-specific defaults yet — prefill from Settings → Fixed Rates.
    const g = await getDefaultRates();
    return {
      success: true,
      data: {
        rent: g.Rent ?? 0,
        water: g.Water ?? 0,
        garbage: g.Garbage ?? 0,
        electricityRate: g.Electricity ?? 0,
      },
    };
  }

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

  const bills = dedupeBillsByMonth((data.bills ?? []) as any[]);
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

  const currentStart = currentNepaliMonthStartISO();
  let overdue = 0;

  for (const floor of data ?? []) {
    const bills = dedupeBillsByMonth((floor.bills ?? []) as any[]);
    for (const b of bills) {
      // Skip the current month and any future bills.
      if (String(b.month).slice(0, 10).localeCompare(currentStart) >= 0) continue;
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

  const current = currentNepaliMonthKey();

  const rows: RentStatusRow[] = (data ?? []).map((floor) => {
    const bills = dedupeBillsByMonth((floor.bills ?? []) as any[]).sort(
      (a: any, b: any) => String(a.month).localeCompare(String(b.month)),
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
      const monthKey = nepaliMonthKeyOf(b.month);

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
      `id, name, bills (id, month, status, total_billed, prev_reading, curr_reading, payments (amount_paid), bill_items (rate, quantity))`,
    )
    .eq("owner_id", session.user.id);

  if (error) return { success: false, error: error.message, data: [] };

  // One entry per bill (deduped per Nepali month) so a tenant with multiple
  // pending months shows each month separately (e.g. Kartik + Mangsir).
  const current = currentNepaliMonthKey();
  const transformed: any[] = [];
  for (const floor of data ?? []) {
    const bills = dedupeBillsByMonth((floor.bills ?? []) as any[]);
    for (const bill of bills) {
      const totalBilled = (bill.bill_items ?? []).reduce(
        (s: number, i: any) => s + Number(i.rate) * Number(i.quantity),
        0,
      );
      const totalPaid = (bill.payments ?? []).reduce(
        (s: number, p: any) => s + Number(p.amount_paid),
        0,
      );
      const remaining = totalBilled - totalPaid;

      // Show pending/partial bills plus the current month (even if settled);
      // hide older fully-paid months to keep the list focused.
      if (remaining <= 0 && nepaliMonthKeyOf(bill.month) !== current) continue;

      transformed.push({
        floorId: floor.id,
        name: floor.name,
        billId: bill.id,
        month: bill.month,
        status: bill.status ?? "pending",
        prevReading: Number(bill.prev_reading ?? 0),
        currReading: Number(bill.curr_reading ?? 0),
        totalBilled,
        totalPaid,
        remaining,
      });
    }
  }

  transformed.sort(
    (a, b) =>
      a.name.localeCompare(b.name) ||
      String(b.month).localeCompare(String(a.month)),
  );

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
    .order("id", { ascending: true });

  if (error) return { success: false, error: error.message, data: [] };
  return { success: true, data: data ?? [] };
};

export const updateBillMonth = async (billId: number, monthISO: string) => {
  if (!billId) return { success: false, error: "No bill found" };

  // Prevent duplicate bills for the same floor + Nepali month.
  const { data: current } = await supabase
    .from("bills")
    .select("floor_id")
    .eq("id", billId)
    .maybeSingle();

  if (current?.floor_id) {
    const { data: siblings } = await supabase
      .from("bills")
      .select("id, month")
      .eq("floor_id", current.floor_id);

    const targetKey = nepaliMonthKeyOf(monthISO);
    const duplicate = (siblings ?? []).find(
      (b: any) => b.id !== billId && nepaliMonthKeyOf(b.month) === targetKey,
    );
    if (duplicate) {
      return {
        success: false,
        error: "A bill for that month already exists for this floor.",
      };
    }
  }

  const { data, error } = await supabase
    .from("bills")
    .update({ month: monthISO })
    .eq("id", billId)
    .select("id, month")
    .single();

  if (error) return { success: false, error: error.message };
  return { success: true, data };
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

/* -------------------------
   RENT COLLECTION (advance-aware)
-------------------------- */

export type PaymentBill = {
  billId: number;
  month: string | null;
  status: string;
  totalBilled: number;
  totalPaid: number;
  remaining: number;
  rentRate: number;
  water: number;
  garbage: number;
  electricity: number;
  prevReading: number;
  currReading: number;
};

export type FloorPaymentSummary = {
  floorId: number;
  name: string;
  currentMonth: string | null;
  monthlyTotal: number;
  outstanding: number;
  advancePaid: number;
  bills: PaymentBill[];
  defaults: MonthlyBillValues;
};

/**
 * Everything needed to collect rent for one floor: its bills (deduped per
 * Nepali month), the current monthly amount, total outstanding and how much
 * has already been paid in advance for future months.
 */
export const getFloorPaymentSummary = async (floorId: number) => {
  const { data, error } = await supabase
    .from("floors")
    .select(
      `id, name, floor_defaults (*), bills (id, month, status, total_billed, prev_reading, curr_reading, bill_items (rate, quantity), payments (amount_paid))`,
    )
    .eq("id", floorId)
    .single();

  if (error) return { success: false, error: error.message, data: null };

  const floor: any = data;
  const defaultsRow = floor.floor_defaults?.[0] ?? {};
  let defaults: MonthlyBillValues = {
    rent: Number(defaultsRow.rent ?? 0),
    water: Number(defaultsRow.water ?? 0),
    garbage: Number(defaultsRow.garbage ?? 0),
    electricityRate: Number(defaultsRow.electricity_rate ?? 0),
  };

  if (
    !defaults.rent &&
    !defaults.water &&
    !defaults.garbage &&
    !defaults.electricityRate
  ) {
    const global = await getDefaultRates();
    defaults = {
      rent: global.Rent ?? 0,
      water: global.Water ?? 0,
      garbage: global.Garbage ?? 0,
      electricityRate: global.Electricity ?? 0,
    };
  }

  const bills: PaymentBill[] = dedupeBillsByMonth(
    (floor.bills ?? []) as any[],
  )
    .map((b: any) => {
      const items: any[] = b.bill_items ?? [];
      const amountOf = (name: string) => {
        const it = items.find(
          (i) => String(i.name).toLowerCase() === name.toLowerCase(),
        );
        return it ? Number(it.rate) * Number(it.quantity) : 0;
      };
      const itemsTotal = items.reduce(
        (s, i) => s + Number(i.rate) * Number(i.quantity),
        0,
      );
      const totalBilled = Number(b.total_billed ?? itemsTotal) || itemsTotal;
      const totalPaid = (b.payments ?? []).reduce(
        (s: number, p: any) => s + Number(p.amount_paid),
        0,
      );
      return {
        billId: b.id,
        month: b.month,
        status: b.status ?? "pending",
        totalBilled,
        totalPaid,
        remaining: Math.max(totalBilled - totalPaid, 0),
        rentRate: amountOf("Rent"),
        water: amountOf("Water"),
        garbage: amountOf("Garbage"),
        electricity: amountOf("Electricity Units"),
        prevReading: Number(b.prev_reading ?? 0),
        currReading: Number(b.curr_reading ?? 0),
      } as PaymentBill;
    })
    .sort(
      (a, b) =>
        (nepaliMonthOrdinal(a.month) || 0) -
        (nepaliMonthOrdinal(b.month) || 0),
    );

  const currentOrdinal = currentNepaliMonthOrdinal();
  const currentBill = bills.find(
    (b) => nepaliMonthOrdinal(b.month) === currentOrdinal,
  );
  const latest = bills[bills.length - 1];
  const monthlyTotal =
    currentBill?.totalBilled ||
    latest?.totalBilled ||
    defaults.rent + defaults.water + defaults.garbage;

  const outstanding = bills.reduce(
    (s, b) => s + Math.max(b.remaining, 0),
    0,
  );
  const advancePaid = bills
    .filter((b) => nepaliMonthOrdinal(b.month) > currentOrdinal)
    .reduce((s, b) => s + b.totalPaid, 0);

  const summary: FloorPaymentSummary = {
    floorId: floor.id,
    name: floor.name,
    currentMonth: currentBill?.month ?? null,
    monthlyTotal,
    outstanding,
    advancePaid,
    bills,
    defaults,
  };

  return { success: true, error: "", data: summary };
};

const getOrCreateBillForMonth = async (
  floorId: number,
  monthISO: string,
  values: MonthlyBillValues,
) => {
  const target = nepaliMonthKeyOf(monthISO);
  const { data: existing } = await supabase
    .from("bills")
    .select("id, month")
    .eq("floor_id", floorId);

  const match = (existing ?? []).find(
    (b: any) => nepaliMonthKeyOf(b.month) === target,
  );
  if (match) {
    return { success: true, billId: match.id as number, created: false, error: "" };
  }

  const res = await insertMonthlyBill(floorId, values, monthISO);
  return { ...res, created: res.success };
};

/**
 * Records a rent payment and automatically allocates it:
 *   - oldest unpaid months first,
 *   - then upcoming months (bills are created on demand),
 *   - a partially covered future month keeps the rest as advance credit.
 *
 * The sum of all allocations always equals the amount received.
 */
export const collectRent = async (
  floorId: number,
  amount: number,
  method?: string,
) => {
  const received = Math.round(Number(amount) || 0);
  if (!received || received <= 0) {
    return { success: false, error: "Enter a valid amount", data: null };
  }

  const summaryRes = await getFloorPaymentSummary(floorId);
  if (!summaryRes.success || !summaryRes.data) {
    return {
      success: false,
      error: summaryRes.error ?? "Floor not found",
      data: null,
    };
  }
  const summary = summaryRes.data;

  // Future bills are generated from the floor defaults (rent + water +
  // garbage), so allocate against that so the preview and the created bill
  // totals agree.
  const futureMonthly =
    summary.defaults.rent + summary.defaults.water + summary.defaults.garbage;

  const plan = planAllocation(
    summary.bills.map((b) => ({
      billId: b.billId,
      month: b.month,
      totalBilled: b.totalBilled,
      totalPaid: b.totalPaid,
    })),
    received,
    {
      monthlyTotal:
        futureMonthly > 0 ? futureMonthly : summary.monthlyTotal,
    },
  );

  if (plan.unallocated > 0) {
    return {
      success: false,
      error: `NRS ${plan.unallocated.toLocaleString()} could not be allocated because no monthly rent is configured.`,
      data: null,
    };
  }

  const paidOn = new Date().toISOString().slice(0, 10);
  const recorded: any[] = [];

  for (const line of plan.allocations) {
    let billId = line.billId;
    if (!billId) {
      const created = await getOrCreateBillForMonth(
        floorId,
        line.month,
        summary.defaults,
      );
      if (!created.success || !created.billId) {
        return {
          success: false,
          error: created.error ?? "Failed to create future bill",
          data: { allocations: recorded },
        };
      }
      billId = created.billId;
    }

    const note = `Rent · ${formatNepaliMonthYear(line.month)}`;
    let inserted: any = await supabase
      .from("payments")
      .insert({
        bill_id: billId,
        amount_paid: line.applied,
        method: method ?? null,
        paid_on: paidOn,
        note,
      })
      .select("id")
      .single();

    if (inserted.error && /paid_on/.test(inserted.error.message)) {
      inserted = await supabase
        .from("payments")
        .insert({
          bill_id: billId,
          amount_paid: line.applied,
          method: method ?? null,
          note,
        })
        .select("id")
        .single();
    }

    if (inserted.error) {
      return {
        success: false,
        error: inserted.error.message,
        data: { allocations: recorded },
      };
    }

    const newPaid = line.totalPaidBefore + line.applied;
    const status = newPaid >= line.totalBilled ? "paid" : "partial";
    await supabase.from("bills").update({ status }).eq("id", billId);

    recorded.push({
      ...line,
      billId,
      paymentId: inserted.data?.id ?? null,
      statusAfter: status,
    });
  }

  return {
    success: true,
    error: "",
    data: {
      floorId: summary.floorId,
      name: summary.name,
      total: received,
      monthlyTotal: summary.monthlyTotal,
      monthsCovered: plan.monthsCovered,
      allocations: recorded,
    },
  };
};
