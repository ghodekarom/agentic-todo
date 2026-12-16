/**
 * Formats a Date in the configured IANA timezone for human-readable display.
 */
export function formatInTimezone(date: Date, timezone: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: timezone,
    dateStyle: 'medium',
    timeStyle: 'short',
    hour12: true,
  }).format(date);
}

/**
 * Returns ISO-like date/time context in the specified IANA timezone for prompts.
 */
export function getTimezoneContext(
  now: Date,
  timezone: string,
): {
  isoUtc: string;
  localFormatted: string;
  weekday: string;
  timezone: string;
} {
  const localFormatted = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(now);

  const weekday = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    weekday: 'long',
  }).format(now);

  return {
    isoUtc: now.toISOString(),
    localFormatted,
    weekday,
    timezone,
  };
}
