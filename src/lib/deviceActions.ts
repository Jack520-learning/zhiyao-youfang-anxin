export function dialPhoneNumber(phone: string): boolean {
  const normalized = String(phone || "")
    .trim()
    .replace(/[^\d+*#\-]/g, "");
  if (normalized.length < 3) return false;
  const anchor = document.createElement("a");
  anchor.href = `tel:${normalized}`;
  anchor.rel = "noopener";
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  try {
    anchor.click();
  } catch {
    anchor.remove();
    return false;
  }
  anchor.remove();
  return true;
}
