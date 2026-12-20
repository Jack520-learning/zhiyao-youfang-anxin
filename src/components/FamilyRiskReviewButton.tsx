import { CheckCircle2, LoaderCircle } from "lucide-react";
import { useState } from "react";
import { updateFamilyRiskReview } from "../lib/cloud";
import { useAppStore } from "../store/useAppStore";
import type { RiskCheck } from "../types";
import { getAppLocale, tr } from "../lib/i18n";
import { useLocalizedPersonNames } from "../lib/nameLocalization";

export function FamilyRiskReviewButton({
  riskCheck
}: {
  riskCheck: RiskCheck;
}) {
  const familyCode = useAppStore((state) => state.familyCode);
  const sessionAccountId = useAppStore((state) => state.sessionAccountId);
  const accounts = useAppStore((state) => state.accounts);
  const timeZone = useAppStore((state) => state.profile.timeZone);
  const markRiskReviewed = useAppStore((state) => state.markRiskReviewed);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const localizedReviewerNames = useLocalizedPersonNames([
    riskCheck.familyReview?.reviewedBy || ""
  ]);
  const reviewerName =
    accounts.find((account) => account.id === sessionAccountId)?.displayName ||
    tr("家属");
  const sessionToken = accounts.find(
    (account) => account.id === sessionAccountId
  )?.sessionToken;

  async function confirmReview() {
    setBusy(true);
    setError("");
    try {
      const familyReview = await updateFamilyRiskReview({
        familyCode,
        riskCheckId: riskCheck.id,
        reviewedBy: reviewerName,
        token: sessionToken
      });
      markRiskReviewed(riskCheck.id, familyReview);
    } catch {
      setError("核对结果尚未同步，请检查网络后重试。");
    } finally {
      setBusy(false);
    }
  }

  if (riskCheck.familyReview) {
    return (
      <div className="family-review-result" aria-live="polite">
        <CheckCircle2 size={17} aria-hidden="true" />
        <span>
          {tr("家属已核对")} ·{" "}
          {getAppLocale() === "zh-CN"
            ? riskCheck.familyReview.reviewedBy
            : localizedReviewerNames.values[0] || "…"}{" "}
          ·{" "}
          {new Date(riskCheck.familyReview.reviewedAt).toLocaleString(getAppLocale(), {
            timeZone
          })}
        </span>
      </div>
    );
  }

  return (
    <div className="family-review-action">
      <button
        className="btn family-review-button"
        type="button"
        disabled={busy}
        onClick={() => void confirmReview()}
      >
        {busy ? (
          <LoaderCircle
            size={18}
            className="spin"
            aria-hidden="true"
          />
        ) : (
          <CheckCircle2 size={18} aria-hidden="true" />
        )}
        {busy ? tr("正在保存") : tr("我已核对")}
      </button>
      <small>{tr("只记录家属核对结果，不会关闭风险提醒。")}</small>
      {error ? (
        <span className="family-review-error" role="alert">
          {tr(error)}
        </span>
      ) : null}
    </div>
  );
}
