import {
  ArrowLeft,
  BookOpenText,
  CircleHelp,
  LoaderCircle,
  Send,
  ShieldCheck,
  ShoppingBag
} from "lucide-react";
import { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { DiscoveryNav } from "../components/DiscoveryNav";
import { InteractionCheck } from "../components/InteractionCheck";
import { getMedicine, medicines } from "../catalog/medicines";
import { findBestMedicine } from "../catalog/retrieval";
import { buildLocalGuidance } from "../catalog/guidance";
import { useAppStore } from "../store/useAppStore";
import type { HealthContext } from "../catalog/types";
import {
  getAppLocale,
  getChineseDialect,
  getCustomDialectName,
  tr
} from "../lib/i18n";
import { useLocalizedTexts } from "../lib/contentTranslation";
import { localizeFallbackResponse } from "../lib/localizedFallback";
import { localizeDrugName } from "../lib/nameLocalization";
import { sessionAuthHeaders } from "../lib/apiSession";

export function CatalogDetailPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const medicine = slug ? getMedicine(slug) : undefined;
  const appProfile = useAppStore((state) => state.profile);
  const appMedications = useAppStore((state) => state.medications);
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [asking, setAsking] = useState(false);
  const [answerProgress, setAnswerProgress] = useState("");
  const activeLocale = getAppLocale();
  const activeDialect = getChineseDialect();
  const needsLocalizedAnswer =
    activeLocale !== "zh-CN" || activeDialect !== "mandarin";
  const medicineContent = useMemo(
    () =>
      medicine
        ? [
            medicine.strength,
            medicine.howToTake,
            medicine.maxDaily,
            medicine.timing,
            medicine.food,
            ...medicine.keyWarnings,
            ...medicine.sideEffects,
            medicine.specialGroups.older,
            medicine.specialGroups.pregnancy,
            medicine.specialGroups.kidney,
            medicine.specialGroups.liver,
            medicine.sourceTitle,
            medicine.sourceNote
          ]
        : [],
    [medicine]
  );
  const localizedContent = useLocalizedTexts(
    medicineContent,
    activeLocale,
    "drug"
  );
  const currentCompanions = useMemo(
    () =>
      [...new Set(
        appMedications
          .filter((item) => item.status === "active")
          .map((item) => findBestMedicine(item.genericName || item.name)?.medicine.slug)
          .filter((item): item is string => Boolean(item))
      )],
    [appMedications]
  );

  if (!medicine) {
    return (
      <div className="page">
        <DiscoveryNav />
        <div className="card card-pad">
          <h1 className="page-title">没有找到这份药品资料</h1>
          <button className="btn btn-primary" type="button" onClick={() => navigate("/catalog")}>
            返回药品百科
          </button>
        </div>
      </div>
    );
  }

  const contexts: HealthContext[] = [
    ...(appProfile.age >= 65 ? ["older" as const] : []),
    ...((appProfile.kidneyFunction &&
      appProfile.kidneyFunction !== "unknown" &&
      appProfile.kidneyFunction !== "normal") ||
    appProfile.conditions.some((item) => /肾/.test(item))
      ? ["kidney" as const]
      : []),
    ...(appProfile.liverFunction === "impaired" ||
    appProfile.conditions.some((item) => /肝/.test(item))
      ? ["liver" as const]
      : [])
  ];
  async function askCatalogQuestion() {
    const clean = question.trim();
    if (!clean || asking || !medicine) return;
    setAsking(true);
    setAnswer("");
    setAnswerProgress(
      tr("正在匹配当前药品条目和问题关键词…")
    );
    await new Promise((resolve) => window.setTimeout(resolve, 160));
    const guidance = buildLocalGuidance({
      medicineSlug: medicine.slug,
      companionSlugs: currentCompanions,
      healthContext: contexts,
      question: clean
    });
    const localMessage =
      guidance?.questionAnswer ||
      tr("当前药品资料没有找到对应答案，请换一个更具体的问题。");
    if (!needsLocalizedAnswer) {
      setAnswer(localMessage);
      setAnswerProgress("");
      setAsking(false);
      return;
    }
    setAnswerProgress(
      tr("正在核对同服药物、个人提醒和安全边界…")
    );
    await new Promise((resolve) => window.setTimeout(resolve, 140));
    const groundingText = [
      `药品：${localizeDrugName(medicine.displayName)}`,
      `成分：${localizeDrugName(medicine.activeIngredient)}`,
      `剂型：${medicine.dosageForm}`,
      `规格：${medicine.strength}`,
      `常见用法：${medicine.howToTake}`,
      `每日上限：${medicine.maxDaily}`,
      `服用时机：${medicine.timing}`,
      `饮食注意：${medicine.food}`,
      `重点提醒：${medicine.keyWarnings.join("；")}`,
      `本地安全回答：${localMessage}`
    ].join("\n");
    try {
      const response = await fetch("/api/assistant", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...sessionAuthHeaders()
        },
        body: JSON.stringify({
          query: `${localizeDrugName(medicine.displayName)}：${clean}`,
          profile: appProfile,
          medications: appMedications,
          riskLevel: "unknown",
          groundingText,
          skill: "catalog",
          skillLabel: "药品百科",
          answerMode: "safety",
          locale: activeLocale,
          dialect: activeDialect,
          customDialectName: getCustomDialectName(),
          history: []
        })
      });
      const payload = (await response.json()) as {
        message?: string;
      };
      if (!response.ok || !payload.message) {
        throw new Error("catalog answer unavailable");
      }
      setAnswer(payload.message);
    } catch {
      const fallback = localizeFallbackResponse(
        {
          message: localMessage,
          riskCheck: {
            id: "catalog-question",
            level: "unknown",
            title: medicine.displayName,
            summary: localMessage,
            nextStep: "",
            reasons: [],
            sourceIds: ["src-drug-catalog"],
            involvedMedicationIds: [],
            medicationSnapshot: [],
            createdAt: new Date().toISOString()
          },
          stages: [],
          mode: "rules"
        },
        { query: clean, medications: appMedications }
      );
      setAnswer(fallback.message);
    }
    setAnswerProgress("");
    setAsking(false);
  }

  const warningStart = 5;
  const sideEffectStart =
    warningStart + (medicine?.keyWarnings.length || 0);
  const specialStart =
    sideEffectStart + (medicine?.sideEffects.length || 0);
  const sourceStart = specialStart + 4;
  const contentText = (index: number) =>
    localizedContent.values[index] ?? "";

  return (
    <div className="page">
      <DiscoveryNav />
      <button className="btn btn-ghost page-back" type="button" onClick={() => navigate("/catalog")}>
        <ArrowLeft size={19} aria-hidden="true" />
        返回药品百科
      </button>
      <header className="page-header">
        <div>
          <p className="eyebrow">
            {tr(medicine.category)} · {tr("待专业复核")}
          </p>
          <h1 className="page-title">{medicine.displayName}</h1>
          <p className="page-description">
            {medicine.activeIngredient} · {tr(medicine.dosageForm)} ·{" "}
            {contentText(0)}
          </p>
        </div>
        <BookOpenText size={32} color="var(--primary)" aria-hidden="true" />
      </header>

      {localizedContent.loading ? (
        <section className="card card-pad" aria-live="polite">
          <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
            <LoaderCircle size={20} className="spin" aria-hidden="true" />
            {tr("正在转换药品资料…")}
          </span>
        </section>
      ) : localizedContent.failed ? (
        <section className="card card-pad">
          <div className="notice warm">
            {tr("药品资料翻译暂不可用，请稍后重试。")}
          </div>
        </section>
      ) : (
      <div className="catalog-detail-grid">
        <div className="catalog-detail-main">
          <section className="card card-pad">
            <div className="section-heading">
              <div>
                <h2>{tr("参考用法")}</h2>
                <p>{tr("必须与手中包装、处方和医生意见逐项核对。")}</p>
              </div>
              <ShieldCheck size={24} color="var(--primary)" aria-hidden="true" />
            </div>
            <div className="catalog-facts">
              <div><span>{tr("常见用法")}</span><strong>{contentText(1)}</strong></div>
              <div><span>{tr("每日上限")}</span><strong>{contentText(2)}</strong></div>
              <div><span>{tr("服用时机")}</span><strong>{contentText(3)}</strong></div>
              <div><span>{tr("饮食注意")}</span><strong>{contentText(4)}</strong></div>
            </div>
          </section>

          <section className="card card-pad">
            <h2>{tr("重点安全提醒")}</h2>
            <ul className="knowledge-list warning-list">
              {medicine.keyWarnings.map((warning, index) => (
                <li key={warning}>{contentText(warningStart + index)}</li>
              ))}
            </ul>
          </section>

          <section className="card card-pad">
            <h2>{tr("可能出现的常见不适")}</h2>
            <div className="chip-row">
              {medicine.sideEffects.map((effect, index) => (
                <span className="chip" key={effect}>
                  {contentText(sideEffectStart + index)}
                </span>
              ))}
            </div>
          </section>

          <section className="card card-pad">
            <h2>{tr("特殊人群提醒")}</h2>
            <div className="special-groups">
              {[
                ["老年人", medicine.specialGroups.older],
                ["孕期/哺乳", medicine.specialGroups.pregnancy],
                ["肾脏疾病", medicine.specialGroups.kidney],
                ["肝脏疾病", medicine.specialGroups.liver]
              ].map(([label], index) => (
                <div className="special-group" key={label}>
                  <strong>{tr(label)}</strong>
                  <p>{contentText(specialStart + index)}</p>
                </div>
              ))}
            </div>
          </section>

          <InteractionCheck
            medicine={medicine}
            candidates={medicines}
            initialSlugs={currentCompanions}
          />
        </div>

        <aside className="catalog-detail-side">
          <section className="card card-pad">
            <div className="section-heading">
              <div>
                <h2>{tr("问这份药品资料")}</h2>
                <p>{tr("只根据当前条目和已选药物回答。")}</p>
              </div>
              <CircleHelp size={22} color="var(--primary)" aria-hidden="true" />
            </div>
            <label className="field">
              <span className="field-label">{tr("您想问什么")}</span>
              <textarea
                className="textarea"
                value={question}
                placeholder={tr("例如：成分是什么？漏服怎么办？服药期间能喝酒吗？")}
                onChange={(event) => {
                  setQuestion(event.target.value);
                  setAnswer("");
                  setAnswerProgress("");
                }}
              />
            </label>
            <button
              className="btn btn-primary"
              type="button"
              disabled={!question.trim() || asking}
              onClick={() => void askCatalogQuestion()}
              style={{ width: "100%", marginTop: 10 }}
            >
              {asking ? (
                <LoaderCircle size={19} className="spin" aria-hidden="true" />
              ) : (
                <Send size={19} aria-hidden="true" />
              )}
              {asking ? tr("正在核对资料") : tr("发送问题")}
            </button>
            {asking ? (
              <div className="catalog-answer" aria-live="polite">
                <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                  <LoaderCircle size={19} className="spin" aria-hidden="true" />
                  {answerProgress}
                </span>
              </div>
            ) : answer ? (
              <div className="catalog-answer" aria-live="polite">
                {answer}
              </div>
            ) : (
              <p className="field-hint">
                {tr("输入问题后，我会先匹配成分、用法、安全提醒或同服药物，再给出结论和下一步。价格与购买平台不做猜测。")}
              </p>
            )}
          </section>

          <section className="card card-pad">
            <div className="notice warm">
              <ShoppingBag size={20} aria-hidden="true" />
              {tr("暂无实时价格、平台和医保数据，不能自动判断哪里购买最便宜。")}
            </div>
          </section>

          <section className="card card-pad source-disclaimer">
            <h2>{tr("资料来源")}</h2>
            <p>{contentText(sourceStart)}</p>
            <p>{contentText(sourceStart + 1)}</p>
            <span className="chip">
              {tr("版本 {version}", {
                version: medicine.knowledgeVersion
              })}
            </span>
            <span className="chip risk-medium">{tr("待药师复核")}</span>
          </section>
        </aside>
      </div>
      )}
    </div>
  );
}
