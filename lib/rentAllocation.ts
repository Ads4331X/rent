import {
  nepaliMonthOrdinal,
  nepaliToJsDate,
  toNepaliDate,
} from "./nepaliCalendar";

export type BillLike = {
  billId: number | null;
  month: string | null;
  totalBilled: number;
  totalPaid: number;
};

export type AllocationLine = {
  /** ISO month date (1st of the Nepali month). */
  month: string;
  billId: number | null;
  applied: number;
  totalBilled: number;
  totalPaidBefore: number;
  remainingBefore: number;
  isFuture: boolean;
  statusAfter: "paid" | "partial";
};

export type AllocationPlan = {
  allocations: AllocationLine[];
  unallocated: number;
  monthsCovered: number;
};

const pad = (n: number) => String(n).padStart(2, "0");

const toMonthISO = (y: number, m: number): string => {
  const js = nepaliToJsDate(y, m, 1);
  return `${js.getFullYear()}-${pad(js.getMonth() + 1)}-${pad(js.getDate())}`;
};

/**
 * Plans how a received amount is applied across rent months.
 *
 * Order of allocation:
 *   1. Oldest unpaid/partial bill first.
 *   2. Then upcoming months (created on demand by the caller), one full
 *      monthly amount at a time, until the amount runs out.
 *
 * The total `applied` across all lines always equals the received amount,
 * unless `unallocated` is non-zero (no monthly amount configured / safety cap).
 */
export function planAllocation(
  bills: BillLike[],
  amount: number,
  opts: { monthlyTotal: number; maxFutureMonths?: number },
): AllocationPlan {
  const received = Math.max(0, Math.round(Number(amount) || 0));
  let left = received;
  const allocations: AllocationLine[] = [];

  const unpaid = (bills ?? [])
    .filter((b) => b.month && Number(b.totalBilled) - Number(b.totalPaid) > 0)
    .slice()
    .sort(
      (a, b) =>
        (nepaliMonthOrdinal(a.month) || 0) -
        (nepaliMonthOrdinal(b.month) || 0),
    );

  for (const bill of unpaid) {
    if (left <= 0) break;
    const billed = Math.max(0, Math.round(Number(bill.totalBilled) || 0));
    const paid = Math.max(0, Math.round(Number(bill.totalPaid) || 0));
    const remaining = Math.max(billed - paid, 0);
    if (remaining <= 0) continue;

    const applied = Math.min(left, remaining);
    left -= applied;
    allocations.push({
      month: String(bill.month),
      billId: bill.billId,
      applied,
      totalBilled: billed,
      totalPaidBefore: paid,
      remainingBefore: remaining,
      isFuture: false,
      statusAfter: applied >= remaining ? "paid" : "partial",
    });
  }

  const monthlyTotal = Math.max(0, Math.round(Number(opts.monthlyTotal) || 0));
  const maxFuture = opts.maxFutureMonths ?? 60;

  if (left > 0 && monthlyTotal > 0) {
    // Start the next months after the latest existing bill (or the current
    // month if the latest bill is older / missing).
    const now = toNepaliDate(new Date());
    let startYear = now.year;
    let startMonth = now.month;

    const latestOrdinal = (bills ?? []).reduce((max, b) => {
      const o = nepaliMonthOrdinal(b.month);
      return Number.isFinite(o) && o > max ? o : max;
    }, -Infinity);
    const nowOrdinal = now.year * 12 + now.month;

    if (Number.isFinite(latestOrdinal) && latestOrdinal >= nowOrdinal) {
      const y = Math.floor(latestOrdinal / 12);
      const m = latestOrdinal % 12;
      startYear = y;
      startMonth = m + 1;
      if (startMonth > 11) {
        startMonth = 0;
        startYear += 1;
      }
    }

    for (let i = 0; i < maxFuture && left > 0; i++) {
      const monthISO = toMonthISO(startYear, startMonth);
      const isFuture = nepaliMonthOrdinal(monthISO) > nowOrdinal;
      const applied = Math.min(left, monthlyTotal);
      left -= applied;
      allocations.push({
        month: monthISO,
        billId: null,
        applied,
        totalBilled: monthlyTotal,
        totalPaidBefore: 0,
        remainingBefore: monthlyTotal,
        isFuture,
        statusAfter: applied >= monthlyTotal ? "paid" : "partial",
      });
      startMonth += 1;
      if (startMonth > 11) {
        startMonth = 0;
        startYear += 1;
      }
    }
  }

  return {
    allocations,
    unallocated: left,
    monthsCovered: allocations.filter((a) => a.statusAfter === "paid").length,
  };
}
