export type AdminAccountPresence =
  | "disabled"
  | "online"
  | "offline"
  | "signed-out";

export function getAdminAccountPresence(account: {
  disabled?: boolean;
  online?: boolean;
  hasSession: boolean;
}): AdminAccountPresence {
  if (account.disabled) return "disabled";
  if (!account.hasSession) return "signed-out";
  return account.online ? "online" : "offline";
}
