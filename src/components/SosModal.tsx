import { useEffect, useRef, useState } from "react";
import {
  BellRing,
  CheckCircle2,
  LoaderCircle,
  PhoneCall,
  ShieldAlert,
  UserRoundCheck,
  X
} from "lucide-react";
import { useAppStore } from "../store/useAppStore";
import { getAppLocale, listSeparator, tr } from "../lib/i18n";
import { useLocalizedTexts } from "../lib/contentTranslation";
import { createId } from "../lib/ids";
import { dialPhoneNumber } from "../lib/deviceActions";
import { resolveEmergencyContactDisplayName } from "../lib/familyCare";
import { nowIso } from "../lib/time";
import { useDialogFocus } from "../lib/useDialogFocus";
import {
  AUTO_DISMISS_DURATION_MS,
  useAutoDismissValue
} from "../lib/useAutoDismissValue";
import {
  useLocalizedDrugNames,
  useLocalizedPersonNames
} from "../lib/nameLocalization";

export function SosModal({
  open,
  onClose
}: {
  open: boolean;
  onClose: () => void;
}) {
  const profile = useAppStore((state) => state.profile);
  const accounts = useAppStore((state) => state.accounts);
  const medications = useAppStore((state) => state.medications);
  const contacts = useAppStore((state) => state.emergencyContacts);
  const consent = useAppStore((state) => state.consent);
  const familyCode = useAppStore((state) => state.familyCode);
  const addAuditEvent = useAppStore((state) => state.addAuditEvent);
  const addFamilyAlert = useAppStore(
    (state) => state.addFamilyAlert
  );
  const [notified, setNotified] = useState(false);
  const [notifyAttempted, setNotifyAttempted] =
    useState(false);
  const [notifyError, setNotifyError] = useState("");
  const [notifyBusy, setNotifyBusy] = useState(false);
  const [
    callStatus,
    setCallStatus,
    clearCallStatus
  ] = useAutoDismissValue<{
    message: string;
    placement: "emergency" | "contact";
  } | null>(
    null,
    (value) => value === null,
    AUTO_DISMISS_DURATION_MS
  );
  const notifyBusyRef = useRef(false);
  const notifiedRef = useRef(false);
  const activeAlertIdRef = useRef("");
  const dialogRef = useDialogFocus<HTMLElement>(
    open,
    onClose
  );
  const contactDisplayNames = contacts.map((contact) =>
    resolveEmergencyContactDisplayName(contact, accounts)
  );
  const personNames = [
    profile.name,
    ...contactDisplayNames
  ];
  const localizedPeople = useLocalizedPersonNames(personNames);
  const personNameMap = new Map(
    personNames.map((name, index) => [
      name,
      localizedPeople.values[index] || "…"
    ])
  );
  const rawActiveMedicationNames = medications
    .filter((medication) => medication.status === "active")
    .map((medication) => medication.name);
  const localizedMedications = useLocalizedDrugNames(
    rawActiveMedicationNames
  );
  const localizedAllergies = useLocalizedTexts(
    profile.allergies,
    getAppLocale(),
    "content"
  );
  const medicationNameMap = new Map(
    rawActiveMedicationNames.map((name, index) => [
      name,
      localizedMedications.values[index] || "…"
    ])
  );

  useEffect(() => {
    if (!open) {
      setNotified(false);
      setNotifyAttempted(false);
      setNotifyError("");
      setNotifyBusy(false);
      clearCallStatus();
      notifyBusyRef.current = false;
      notifiedRef.current = false;
      activeAlertIdRef.current = "";
      return;
    }
    addAuditEvent("sos-opened", tr("打开紧急求助页面"));
  }, [open, addAuditEvent, clearCallStatus]);

  if (!open) return null;

  const locale = getAppLocale();
  const displayPersonName = (name: string) =>
    locale === "zh-CN"
      ? name
      : personNameMap.get(name) || "…";
  const displayMedicationName = (name: string) =>
    locale === "zh-CN"
      ? name
      : medicationNameMap.get(name) || "…";
  const displayAllergyValues = profile.allergies.map(
    (allergy, index) =>
      locale === "zh-CN"
        ? allergy
        : localizedAllergies.values[index] || allergy
  );

  async function notifyFamily(options?: {
    emergencyNumber?: string;
    trigger?: string;
  }) {
    if (notifyBusyRef.current || notifiedRef.current) return;
    setNotifyError("");
    setNotifyAttempted(true);
    notifyBusyRef.current = true;
    setNotifyBusy(true);
    const alertId =
      activeAlertIdRef.current || createId("sos");
    activeAlertIdRef.current = alertId;
    const emergencyNumber = options?.emergencyNumber || "";
    const alertMessage = emergencyNumber
      ? tr(
          "老人已点击一键拨打 {number}，请立即联系并确认老人当前状态。",
          { number: emergencyNumber }
        )
      : tr(
          "老人发起紧急求助，请立即联系并确认当前状态。"
        );
    addFamilyAlert({
      id: alertId,
      type: "sos",
      title: emergencyNumber
        ? tr("老人请求拨打 {number}", {
            number: emergencyNumber
          })
        : tr("老人发起 SOS 求助"),
      message: alertMessage,
      createdAt: nowIso()
    });
    addAuditEvent(
      emergencyNumber ? "emergency-call" : "sos-notified",
      emergencyNumber
        ? tr("一键拨打 {number} 并通知授权家属", {
            number: emergencyNumber
          })
        : tr("通知已授权家属")
    );
    try {
      const response = await fetch("/api/sos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          familyCode,
          alertId,
          emergencyNumber,
          trigger: options?.trigger || "notify-family",
          message: alertMessage,
          elderName: displayPersonName(profile.name),
          age: profile.age,
          allergies: displayAllergyValues,
          medications: medications
            .filter((medication) => medication.status === "active")
            .map((medication) =>
              displayMedicationName(medication.name)
            )
        })
      });
      if (!response.ok) throw new Error(tr("发送失败"));
      notifiedRef.current = true;
      setNotified(true);
    } catch {
      setNotifyError(
        tr(
          "网络暂不可用，求助已保存在本机，恢复网络后会自动同步；请同时直接拨打电话。"
        )
      );
    } finally {
      notifyBusyRef.current = false;
      setNotifyBusy(false);
    }
  }

  function placePhoneCall(
    phone: string,
    name: string,
    notifyAuthorizedFamily: boolean
  ) {
    const normalized = String(phone || "").trim();
    const emergency = normalized === "120" || normalized === "110";
    const started = dialPhoneNumber(normalized);
    addAuditEvent(
      emergency ? "emergency-call" : "contact-call",
      emergency
        ? tr("一键拨打 {number}", { number: normalized })
        : tr("拨打{name}的电话", { name })
    );
    setCallStatus({
      placement: "emergency",
      message: started
        ? emergency
          ? tr(
              "已向设备发送 {number} 拨号请求。若电话没有自动打开，请立即手动拨打 {number}。",
              { number: normalized }
            )
          : tr(
              "已向设备发送拨打 {number} 的请求。若电话没有自动打开，请手动拨打。",
              { number: normalized }
            )
        : tr(
            "当前设备无法直接调起电话，请立即手动拨打 {number}。",
            { number: normalized }
          )
    });
    if (emergency && notifyAuthorizedFamily && consent.allowSosContact) {
      void notifyFamily({
        emergencyNumber: normalized,
        trigger: "one-click-call"
      });
    }
  }

  function handleContactCall(
    phone: string,
    name: string
  ) {
    const normalized = String(phone || "").trim();
    addAuditEvent(
      "contact-call",
      tr("拨打{name}的电话", { name })
    );
    setCallStatus({
      placement: "contact",
      message: tr(
        "正在打开拨打{name}的电话拨号界面。若没有打开，请手动拨打 {number}。",
        {
          name,
          number: normalized
        }
      )
    });
  }

  const activeMedicationNames = rawActiveMedicationNames.map(
    (name) => displayMedicationName(name)
  );
  const medicineText =
    activeMedicationNames.join(listSeparator()) || tr("尚未建立清单");
  const allergyText =
    displayAllergyValues.join(listSeparator()) || tr("未记录");
  const profileSummary =
    locale === "en-US"
      ? `${displayPersonName(profile.name)}, age ${profile.age}. Current medicines: ${medicineText}. Allergies: ${allergyText}.`
      : locale === "ko-KR"
        ? `${displayPersonName(profile.name)}, ${profile.age}세. 현재 복용 약: ${medicineText}. 알레르기: ${allergyText}.`
        : `${displayPersonName(profile.name)}，${profile.age} 岁。当前药物：${medicineText}。过敏史：${allergyText}。`;

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <section
        ref={dialogRef}
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sos-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          className="icon-btn"
          aria-label={tr("关闭求助页面")}
          style={{ float: "right" }}
          onClick={onClose}
        >
          <X size={22} />
        </button>
        <div className="notice danger" style={{ marginBottom: 18 }}>
          <ShieldAlert size={24} aria-hidden="true" />
          {tr("如果正在胸痛、呼吸困难、意识不清或严重过敏，请立即拨打 120。")}
        </div>
        <h2 id="sos-title">{tr("现在需要帮助")}</h2>
        <p>{profileSummary}</p>
        <div className="modal-actions">
          <button
            type="button"
            className="btn btn-danger btn-large"
            onClick={() =>
              placePhoneCall(
                "120",
                tr("急救中心"),
                true
              )
            }
          >
            <PhoneCall size={21} aria-hidden="true" />
            {tr("一键拨打 120")}
          </button>
          <button
            type="button"
            className="btn btn-large"
            onClick={() =>
              placePhoneCall(
                "110",
                tr("报警服务台"),
                true
              )
            }
          >
            <PhoneCall size={21} aria-hidden="true" />
            {tr("一键拨打 110")}
          </button>
        </div>
        {callStatus?.placement === "emergency" ? (
          <div className="notice" role="status">
            <PhoneCall size={20} aria-hidden="true" />
            {callStatus.message}
          </div>
        ) : null}
        <hr style={{ margin: "24px 0", border: 0, borderTop: "1px solid var(--line)" }} />
        {consent.allowSosContact ? (
          <>
            <div className="section-heading">
              <div>
                <h2 style={{ fontSize: 20 }}>{tr("紧急联系人")}</h2>
              </div>
            </div>
            <div className="medication-list">
              {contacts.map((contact) => {
                const resolvedName =
                  resolveEmergencyContactDisplayName(
                    contact,
                    accounts
                  );
                const displayName = displayPersonName(
                  resolvedName
                );
                const phoneHref = String(
                  contact.phone || ""
                )
                  .trim()
                  .replace(/[^\d+*#]/g, "");
                return (
                  <a
                    className="card medication-card emergency-contact-card"
                    href={`tel:${phoneHref}`}
                    onClick={() =>
                      handleContactCall(
                        contact.phone,
                        displayName
                      )
                    }
                    key={contact.id}
                  >
                    <span className="medication-icon">
                      <UserRoundCheck
                        size={25}
                        aria-hidden="true"
                      />
                    </span>
                    <span className="medication-info emergency-contact-name">
                      <strong>{displayName}</strong>
                      <span>{tr(contact.relation)}</span>
                    </span>
                    <span className="notice-action emergency-contact-action">
                      <PhoneCall
                        size={16}
                        aria-hidden="true"
                      />
                      {tr("拨打电话")}
                    </span>
                  </a>
                );
              })}
            </div>
            {callStatus?.placement === "contact" ? (
              <div className="notice" role="status">
                <PhoneCall size={20} aria-hidden="true" />
                {callStatus.message}
              </div>
            ) : null}
            <button
              type="button"
              className="btn btn-primary btn-large"
              style={{ width: "100%", marginTop: 16 }}
              disabled={notifyBusy || notified}
              onClick={() => void notifyFamily()}
            >
              {notifyBusy ? (
                <LoaderCircle
                  size={20}
                  className="spin"
                  aria-hidden="true"
                />
              ) : notified ? (
                <CheckCircle2
                  size={20}
                  aria-hidden="true"
                />
              ) : (
                <BellRing
                  size={20}
                  aria-hidden="true"
                />
              )}
              {notifyBusy
                ? tr("正在发送求助摘要…")
                : notified
                ? tr("已发送求助摘要")
                : notifyAttempted
                  ? tr("重新发送求助摘要")
                : tr("通知已授权家属")}
            </button>
          </>
        ) : (
          <div className="notice warm">
            <ShieldAlert size={21} aria-hidden="true" />
            {tr(
              "您已经关闭紧急求助联系家人。120/110 一键拨号仍可使用，也可以在“我的”里重新开启。"
            )}
          </div>
        )}
        {notifyError ? (
          <p role="alert" className="text-link" style={{ color: "var(--red)" }}>
            {notifyError}
          </p>
        ) : null}
      </section>
    </div>
  );
}
