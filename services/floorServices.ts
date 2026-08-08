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
 * This is the "auto rent adder" — call it when the app loads so each tenant's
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

    return {
      id: floor.id,
      name: floor.name,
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
      `name, bills (id, month, status, bill_items (name, quantity, rate), payments (amount_paid))`,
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
    bill?.bill_items.reduce(
      (s: number, i: any) => s + Number(i.quantity) * Number(i.rate),
      0,
    ) ?? 0;
  const totalPaid =
    bill?.payments.reduce(
      (s: number, p: any) => s + Number(p.amount_paid),
      0,
    ) ?? 0;

  // Build a full history of bills (most recent first) for the history screen.
  const history = bills.map((b: any) => {
    const billed =
      b.bill_items.reduce(
        (s: number, i: any) => s + Number(i.quantity) * Number(i.rate),
        0,
      ) ?? 0;
    const paid =
      b.payments.reduce((s: number, p: any) => s + Number(p.amount_paid), 0) ??
      0;
    return {
      id: b.id,
      month: b.month,
      status: b.status,
      totalBilled: billed,
      totalPaid: paid,
      remaining: billed - paid,
    };
  });

  return {
    success: true,
    data: {
      id: bill?.id ?? null,
      name: data.name,
      status: bill?.status ?? "no bill",
      month: bill?.month ?? null,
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
  // 1. Update floor name
  const { error: nameError } = await supabase
    .from("floors")
    .update({ name: form.floorName })
    .eq("id", floorId);

  if (nameError) return { success: false, error: nameError.message };

  // 2. Upsert floor_defaults (the standard values)
  const { error: defaultsError } = await supabase
    .from("floor_defaults")
    .upsert({
      floor_id: floorId,
      rent: Number(form.rent),
      water: Number(form.water),
      garbage: Number(form.garbage),
      electricity_rate: Number(form.electricityRate),
      updated_at: new Date().toISOString(),
    });

  if (defaultsError) return { success: false, error: defaultsError.message };

  // 3. If a current bill exists, ensure the standard bill_items rows exist
  //    (and update them) using upsert.
  if (billId) {
    const items = [
      {
        bill_id: billId,
        name: "Rent",
        quantity: 1,
        rate: Number(form.rent),
      },
      {
        bill_id: billId,
        name: "Water",
        quantity: 1,
        rate: Number(form.water),
      },
      {
        bill_id: billId,
        name: "Garbage",
        quantity: 1,
        rate: Number(form.garbage),
      },
      {
        bill_id: billId,
        name: "Electricity Units",
        quantity: Number(form.electricityUnit),
        rate: Number(form.electricityRate),
      },
    ];

    // No unique constraint on (bill_id, name) => use delete+insert to ensure
    // the standard items always exist for the bill.
    const { error: deleteError } = await supabase
      .from("bill_items")
      .delete()
      .eq("bill_id", billId);

    if (deleteError) return { success: false, error: deleteError.message };

    const { error: insertError } = await supabase
      .from("bill_items")
      .insert(items);

    if (insertError) return { success: false, error: insertError.message };
  }

  return { success: true };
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

  return {
    success: true,
    data: { totalFloors, totalEarned, totalPending },
  };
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
) => {
  if (!billId) return { success: false, error: "No bill found" };
  if (!amount || amount <= 0)
    return { success: false, error: "Enter a valid amount" };

  const { error: insertError } = await supabase
    .from("payments")
    .insert({ bill_id: billId, amount_paid: amount });

  if (insertError) return { success: false, error: insertError.message };

  // If this payment covers the remaining balance, mark bill as paid
  const newTotalPaid = currentTotalPaid + amount;
  if (newTotalPaid >= totalBilled) {
    const { error: updateError } = await supabase
      .from("bills")
      .update({ status: "paid" })
      .eq("id", billId);

    if (updateError) return { success: false, error: updateError.message };
  }

  return { success: true };
};
