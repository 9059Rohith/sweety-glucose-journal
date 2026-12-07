export async function api(path, method = "GET", data, signal) {
  const response = await fetch("/api" + path, {
    method,
    signal,
    headers: data === undefined ? {} : { "Content-Type": "application/json" },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
  if (response.status === 204) return null;
  const result = await response.json();
  if (!response.ok) {
    if (response.status === 401 && !path.startsWith("/auth"))
      window.dispatchEvent(new Event("session-ended"));
    throw new Error(result.error || "Request failed. Try again.");
  }
  return result;
}
export function formatDay(
  day,
  options = { day: "numeric", month: "short", year: "numeric" },
) {
  return new Intl.DateTimeFormat("en-GB", {
    ...options,
    timeZone: "UTC",
  }).format(new Date(day + "T12:00:00Z"));
}
