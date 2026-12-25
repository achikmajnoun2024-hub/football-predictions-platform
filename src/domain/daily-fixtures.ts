const APP_TIME_ZONE = "Africa/Algiers";

/** Returns YYYY-MM-DD for an instant in the product's official timezone. */
export function algeriaDateKey(instant: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: APP_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(instant);
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

/** Keeps every fixture whose kickoff falls on today's Algeria calendar date. */
export function isAlgeriaToday(kickoffAt: string, now: Date = new Date()): boolean {
  const kickoff = new Date(kickoffAt);
  if (!Number.isFinite(kickoff.getTime())) return false;
  return algeriaDateKey(kickoff) === algeriaDateKey(now);
}
