// ============================================================================
// PAGER'S COFFEE HOUSE — OPERATIONAL BUSINESS DAY ENGINE (Asia/Manila)
// Operating Hours: 9:00 AM to 3:00 AM (Mon–Sat)
// Cutoff Rule: Any timestamp between 00:00 and 04:59 PHT belongs to the
// previous calendar day's businessDate so X/Z readings and late-night shifts
// (9:00 AM – 3:00 AM) reconcile cleanly under a single business day.
// ============================================================================

export const DEFAULT_CUTOFF_HOUR_PHT = 5; // 05:00 AM Asia/Manila
export const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000; // UTC+8 (no DST in PH)

export interface ManilaTimeParts {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
  hour: number; // 0-23
  minute: number; // 0-59
  second: number; // 0-59
  dayOfWeek: number; // 0 (Sun) - 6 (Sat)
  isoDateString: string; // YYYY-MM-DD
}

/**
 * Extracts exact Asia/Manila (UTC+8) calendar and clock components from any Date.
 */
export function getManilaTimeParts(date: Date = new Date()): ManilaTimeParts {
  const manilaMs = date.getTime() + MANILA_OFFSET_MS;
  const shifted = new Date(manilaMs);

  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth() + 1;
  const day = shifted.getUTCDate();
  const hour = shifted.getUTCHours();
  const minute = shifted.getUTCMinutes();
  const second = shifted.getUTCSeconds();
  const dayOfWeek = shifted.getUTCDay();

  const yyyy = String(year).padStart(4, "0");
  const mm = String(month).padStart(2, "0");
  const dd = String(day).padStart(2, "0");

  return {
    year,
    month,
    day,
    hour,
    minute,
    second,
    dayOfWeek,
    isoDateString: `${yyyy}-${mm}-${dd}`,
  };
}

/**
 * Computes the operational `businessDate` (YYYY-MM-DD) in Asia/Manila.
 * If the PHT hour is before `cutoffHour` (default 5 AM), rolls back 1 calendar day.
 */
export function getBusinessDateString(
  date: Date = new Date(),
  cutoffHour: number = DEFAULT_CUTOFF_HOUR_PHT
): string {
  const manilaMs = date.getTime() + MANILA_OFFSET_MS;
  const shifted = new Date(manilaMs);
  const hour = shifted.getUTCHours();

  if (hour < cutoffHour) {
    shifted.setUTCDate(shifted.getUTCDate() - 1);
  }

  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const day = String(shifted.getUTCDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

/**
 * Returns a Date object representing midnight UTC of the operational `businessDate`,
 * suitable for Prisma `@db.Date` columns.
 */
export function getBusinessDateObject(
  date: Date = new Date(),
  cutoffHour: number = DEFAULT_CUTOFF_HOUR_PHT
): Date {
  const dateStr = getBusinessDateString(date, cutoffHour);
  return new Date(`${dateStr}T00:00:00.000Z`);
}

/**
 * Returns the exact UTC start and end timestamps corresponding to a given
 * `businessDate` (YYYY-MM-DD) with the configured PHT cutoff hour.
 * For cutoffHour = 5:
 *   Start: YYYY-MM-DD 05:00:00.000 PHT
 *   End:   (YYYY-MM-DD + 1 day) 04:59:59.999 PHT
 */
export function getBusinessDayUtcWindow(
  businessDateStr: string,
  cutoffHour: number = DEFAULT_CUTOFF_HOUR_PHT
): { startUtc: Date; endUtc: Date } {
  const [year, month, day] = businessDateStr.split("-").map(Number);
  const startManilaAsUtc = Date.UTC(year, month - 1, day, cutoffHour, 0, 0, 0);
  const startUtcMs = startManilaAsUtc - MANILA_OFFSET_MS;
  const endUtcMs = startUtcMs + 24 * 60 * 60 * 1000 - 1;

  return {
    startUtc: new Date(startUtcMs),
    endUtc: new Date(endUtcMs),
  };
}

/**
 * Determines whether Dark Mode ("Midnight Literary Lounge") should be
 * auto-suggested on POS/KDS (after 6:00 PM PHT until 5:00 AM PHT).
 */
export function shouldSuggestDarkModePht(date: Date = new Date()): boolean {
  const { hour } = getManilaTimeParts(date);
  return hour >= 18 || hour < 5;
}

/**
 * Checks if Pager's Coffee House is currently open according to its
 * 9:00 AM to 3:00 AM (Mon–Sat) schedule in Quezon City.
 * Note: Early morning 00:00–02:59 Tue–Sun is the late-night tail of Mon–Sat's business day.
 */
export function getStoreOperatingStatus(
  date: Date = new Date(),
  cutoffHour: number = DEFAULT_CUTOFF_HOUR_PHT
): {
  isOpen: boolean;
  isLateNightRush: boolean;
  statusLabel: string;
  businessDate: string;
} {
  const { hour, dayOfWeek } = getManilaTimeParts(date);
  const businessDate = getBusinessDateString(date, cutoffHour);

  // Open Mon–Sat 9:00 AM–11:59 PM OR Tue–Sun 12:00 AM–2:59 AM (Mon–Sat late-night tail).
  // Sunday 3:00 AM–midnight and Monday 12:00 AM–8:59 AM are closed.
  const isOpen =
    (dayOfWeek >= 1 && dayOfWeek <= 6 && hour >= 9) ||
    ((dayOfWeek === 0 || dayOfWeek >= 2) && hour < 3);
  const isLateNightRush = isOpen && (hour >= 22 || hour < 3);

  let statusLabel = "Open Now until 3:00 AM";
  if (!isOpen) {
    const isSundayClosed =
      (dayOfWeek === 0 && hour >= 3) || (dayOfWeek === 1 && hour < 9);
    statusLabel = isSundayClosed
      ? "Closed · Opens Mon 9:00 AM"
      : "Closed · Opens Today 9:00 AM";
  }

  return {
    isOpen,
    isLateNightRush,
    statusLabel,
    businessDate,
  };
}

/**
 * Formats a Date into Philippine Standard Time display string.
 */
export function formatManilaDateTime(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("en-PH", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(d);
}
