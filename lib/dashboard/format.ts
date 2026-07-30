export function titleFromKey(value: string): string {
  return value
    .replaceAll("_", " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

export function formatDateTime(
  value: string,
  timeZone: string,
  options: Intl.DateTimeFormatOptions = {},
): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    ...options,
  }).format(new Date(value));
}

export function formatRelativeAge(value: string, now = new Date()): string {
  const milliseconds = now.getTime() - new Date(value).getTime();
  const hours = Math.max(0, Math.floor(milliseconds / 3_600_000));

  if (hours < 1) {
    const minutes = Math.max(1, Math.floor(milliseconds / 60_000));
    return `${minutes}m ago`;
  }

  if (hours < 24) {
    return `${hours}h ago`;
  }

  return `${Math.floor(hours / 24)}d ago`;
}
