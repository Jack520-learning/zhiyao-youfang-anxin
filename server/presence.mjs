export const ACCOUNT_ONLINE_GRACE_MS = 35_000;

export function isAccountOnline({
  activeConnections = 0,
  lastSeenAt = 0,
  now = Date.now(),
  graceMs = ACCOUNT_ONLINE_GRACE_MS
}) {
  return (
    activeConnections > 0 ||
    (lastSeenAt > 0 && now - lastSeenAt <= graceMs)
  );
}
