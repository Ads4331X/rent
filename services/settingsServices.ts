import { supabase } from "@/lib/supabase";

/* -------------------------
   FIXED RATES & PRICING
-------------------------- */
export type RateUnit = "month" | "unit";

export type FixedRate = {
  id: number;
  name: string;
  category: string;
  amount: number;
  unit: RateUnit;
  effectiveDate: string;
  description: string | null;
  active: boolean;
};

export type FixedRateInput = {
  name: string;
  category: string;
  amount: number;
  unit: RateUnit;
  effectiveDate?: string;
  description?: string | null;
  active?: boolean;
};

const mapRate = (r: any): FixedRate => ({
  id: r.id,
  name: r.name,
  category: r.category ?? "Other",
  amount: Number(r.amount ?? 0),
  unit: (r.unit ?? "month") as RateUnit,
  effectiveDate: r.effective_date,
  description: r.description ?? null,
  active: Boolean(r.active),
});

const todayISO = () => new Date().toISOString().slice(0, 10);

export const getFixedRates = async () => {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return { success: false, error: "Not logged in", data: [] };

  const { data, error } = await supabase
    .from("fixed_rates")
    .select("*")
    .eq("owner_id", session.user.id)
    .order("category", { ascending: true })
    .order("name", { ascending: true });

  if (error) return { success: false, error: error.message, data: [] };
  return { success: true, data: (data ?? []).map(mapRate) };
};

export const createFixedRate = async (input: FixedRateInput) => {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return { success: false, error: "Not logged in" };
  if (!input.name.trim()) return { success: false, error: "Name is required" };

  const { data, error } = await supabase
    .from("fixed_rates")
    .insert({
      owner_id: session.user.id,
      name: input.name.trim(),
      category: input.category || "Other",
      amount: input.amount || 0,
      unit: input.unit,
      effective_date: input.effectiveDate || todayISO(),
      description: input.description?.trim() || null,
      active: input.active ?? true,
    })
    .select("id")
    .single();

  if (error) {
    if (error.code === "23505")
      return { success: false, error: "A rate with this name already exists" };
    return { success: false, error: error.message };
  }
  return { success: true, data: { id: data.id } };
};

export const updateFixedRate = async (id: number, input: FixedRateInput) => {
  if (!input.name.trim()) return { success: false, error: "Name is required" };

  const { error } = await supabase
    .from("fixed_rates")
    .update({
      name: input.name.trim(),
      category: input.category || "Other",
      amount: input.amount || 0,
      unit: input.unit,
      effective_date: input.effectiveDate || todayISO(),
      description: input.description?.trim() || null,
      active: input.active ?? true,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);

  if (error) {
    if (error.code === "23505")
      return { success: false, error: "A rate with this name already exists" };
    return { success: false, error: error.message };
  }
  return { success: true };
};

export const deleteFixedRate = async (id: number) => {
  const { error } = await supabase.from("fixed_rates").delete().eq("id", id);
  if (error) return { success: false, error: error.message };
  return { success: true };
};

export const setFixedRateActive = async (id: number, active: boolean) => {
  const { error } = await supabase
    .from("fixed_rates")
    .update({ active, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) return { success: false, error: error.message };
  return { success: true };
};

/**
 * Active default rates keyed by category, e.g. { Electricity: 12, Rent: 15000 }.
 * Used as a fallback when a floor has no explicit default configured.
 */
export const getDefaultRates = async (): Promise<Record<string, number>> => {
  const res = await getFixedRates();
  if (!res.success) return {};
  const map: Record<string, number> = {};
  for (const rate of res.data) {
    if (rate.active) map[rate.category] = rate.amount;
  }
  return map;
};

/* -------------------------
   PER-USER SETTINGS (JSON)
-------------------------- */
export type AppSettings = {
  language?: "en" | "np";
  currency?: string;
  numberFormat?: "comma" | "lakh";
  notifications?: {
    enabled: boolean;
    rentReminder: boolean;
    electricityReminder: boolean;
    paymentReminder: boolean;
    dueDateReminder: boolean;
    recurringReminder: boolean;
    calendarReminder: boolean;
  };
};

export const getAppSettings = async () => {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return { success: false, error: "Not logged in", data: {} };

  const { data, error } = await supabase
    .from("app_settings")
    .select("settings")
    .eq("owner_id", session.user.id)
    .maybeSingle();

  if (error) return { success: false, error: error.message, data: {} };
  return { success: true, data: (data?.settings ?? {}) as AppSettings };
};

export const saveAppSettings = async (settings: AppSettings) => {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return { success: false, error: "Not logged in" };

  const { error } = await supabase.from("app_settings").upsert({
    owner_id: session.user.id,
    settings,
    updated_at: new Date().toISOString(),
  });

  if (error) return { success: false, error: error.message };
  return { success: true };
};

/* -------------------------
   NOTIFICATIONS
-------------------------- */
export type NotificationRecord = {
  id: number;
  title: string;
  body: string | null;
  type: string;
  read: boolean;
  createdAt: string;
};

export const getNotifications = async () => {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return { success: false, error: "Not logged in", data: [] };

  const { data, error } = await supabase
    .from("notifications")
    .select("*")
    .eq("owner_id", session.user.id)
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) return { success: false, error: error.message, data: [] };
  const mapped: NotificationRecord[] = (data ?? []).map((n: any) => ({
    id: n.id,
    title: n.title,
    body: n.body ?? null,
    type: n.type ?? "info",
    read: Boolean(n.read),
    createdAt: n.created_at,
  }));
  return { success: true, data: mapped };
};

export const markNotificationRead = async (id: number, read: boolean) => {
  const { error } = await supabase
    .from("notifications")
    .update({ read })
    .eq("id", id);
  if (error) return { success: false, error: error.message };
  return { success: true };
};

export const markAllNotificationsRead = async () => {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return { success: false, error: "Not logged in" };

  const { error } = await supabase
    .from("notifications")
    .update({ read: true })
    .eq("owner_id", session.user.id)
    .eq("read", false);
  if (error) return { success: false, error: error.message };
  return { success: true };
};

export const clearNotifications = async () => {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return { success: false, error: "Not logged in" };

  const { error } = await supabase
    .from("notifications")
    .delete()
    .eq("owner_id", session.user.id);
  if (error) return { success: false, error: error.message };
  return { success: true };
};
