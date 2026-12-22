import {
  AlertTriangle,
  ChevronRight,
  FileHeart,
  PhoneCall,
  Pill
} from "lucide-react";
import { discomfortSymptomLabel } from "../lib/discomfort";
import { tr, getAppLocale } from "../lib/i18n";
import { localizeFamilyAlertForScenario } from "../lib/localizedFallback";
import { useDialogFocus } from "../lib/useDialogFocus";
import { FamilyAlertActions } from "./FamilyAlertActions";
import type {
  FamilyAlert,
  FamilyReply
} from "../types";

export interface FamilyAlertPrimaryAction {
  label: string;
  onClick: () => void;
}

function alertTypeLabel(type: FamilyAlert["type"]): string {
  switch (type) {
    case "sos":
      return tr("SOS 求助");
    case "refill":
      return tr("药快吃完了");
    case "discomfort":
      return tr("服药后不舒服");
    case "contact":
      return tr("回电请求");
    case "request":
      return tr("开药或取药请求");
    default:
      return tr("老人说身体不舒服");
  }
}

function alertGuidance(type: FamilyAlert["type"]): string {
  switch (type) {
    case "sos":
      return tr(
        "先立即联系老人，确认当前状态；出现胸痛、呼吸困难、意识异常、严重过敏或明显出血时请直接拨打 120 或安排送医。保存处理结果后会同步到老人端。"
      );
    case "discomfort":
    case "concern":
      return tr(
        "先联系老人确认当前感受，出现胸痛、呼吸困难、意识异常或明显出血时请立即拨打 120 或安排送医。处理结果和回复会同步到老人端及其他家属。"
      );
    case "refill":
      return tr(
        "先核对药名、剩余次数和老人实际需求，再记录处理结果。选择“已开药或取药”后，老人端会实时收到处理状态和回复。"
      );
    case "contact":
      return tr(
        "请尽快回电联系老人，确认是否需要其他帮助；处理后记录结果并发送回复。"
      );
    case "request":
      return tr(
        "先确认老人需要开药还是取药，并核对药名；处理后记录结果并回复老人。"
      );
    default:
      return tr("先确认老人当前状态，再记录处理结果并同步给老人。");
  }
}

export function FamilyAlertHandlingDialog({
  alert,
  familyCode,
  elderName,
  onClose,
  onUpdated,
  primaryAction
}: {
  alert: FamilyAlert;
  familyCode: string;
  elderName: string;
  onClose: () => void;
  onUpdated: (
    alert: FamilyAlert,
    reply?: FamilyReply
  ) => void;
  primaryAction?: FamilyAlertPrimaryAction;
}) {
  const dialogRef = useDialogFocus<HTMLElement>(
    true,
    onClose
  );
  const copy = localizeFamilyAlertForScenario(alert);
  const isUrgent =
    alert.type === "sos" ||
    alert.symptomCodes?.includes("chest_tightness") ||
    alert.symptomCodes?.includes("bleeding");

  return (
    <div
      className="family-notification-backdrop"
      role="presentation"
      onMouseDown={onClose}
    >
      <aside
        ref={dialogRef}
        className="family-alert-handling-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="family-alert-handling-title"
        onMouseDown={(event) =>
          event.stopPropagation()
        }
      >
        <header className="family-notification-head">
          <div>
            <p className="eyebrow">{tr("处理提醒")}</p>
            <h2 id="family-alert-handling-title">
              {copy.title}
            </h2>
            <p>
              {elderName} ·{" "}
              {new Date(
                alert.createdAt
              ).toLocaleString(getAppLocale())}
            </p>
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label={tr("关闭提醒处理")}
            onClick={onClose}
          >
            ×
          </button>
        </header>

        <div className="family-alert-handling-detail">
          <div className="family-alert-type-row">
            <span className="chip">
              {alertTypeLabel(alert.type)}
            </span>
            {elderName ? (
              <span className="chip">{elderName}</span>
            ) : null}
            {alert.urgent ? (
              <span className="chip risk-high">
                {tr("需要尽快处理")}
              </span>
            ) : null}
          </div>
          <p>{copy.message}</p>

          {alert.type === "refill" ? (
            <div className="family-alert-facts">
              <Pill size={18} aria-hidden="true" />
              <span>
                {alert.medicationName
                  ? tr("需要处理药物：{name}", {
                      name: alert.medicationName
                    })
                  : tr("需要处理开药或取药请求")}
                {typeof alert.remainingDoses ===
                "number"
                  ? ` · ${tr("剩余可服：{count} 次", {
                      count: alert.remainingDoses
                    })}`
                  : ""}
              </span>
            </div>
          ) : null}

          {alert.type === "discomfort" ? (
            <div className="family-alert-facts">
              <FileHeart size={18} aria-hidden="true" />
              <span>
                {alert.symptomCodes?.length
                  ? alert.symptomCodes
                      .map(discomfortSymptomLabel)
                      .join("、")
                  : tr("服药后身体不适")}
                {alert.medicationNames?.length
                  ? ` · ${tr("当时用药：{names}", {
                      names: alert.medicationNames.join(
                        "、"
                      )
                    })}`
                  : ""}
              </span>
            </div>
          ) : null}

          {alert.note ? (
            <p>
              {tr("补充说明：{note}", {
                note: alert.note
              })}
            </p>
          ) : null}

          <div
            className={`notice ${
              isUrgent ? "warm" : ""
            }`}
          >
            {isUrgent ? (
              <AlertTriangle
                size={19}
                aria-hidden="true"
              />
            ) : (
              <PhoneCall
                size={19}
                aria-hidden="true"
              />
            )}
            {alertGuidance(alert.type)}
          </div>

          {primaryAction ? (
            <button
              type="button"
              className="btn"
              onClick={primaryAction.onClick}
            >
              {primaryAction.label}
              <ChevronRight
                size={17}
                aria-hidden="true"
              />
            </button>
          ) : null}
        </div>

        <FamilyAlertActions
          key={`${familyCode}:${alert.id}`}
          alert={alert}
          familyCode={familyCode}
          onUpdated={onUpdated}
        />
      </aside>
    </div>
  );
}
