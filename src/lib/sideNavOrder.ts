export function splitElderSideNavigation<T extends { to: string }>(
  items: T[]
): { beforeAssistant: T[]; afterAssistant: T[] } {
  return {
    beforeAssistant: items.filter((item) => item.to !== "/profile"),
    afterAssistant: items.filter((item) => item.to === "/profile")
  };
}
