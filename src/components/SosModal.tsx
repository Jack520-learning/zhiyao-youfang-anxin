import { useEffect, useState } from "react";
import { PhoneCall, ShieldAlert, UserRoundCheck, X } from "lucide-react";
import { useAppStore } from "../store/useAppStore";
import { getAppLocale, listSeparator, tr } from "../lib/i18n";
import { useLocalizedTexts } from "../lib/contentTranslation";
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
  const medications = useAppStore((state) => state.medications);
  const contacts = useAppStore((state) => state.emergencyContacts);
  const consent = useAppStore((state) => state.consent);
  const familyCode = useAppStore((state) => state.familyCode);
  const addAuditEvent = useAppStore((state) => state.addAuditEvent);
  const [notified, setNotified] = useState(false);
  const [notifyError, setNotifyError] = useState("");
  const personNames = [
    profile.name,
    ...contacts.map((contact) => contact.name)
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
      setNotifyError("");
      return;
    }
    addAuditEvent("sos-opened", tr("打开紧急求助页面"));
  }, [open, addAuditEvent]);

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

  async function notifyFamily() {
    setNotifyError("");
    try {
      const response = await fetch("/api/sos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          familyCode,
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
      setNotified(true);
    } catch {
      setNotifyError(tr("通知发送失败，请直接拨打电话。"));
    }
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
          <a className="btn btn-danger btn-large" href="tel:120">
            <PhoneCall size={21} aria-hidden="true" />
            {tr("一键拨打 120")}
          </a>
          <a className="btn btn-large" href="tel:110">
            <PhoneCall size={21} aria-hidden="true" />
            {tr("一键拨打 110")}
          </a>
        </div>
        <hr style={{ margin: "24px 0", border: 0, borderTop: "1px solid var(--line)" }} />
        {consent.allowSosContact ? (
          <>
            <div className="section-heading">
              <div>
                <h2 style={{ fontSize: 20 }}>{tr("紧急联系人")}</h2>
                <p>{tr("系统会先发送摘要，不会自动静默拨打 120/110。")}</p>
              </div>
            </div>
            <div className="medication-list">
              {contacts.map((contact) => (
                <a
                  className="card medication-card"
                  href={`tel:${contact.phone}`}
                  key={contact.id}
                >
                  <span className="medication-icon">
                    <UserRoundCheck size={25} aria-hidden="true" />
                  </span>
                  <span className="medication-info">
                    <strong>{displayPersonName(contact.name)}</strong>
                    <span>{tr(contact.relation)}</span>
                  </span>
                  <span className="text-link">{tr("拨打电话")}</span>
                </a>
              ))}
            </div>
            <button
              type="button"
              className="btn btn-primary btn-large"
              style={{ width: "100%", marginTop: 16 }}
              onClick={notifyFamily}
            >
              {notified
                ? tr("已发送求助摘要")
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
