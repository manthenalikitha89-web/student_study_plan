export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

const dayFormat = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const longFormat = new Intl.DateTimeFormat("en-GB", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});
const shortFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

const asDate = (date: string) => new Date(`${date}T00:00:00Z`);
export const formatDay = (date: string) => dayFormat.format(asDate(date));
export const formatLongDay = (date: string) => longFormat.format(asDate(date));
export const formatDate = (date: string) => shortFormat.format(asDate(date));
export const formatHours = (hours: number) => `${Number(hours.toFixed(1))}h`;
export const subjectColor = (index: number) => `var(--subject-${index % 6})`;
