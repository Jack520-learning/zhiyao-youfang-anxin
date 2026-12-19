let activeCloudMutations = 0;
const mutationWaiters: Array<() => void> = [];

export function beginCloudMutation(): void {
  activeCloudMutations += 1;
}

export function endCloudMutation(): void {
  activeCloudMutations = Math.max(
    0,
    activeCloudMutations - 1
  );
  if (activeCloudMutations > 0) return;
  while (mutationWaiters.length) {
    mutationWaiters.shift()?.();
  }
}

/**
 * Some family endpoints update the same cloud snapshot and revision as
 * /api/sync. Elder uploads wait for those requests to finish before taking a
 * fresh revision, preventing avoidable 409 conflicts.
 */
export function waitForCloudMutations(): Promise<void> {
  if (activeCloudMutations === 0) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    mutationWaiters.push(resolve);
  });
}
