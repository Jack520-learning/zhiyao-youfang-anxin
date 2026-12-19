import {
  AlertTriangle,
  Clock3,
  RefreshCw,
  UsersRound
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { fetchFamilySnapshotState } from "../lib/cloud";
import {
  getAppLocale,
  tr
} from "../lib/i18n";
import {
  localizeDrugName,
  localizeMedicationValue
} from "../lib/nameLocalization";
import { formatTime, getNextDose } from "../lib/time";
import { getLinkedFamilyCodes } from "../lib/workspaces";
import { useAppStore } from "../store/useAppStore";
import type { CloudSnapshot } from "../types";

interface OverviewItem {
  code: string;
  name: string;
  snapshot?: CloudSnapshot;
  loading: boolean;
}

export function FamilyEldersOverview() {
  const familyCode = useAppStore((state) => state.familyCode);
  const accounts = useAppStore((state) => state.accounts);
  const sessionAccountId = useAppStore(
    (state) => state.sessionAccountId
  );
  const activateFamilyCode = useAppStore(
    (state) => state.activateFamilyCode
  );
  const account = accounts.find(
    (item) => item.id === sessionAccountId
  );
  const codes = useMemo(
    () =>
      account?.role === "family"
        ? getLinkedFamilyCodes(account)
        : [],
    [account]
  );
  const [items, setItems] = useState<Record<string, OverviewItem>>(
    {}
  );
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (codes.length <= 1) return;
    let cancelled = false;
    setItems((current) =>
      Object.fromEntries(
        codes.map((code) => [
          code,
          current[code] || {
            code,
            name: tr("正在读取"),
            loading: true
          }
        ])
      )
    );
    for (const code of codes) {
      void fetchFamilySnapshotState(
        code,
        account?.sessionToken
      )
        .then((result) => {
          if (cancelled) return;
          const snapshot = result?.snapshot;
          setItems((current) => ({
            ...current,
            [code]: {
              code,
              name:
                snapshot?.elderName ||
                workbookName(accounts, code) ||
                tr("未命名老人"),
              snapshot: snapshot || undefined,
              loading: false
            }
          }));
        })
        .catch(() => {
          if (cancelled) return;
          setItems((current) => ({
            ...current,
            [code]: {
              ...(current[code] || {
                code,
                name: workbookName(accounts, code) || tr("未命名老人")
              }),
              loading: false
            }
          }));
        });
    }
    return () => {
      cancelled = true;
    };
  }, [accounts, codes, tick]);

  if (codes.length <= 1) return null;

  return (
    <section className="card card-pad family-elders-overview">
      <div className="section-heading">
        <div>
          <h2>{tr("我照顾的老人")}</h2>
          <p>{tr("集中查看每位老人的下一次用药和待处理提醒。")}</p>
        </div>
        <button
          type="button"
          className="icon-btn"
          aria-label={tr("刷新多老人总览")}
          onClick={() => setTick((value) => value + 1)}
        >
          <RefreshCw size={19} aria-hidden="true" />
        </button>
      </div>
      <div className="family-elders-grid">
        {codes.map((code) => {
          const item = items[code];
          const snapshot = item?.snapshot;
          const timeZone =
            snapshot?.profile.timeZone || "Asia/Shanghai";
          const nextDose = snapshot
            ? getNextDose(
                snapshot.medications || [],
                snapshot.doseEvents || [],
                new Date(),
                timeZone
              )
            : undefined;
          const openAlerts = (snapshot?.familyAlerts || []).filter(
            (alert) => !alert.handledAt
          );
          const hasUrgent = openAlerts.some(
            (alert) =>
              alert.type === "sos" ||
              alert.type === "concern" ||
              alert.type === "discomfort" ||
              alert.type === "contact" ||
              alert.type === "request" ||
              alert.urgent
          );
          return (
            <button
              type="button"
              className={`${code === familyCode ? "active" : ""} ${
                hasUrgent ? "urgent" : ""
              }`}
              key={code}
              disabled={item?.loading}
              onClick={() => activateFamilyCode(code)}
            >
              <span className="family-elder-card-head">
                <span>
                  <UsersRound size={19} aria-hidden="true" />
                  <strong>{item?.name || tr("正在读取")}</strong>
                </span>
                {code === familyCode ? (
                  <b>{tr("当前")}</b>
                ) : null}
              </span>
              {nextDose ? (
                <span className="family-elder-next-dose">
                  <Clock3 size={17} aria-hidden="true" />
                  <span>
                    <strong>
                      {formatTime(
                        new Date(nextDose.scheduledAt),
                        timeZone
                      )}{" "}
                      · {localizeDrugName(nextDose.medication.name)}
                    </strong>
                    <small>
                      {localizeMedicationValue(
                        nextDose.medication.dosage
                      )}{" "}
                      ·{" "}
                      {tr(nextDose.medication.relation)}
                    </small>
                  </span>
                </span>
              ) : (
                <span className="family-elder-next-dose">
                  <Clock3 size={17} aria-hidden="true" />
                  <span>
                    <strong>
                      {snapshot
                        ? tr("今天没有待确认用药")
                        : tr("尚未同步用药摘要")}
                    </strong>
                    <small>
                      {snapshot?.updatedAt
                        ? tr("最后同步：{time}", {
                            time: new Date(
                              snapshot.updatedAt
                            ).toLocaleString(getAppLocale())
                          })
                        : ""}
                    </small>
                  </span>
                </span>
              )}
              {openAlerts.length ? (
                <span className="family-elder-alert">
                  <AlertTriangle size={16} aria-hidden="true" />
                  {tr("{count} 条待处理提醒", {
                    count: openAlerts.length
                  })}
                </span>
              ) : (
                <span className="family-elder-alert calm">
                  {tr("暂无待处理提醒")}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}

function workbookName(
  accounts: Array<{
    role: string;
    familyCode: string;
    displayName: string;
  }>,
  code: string
): string {
  return (
    accounts.find(
      (account) =>
        account.role === "elder" && account.familyCode === code
    )?.displayName || ""
  );
}
