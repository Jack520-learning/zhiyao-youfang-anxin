import { FileHeart, UserRound } from "lucide-react";
import { tr } from "../lib/i18n";
import { useLocalizedTexts } from "../lib/contentTranslation";
import { getAppLocale } from "../lib/i18n";
import type {
  AlcoholUseStatus,
  ElderProfile,
  ElderSex,
  KidneyFunctionStatus,
  LiverFunctionStatus
} from "../types";

const sexLabels: Record<ElderSex, string> = {
  unknown: "未填写",
  male: "男",
  female: "女"
};

const kidneyLabels: Record<KidneyFunctionStatus, string> = {
  unknown: "未填写",
  normal: "正常",
  mild: "轻度异常",
  moderate: "中度异常",
  severe: "重度异常",
  dialysis: "正在透析"
};

const liverLabels: Record<LiverFunctionStatus, string> = {
  unknown: "未填写",
  normal: "正常",
  impaired: "存在异常"
};

const alcoholLabels: Record<AlcoholUseStatus, string> = {
  unknown: "未填写",
  none: "不饮酒",
  occasional: "偶尔饮酒",
  regular: "长期或经常饮酒"
};

export function FamilyHealthProfileCard({
  profile
}: {
  profile: ElderProfile;
}) {
  const localizedTerms = useLocalizedTexts(
    [...profile.conditions, ...profile.allergies],
    getAppLocale(),
    "content"
  );
  const facts = [
    ["性别", tr(sexLabels[profile.sex ?? "unknown"])],
    [
      "身高",
      profile.heightCm ? `${profile.heightCm} cm` : tr("未填写")
    ],
    [
      "体重",
      profile.weightKg ? `${profile.weightKg} kg` : tr("未填写")
    ],
    [
      "肾功能",
      tr(kidneyLabels[profile.kidneyFunction ?? "unknown"])
    ],
    [
      "肝功能",
      tr(liverLabels[profile.liverFunction ?? "unknown"])
    ],
    [
      "吞咽情况",
      profile.swallowingDifficulty === undefined
        ? tr("未填写")
        : profile.swallowingDifficulty
          ? tr("有吞咽困难")
          : tr("没有吞咽困难")
    ],
    [
      "饮酒情况",
      tr(alcoholLabels[profile.alcoholUse ?? "unknown"])
    ]
  ];

  return (
    <section className="card card-pad family-health-profile-card">
      <div className="section-heading">
        <div>
          <h2>{tr("老人健康资料")}</h2>
          <p>
            {tr("健康资料变化后会实时同步到家属端和后台统计。")}
          </p>
        </div>
        <UserRound size={24} color="var(--primary)" aria-hidden="true" />
      </div>
      <div className="family-health-facts">
        {facts.map(([label, value]) => (
          <div key={label}>
            <span>{tr(label)}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      <div className="chip-row" style={{ marginTop: 12 }}>
        {profile.conditions.map((condition, index) => (
          <span className="chip" key={condition}>
            {getAppLocale() === "zh-CN"
              ? condition
              : localizedTerms.values[index] || condition}
          </span>
        ))}
        {profile.allergies.map((allergy, index) => (
          <span className="chip risk-high" key={allergy}>
            {tr("过敏：")}
            {getAppLocale() === "zh-CN"
              ? allergy
              : localizedTerms.values[
                  profile.conditions.length + index
                ] || allergy}
          </span>
        ))}
      </div>
      {profile.medicalRecordSummary ? (
        <div className="family-health-record">
          <strong>
            <FileHeart size={17} aria-hidden="true" />
            {tr("病例摘要")}
          </strong>
          <p>{profile.medicalRecordSummary}</p>
        </div>
      ) : null}
      {profile.updatedAt ? (
        <small className="family-health-updated">
          {tr("健康资料更新时间：{time}", {
            time: new Date(profile.updatedAt).toLocaleString(
              getAppLocale()
            )
          })}
        </small>
      ) : null}
    </section>
  );
}
