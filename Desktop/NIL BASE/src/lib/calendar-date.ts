/**
 * Calendar dates are year-month-day values, not moments in time.
 *
 * A date-only form value is stored as UTC midnight of that calendar day.
 * Reads use those UTC date parts, so the server's local timezone cannot
 * move the day. Existing rows are not rewritten.
 */

const CALENDAR_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function parseCalendarDate(value: string): Date {
  const match = CALENDAR_DATE.exec(value.trim());
  if (!match) {
    throw new Error("Use a calendar date in YYYY-MM-DD form.");
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new Error("That calendar date does not exist.");
  }
  return date;
}

export function calendarDateIso(value: Date): string {
  const year = value.getUTCFullYear();
  const month = String(value.getUTCMonth() + 1).padStart(2, "0");
  const day = String(value.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function formatCalendarDate(value: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(value);
}

export function civilDateParts(
  instant: Date,
  timeZone: string,
): { year: number; month: number; day: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(instant);
  const year = Number(parts.find((part) => part.type === "year")?.value);
  const month = Number(parts.find((part) => part.type === "month")?.value);
  const day = Number(parts.find((part) => part.type === "day")?.value);
  return { year, month, day };
}

/** True when the civil calendar date in `timeZone` is on or after the birthday plus `years`. */
export function isAtLeastAge(
  dateOfBirth: Date,
  asOf: Date,
  years: number,
  timeZone: string,
): boolean {
  const birthday = {
    year: dateOfBirth.getUTCFullYear() + years,
    month: dateOfBirth.getUTCMonth() + 1,
    day: dateOfBirth.getUTCDate(),
  };
  const civil = civilDateParts(asOf, timeZone);
  if (civil.year !== birthday.year) return civil.year > birthday.year;
  if (civil.month !== birthday.month) return civil.month > birthday.month;
  return civil.day >= birthday.day;
}
