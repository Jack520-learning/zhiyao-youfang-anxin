let activeToken = "";

export function setApiSessionToken(token?: string): void {
  activeToken = token || "";
}

export function currentSessionToken(): string {
  return activeToken;
}

export function sessionAuthHeaders(): Record<string, string> {
  const token = currentSessionToken();
  return token
    ? { Authorization: `Bearer ${token}` }
    : {};
}
