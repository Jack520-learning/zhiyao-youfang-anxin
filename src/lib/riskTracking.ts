import type { Conversation, RiskCheck } from "../types";

const nonMedicalRiskSources = new Set([
  "src-chat",
  "src-dynamic-public-web"
]);

export function isTrackableRiskCheck(riskCheck: RiskCheck): boolean {
  if (riskCheck.trackInRiskSummary === false) return false;
  return !riskCheck.sourceIds.some((sourceId) =>
    nonMedicalRiskSources.has(sourceId)
  );
}

export function trackableRiskChecks(riskChecks: RiskCheck[]): RiskCheck[] {
  return riskChecks.filter(isTrackableRiskCheck);
}

function riskSummarySignature(riskCheck: RiskCheck): string {
  const normalize = (value: string) =>
    value.trim().replace(/\s+/g, " ");
  return [
    riskCheck.level,
    normalize(riskCheck.title),
    normalize(riskCheck.summary),
    normalize(riskCheck.nextStep)
  ].join("|");
}

export function uniqueRiskChecksForSummary(
  riskChecks: RiskCheck[]
): RiskCheck[] {
  const seen = new Set<string>();
  return [...riskChecks]
    .sort(
      (left, right) =>
        new Date(right.createdAt).getTime() -
        new Date(left.createdAt).getTime()
    )
    .filter((riskCheck) => {
      const signature = riskSummarySignature(riskCheck);
      if (seen.has(signature)) return false;
      seen.add(signature);
      return true;
    });
}

export function collectTrackableRiskChecks(
  riskChecks: RiskCheck[],
  conversations: Conversation[] = []
): RiskCheck[] {
  const byId = new Map<string, RiskCheck>();
  for (const riskCheck of trackableRiskChecks(riskChecks)) {
    byId.set(riskCheck.id, riskCheck);
  }
  for (const conversation of conversations) {
    for (const message of conversation.messages) {
      const riskCheck = message.riskCheck;
      if (riskCheck && isTrackableRiskCheck(riskCheck)) {
        const indexed = byId.get(riskCheck.id);
        byId.set(
          riskCheck.id,
          indexed
            ? {
                ...riskCheck,
                ...indexed,
                familyReview:
                  indexed.familyReview || riskCheck.familyReview
              }
            : riskCheck
        );
      }
    }
  }
  return [...byId.values()].sort(
    (left, right) =>
      new Date(right.createdAt).getTime() -
      new Date(left.createdAt).getTime()
  );
}
