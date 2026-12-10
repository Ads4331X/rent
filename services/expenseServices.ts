import { supabase } from "@/lib/supabase";

/* -------------------------
   EXPENSE TRACKING
-------------------------- */
export type Expense = {
  id: number;
  amount: number;
  category: string;
  description: string | null;
  expenseDate: string;
  createdAt: string;
};

export type ExpensesSummary = {
  total: number;
  thisMonth: number;
  count: number;
  byCategory: Record<string, number>;
};

const mapExpense = (e: any): Expense => ({
  id: e.id,
  amount: Number(e.amount ?? 0),
  category: e.category ?? "Other",
  description: e.description ?? null,
  expenseDate: e.expense_date,
  createdAt: e.created_at,
});

export const getExpenses = async (opts?: {
  limit?: number;
  month?: string;
}) => {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return { success: false, error: "Not logged in", data: [] };

  let query = supabase
    .from("expenses")
    .select("*")
    .eq("owner_id", session.user.id)
    .order("expense_date", { ascending: false })
    .order("created_at", { ascending: false });

  if (opts?.month) {
    query = query
      .gte("expense_date", `${opts.month}-01`)
      .lte("expense_date", `${opts.month}-31`);
  }
  if (opts?.limit) query = query.limit(opts.limit);

  const { data, error } = await query;
  if (error) return { success: false, error: error.message, data: [] };
  return { success: true, data: (data ?? []).map(mapExpense) };
};

export const addExpense = async (fields: {
  amount: number;
  category: string;
  description?: string;
  expenseDate?: string;
}) => {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return { success: false, error: "Not logged in" };
  if (!fields.amount || fields.amount <= 0)
    return { success: false, error: "Enter a valid amount" };

  const { data, error } = await supabase
    .from("expenses")
    .insert({
      owner_id: session.user.id,
      amount: fields.amount,
      category: fields.category || "Other",
      description: fields.description?.trim() || null,
      expense_date:
        fields.expenseDate || new Date().toISOString().slice(0, 10),
    })
    .select("id")
    .single();

  if (error) return { success: false, error: error.message };
  return { success: true, data: { id: data.id } };
};

export const deleteExpense = async (id: number) => {
  const { error } = await supabase.from("expenses").delete().eq("id", id);
  if (error) return { success: false, error: error.message };
  return { success: true };
};

export const getExpensesSummary = async (): Promise<{
  success: boolean;
  error?: string;
  data: ExpensesSummary | null;
}> => {
  const res = await getExpenses();
  if (!res.success) return { success: false, error: res.error, data: null };

  const now = new Date();
  const monthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
    2,
    "0",
  )}`;

  const expenses = res.data;
  const total = expenses.reduce((s, e) => s + e.amount, 0);
  const thisMonth = expenses
    .filter((e) => (e.expenseDate ?? "").startsWith(monthKey))
    .reduce((s, e) => s + e.amount, 0);

  const byCategory: Record<string, number> = {};
  for (const e of expenses) {
    byCategory[e.category] = (byCategory[e.category] ?? 0) + e.amount;
  }

  return {
    success: true,
    data: { total, thisMonth, count: expenses.length, byCategory },
  };
};
