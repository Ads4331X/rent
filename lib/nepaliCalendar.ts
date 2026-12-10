import NepaliDate from "nepali-date-converter";

/**
 * Nepali (Bikram Sambat) calendar utility.
 * Thin wrapper around the `nepali-date-converter` package.
 *
 * Handles converting Gregorian dates to the Nepali calendar (Bikram Sambat),
 * which is ~56.7 years ahead of the Gregorian calendar.
 */

export const NEPALI_MONTHS = [
  "Baisakh",
  "Jestha",
  "Ashad",
  "Shrawan",
  "Bhadra",
  "Ashwin",
  "Kartik",
  "Mangsir",
  "Poush",
  "Magh",
  "Falgun",
  "Chaitra",
];

export const NEPALI_MONTHS_DEVANAGARI = [
  "बैशाख",
  "जेठ",
  "असार",
  "साउन",
  "भदौ",
  "असोज",
  "कात्तिक",
  "मंसिर",
  "पुष",
  "माघ",
  "फागुन",
  "चैत",
];

export const NEPALI_WEEKDAYS = [
  "Aaitabar",
  "Sombar",
  "Mangalbar",
  "Budhabar",
  "Bihibar",
  "Shukrabar",
  "Shanibar",
];

export type NepaliDateObj = {
  year: number;
  month: number; // 0-indexed
  day: number;
  weekday: number; // 0=Sunday ... 6=Saturday
};

function toDate(d: Date | string | null | undefined): Date | null {
  if (!d) return null;
  const date = typeof d === "string" ? new Date(d) : d;
  return isNaN(date.getTime()) ? null : date;
}

/** Convert a JS Date to a Nepali date object (Bikram Sambat). */
export function toNepaliDate(date: Date | string): NepaliDateObj {
  const d = toDate(date) ?? new Date();
  const nd = new NepaliDate(d);
  return {
    year: nd.getYear(),
    month: nd.getMonth(),
    day: nd.getDate(),
    weekday: nd.getDay(),
  };
}

/** Format a JS Date as a Nepali date string, e.g. "16 Poush 2080". */
export function formatNepaliDate(
  date: Date | string | null | undefined,
  opts: { devanagari?: boolean; includeWeekday?: boolean } = {},
): string {
  const d = toDate(date);
  if (!d) return "";
  const nd = new NepaliDate(d);
  const lang = opts.devanagari ? "np" : "en";
  const weekday = opts.includeWeekday ? "dd " : "";
  return nd.format(`${weekday}DD MMMM YYYY`, lang);
}

/** Short form: "Poush 2080". */
export function formatNepaliMonthYear(
  date: Date | string,
  opts: { devanagari?: boolean } = {},
): string {
  const d = toDate(date);
  if (!d) return "";
  const nd = new NepaliDate(d);
  const lang = opts.devanagari ? "np" : "en";
  return nd.format("MMMM YYYY", lang);
}

/** Current month key in BS format "YYYY-M" (based on today's Nepali date). */
export function currentNepaliMonthKey(): string {
  const nd = toNepaliDate(new Date());
  return `${nd.year}-${nd.month}`;
}

/** Convert a Gregorian date string to a Nepali month key "YYYY-M". */
export function nepaliMonthKeyOf(dateStr?: string | null): string {
  const d = toDate(dateStr);
  if (!d) return "";
  const nd = toNepaliDate(d);
  return `${nd.year}-${nd.month}`;
}

/** Numeric ordinal for a Nepali month (year * 12 + month), for comparisons. */
export function nepaliMonthOrdinal(dateStr?: string | null): number {
  const d = toDate(dateStr);
  if (!d) return Number.NaN;
  const nd = toNepaliDate(d);
  return nd.year * 12 + nd.month;
}

/** Ordinal for the current Nepali month. */
export function currentNepaliMonthOrdinal(): number {
  const nd = toNepaliDate(new Date());
  return nd.year * 12 + nd.month;
}

/** Convert a Nepali date back to a JS Date (for storage in DB). */
export function nepaliToJsDate(
  year: number,
  monthIndex: number,
  day: number,
): Date {
  const nd = new NepaliDate(year, monthIndex, day);
  return nd.toJsDate();
}

/** Today's date as a Nepali date object. */
export function todayNepali(): NepaliDateObj {
  return toNepaliDate(new Date());
}

/** Number of days in a given Nepali (BS) month (monthIndex 0-11). */
export function getDaysInNepaliMonth(
  year: number,
  monthIndex: number,
): number {
  let days = 0;
  for (let d = 1; d <= 32; d++) {
    const nd = new NepaliDate(year, monthIndex, d);
    if (nd.getMonth() !== monthIndex || nd.getYear() !== year) break;
    days = d;
  }
  return days;
}

/** Format today's Nepali date, e.g. "16 Poush 2080". */
export function todayNepaliLabel(opts: { devanagari?: boolean } = {}): string {
  return formatNepaliDate(new Date(), opts);
}

