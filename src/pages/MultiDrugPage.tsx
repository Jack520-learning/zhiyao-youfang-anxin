import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  ClipboardList,
  LoaderCircle,
  Printer,
  ShieldAlert,
  Trash2
} from "lucide-react";
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CameraCaptureModal } from "../components/CameraCaptureModal";
import { DiscoveryNav } from "../components/DiscoveryNav";
import {
  extractRecognizedMedicineNames,
  recognizeMedicineImage
} from "../lib/ocr";
import { findHerbsInText, herbs } from "../catalog/herbs";
import { medicines } from "../catalog/medicines";
import {
  deduplicateMedicineNames,
  getVisionMedicineNames,
  requestVisionIdentification
} from "../lib/vision";
import { reconcileMedicationList } from "../catalog/multiDrug";
import { useAppStore } from "../store/useAppStore";
import { getAppLocale, listSeparator, tr } from "../lib/i18n";
import { useLocalizedTexts } from "../lib/contentTranslation";
import {
  localizeDrugNameFromDictionary,
  localizeHerbNameFromDictionary
} from "../lib/nameDictionaries";
import { useLocalizedDrugNames } from "../lib/nameLocalization";
import { useAutoDismissValue } from "../lib/useAutoDismissValue";

export function MultiDrugPage() {
  const navigate = useNavigate();
  const role = useAppStore((state) => state.role);
  const activeLocale = getAppLocale();
  const examplePlaceholder =
    activeLocale === "zh-CN"
      ? "例如：\n阿司匹林肠溶片\n华法林钠片\n三七\n鱼油"
      : tr("例如：\n{examples}", {
          examples: [
            localizeDrugNameFromDictionary(
              "阿司匹林肠溶片",
              activeLocale
            ),
            localizeDrugNameFromDictionary(
              "华法林钠片",
              activeLocale
            ),
            localizeHerbNameFromDictionary("三七", activeLocale),
            tr("鱼油")
          ]
            .filter(Boolean)
            .join("\n")
        });
  const medications = useAppStore((state) => state.medications);
  const currentNames = medications
    .filter((item) => item.status === "active")
    .map((item) => item.name);
  const localizedCurrentNames = useLocalizedDrugNames(currentNames);
  const displayCurrentNames = currentNames.map((name, index) =>
    getAppLocale() === "zh-CN"
      ? name
      : localizedCurrentNames.values[index] || name
  );
  const [manualText, setManualText] = useState(() =>
    displayCurrentNames.join("\n")
  );
  const [photoNames, setPhotoNames] = useState<string[]>([]);
  const localizedPhotoNames = useLocalizedDrugNames(photoNames);
  const [images, setImages] = useState<string[]>([]);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [successNotice, setSuccessNotice] = useAutoDismissValue(
    "",
    (value) => !value.trim()
  );
  const reverseNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const medicine of medicines) {
      const english = localizeDrugNameFromDictionary(
        medicine.displayName,
        "en-US"
      );
      const korean = localizeDrugNameFromDictionary(
        medicine.displayName,
        "ko-KR"
      );
      if (english) map.set(english, medicine.displayName);
      if (korean) map.set(korean, medicine.displayName);
    }
    for (const herb of herbs) {
      const english = localizeHerbNameFromDictionary(
        herb.name,
        "en-US"
      );
      const korean = localizeHerbNameFromDictionary(
        herb.name,
        "ko-KR"
      );
      if (english) map.set(english, herb.name);
      if (korean) map.set(korean, herb.name);
    }
    currentNames.forEach((name, index) => {
      const display = localizedCurrentNames.values[index];
      if (display) map.set(display, name);
    });
    photoNames.forEach((name, index) => {
      const display = localizedPhotoNames.values[index];
      if (display) map.set(display, name);
    });
    return map;
  }, [
    currentNames,
    localizedCurrentNames.values,
    localizedPhotoNames.values,
    photoNames
  ]);
  const names = useMemo(() => {
    const rawManual = manualText
      .split(/\r?\n|[；;，,]/)
      .map((item) => item.trim())
      .filter(Boolean)
      .map((item) => reverseNameMap.get(item) || item);
    const rawPhoto = photoNames.map(
      (name) => reverseNameMap.get(name) || name
    );
    return [...rawManual, ...rawPhoto].filter(
      (name, index, list) => list.indexOf(name) === index
    );
  }, [manualText, photoNames, reverseNameMap]);
  const result = useMemo(() => reconcileMedicationList(names), [names]);
  const translationLayout = useMemo(() => {
    const texts: string[] = [];
    const entryLabelStart = texts.length;
    texts.push(...result.entries.map((entry) => entry.label));
    const entryDetailStart = texts.length;
    texts.push(...result.entries.map((entry) => entry.detail));
    const warningStart = texts.length;
    texts.push(
      ...result.warnings.flatMap((warning) => [
        warning.title,
        warning.detail,
        warning.action
      ])
    );
    const spacingStart = texts.length;
    texts.push(...result.spacing);
    const unresolvedStart = texts.length;
    texts.push(...result.unresolved);
    return {
      texts,
      entryLabelStart,
      entryDetailStart,
      warningStart,
      spacingStart,
      unresolvedStart
    };
  }, [result]);
  const localized = useLocalizedTexts(
    translationLayout.texts,
    getAppLocale(),
    "content"
  );
  const translatedText = (index: number) =>
    localized.values[index] ?? "";

  async function processPhoto(imageDataUrl: string) {
    setImages((current) => [...current, imageDataUrl].slice(-5));
    setBusy(true);
    setSuccessNotice("");
    setNotice(tr("正在识别照片中的多个药品…"));
    try {
      const visionPromise = requestVisionIdentification(
        imageDataUrl,
        "auto",
        50000
      ).catch(() => null);
      let ocrNames: string[] = [];
      try {
        const ocr = await recognizeMedicineImage(imageDataUrl);
        ocrNames = [
          ...extractRecognizedMedicineNames(ocr.rawText),
          ...findHerbsInText(ocr.rawText).map((herb) => herb.name)
        ];
      } catch {
        // Vision candidates can still complete the reconciliation.
      }
      const vision = await visionPromise;
      const recognized = deduplicateMedicineNames(
        [
          ...getVisionMedicineNames(vision),
          ...ocrNames
        ]
      );
      if (recognized.length) {
        setPhotoNames((current) =>
          deduplicateMedicineNames([
            ...current,
            ...recognized
          ])
        );
        setNotice("");
        setSuccessNotice(
          tr(
            "已从照片加入 {count} 个药品候选，并完成目录纠错；请核对名称后再看结果。",
            { count: recognized.length }
          )
        );
      } else {
        setSuccessNotice("");
        setNotice(
          tr(
            "照片中没有得到可靠的药名。请拍清正面药名和规格，或从清单中手动补充。"
          )
        );
      }
    } catch {
      setSuccessNotice("");
      setNotice(
        tr("照片识别未完成，可以继续手动输入药名。")
      );
    } finally {
      setBusy(false);
    }
  }

  const print = () => {
    document.body.classList.add("printing-reconciliation");
    window.print();
    window.setTimeout(
      () => document.body.classList.remove("printing-reconciliation"),
      500
    );
  };

  return (
    <div className="page reconciliation-page">
      <DiscoveryNav />
      <button
        className="btn btn-ghost page-back"
        type="button"
        onClick={() =>
          navigate(
            role === "family"
              ? "/family"
              : "/medications"
          )
        }
      >
        <ArrowLeft size={19} aria-hidden="true" />
        {tr(
          role === "family"
            ? "返回家人概览"
            : "返回用药清单"
        )}
      </button>
      <header className="page-header">
        <div>
          <p className="eyebrow">多药对账 · 当前完整用药清单</p>
          <h1 className="page-title">一次核对所有在用的药</h1>
          <p className="page-description">
            把处方药、非处方药、中药材和保健品放在一起核查，重点发现相同成分、同类药重复、已知相互作用和需要错开服用的药。
          </p>
        </div>
        <ClipboardList size={32} color="var(--primary)" aria-hidden="true" />
      </header>

      <div className="reconciliation-input-grid">
        <section className="card card-pad">
          <div className="section-heading">
            <div>
              <h2>输入或拍照添加</h2>
              <p>每行写一种药；可逐张拍照或从相册添加，最多保留最近 5 张照片。</p>
            </div>
            <Camera size={23} color="var(--primary)" aria-hidden="true" />
          </div>
          <textarea
            className="textarea reconciliation-textarea"
            value={manualText}
            placeholder={examplePlaceholder}
            onChange={(event) => setManualText(event.target.value)}
            aria-label={tr("输入多种药品、中药材或保健品名称")}
          />
          <div className="header-actions" style={{ marginTop: 12 }}>
            <button
              className="btn btn-primary btn-large"
              type="button"
              disabled={busy}
              onClick={() => setCameraOpen(true)}
            >
              {busy ? <LoaderCircle size={20} className="spin" /> : <Camera size={20} />}
              拍照添加多种药
            </button>
          </div>
          {successNotice ? (
            <div className="notice" style={{ marginTop: 12 }} role="status">
              {successNotice}
            </div>
          ) : null}
          {notice ? <div className="notice" style={{ marginTop: 12 }}>{notice}</div> : null}
          {images.length ? (
            <div className="reconciliation-images">
              {images.map((image, index) => (
                <img key={`${image.slice(-20)}-${index}`} src={image} alt={`多药对账照片 ${index + 1}`} />
              ))}
            </div>
          ) : null}
          {photoNames.length ? (
            <div className="chip-row" style={{ marginTop: 12 }}>
          {photoNames.map((name, index) => (
                <button
                  type="button"
                  className="chip"
                  key={name}
                  onClick={() =>
                    setPhotoNames((current) =>
                      current.filter((item) => item !== name)
                    )
                  }
                >
                  {getAppLocale() === "zh-CN"
                    ? name
                    : localizedPhotoNames.values[index] || "…"}
                  <Trash2 size={13} aria-hidden="true" />
                </button>
              ))}
            </div>
          ) : null}
        </section>

        <section className="card card-pad">
          <div className="section-heading">
            <div>
              <h2>本页怎么判断</h2>
              <p>先匹配药名与剂型，再进行联合核对。</p>
            </div>
            <CheckCircle2 size={23} color="var(--primary)" aria-hidden="true" />
          </div>
          <ul className="knowledge-list">
            <li>同一种有效成分的片剂、胶囊或颗粒可能重复。</li>
            <li>同类药不一定都能互相替代，需让医生或药师核对。</li>
            <li>中药和保健品也必须加入，不能只核对西药。</li>
            <li>任何未匹配名称都会明确列出，不猜测成分。</li>
          </ul>
        </section>
      </div>

      <section className="card card-pad reconciliation-report" style={{ marginTop: 16 }}>
        <div className="section-heading">
          <div>
            <p className="eyebrow">自动生成</p>
            <h2>当前完整用药清单</h2>
            <p>
              {tr(
                "共 {entries} 项，发现 {warnings} 条需要核对的问题。",
                {
                  entries: result.entries.length,
                  warnings: result.warnings.length
                }
              )}
            </p>
          </div>
          <button className="btn" type="button" onClick={print}>
            <Printer size={19} aria-hidden="true" />
            打印或保存为文件
          </button>
        </div>

        {localized.loading ? (
          <div className="notice" style={{ marginTop: 14 }}>
            <LoaderCircle size={20} className="spin" aria-hidden="true" />
            {tr("正在转换多药对账内容…")}
          </div>
        ) : localized.failed ? (
          <div className="notice warm" style={{ marginTop: 14 }}>
            {tr("多药对账内容翻译暂不可用，请稍后重试。")}
          </div>
        ) : (
        <>
        <div className="reconciliation-list">
          {result.entries.map((entry, index) => (
            <div className="reconciliation-item" key={`${entry.rawName}-${index}`}>
              <span className={`risk-badge risk-${entry.kind === "unknown" ? "unknown" : "low"}`}>
                {entry.kind === "medicine"
                  ? tr("药品")
                  : entry.kind === "herb"
                    ? tr("中药材")
                    : entry.kind === "supplement"
                      ? tr(entry.supplement?.kind || "保健品")
                      : tr("待核对")}
              </span>
              <span>
                <strong>
                  {translatedText(
                    translationLayout.entryLabelStart + index
                  )}
                </strong>
                <small>
                  {translatedText(
                    translationLayout.entryDetailStart + index
                  )}
                </small>
              </span>
              {entry.kind === "unknown" ? (
                <ShieldAlert size={20} color="var(--amber)" aria-hidden="true" />
              ) : null}
            </div>
          ))}
          {!result.entries.length ? (
            <p className="field-hint">输入至少一种药物后会显示完整清单。</p>
          ) : null}
        </div>

        {result.warnings.length ? (
          <div className="reconciliation-warnings">
            {result.warnings.map((warning, index) => (
              <article className={`risk-card ${warning.level}`} key={`${warning.title}-${warning.detail}`}>
                <h3>
                  {translatedText(
                    translationLayout.warningStart + index * 3
                  )}
                </h3>
                <p>
                  {translatedText(
                    translationLayout.warningStart + index * 3 + 1
                  )}
                </p>
                <p>
                  <strong>{tr("怎么做：")}</strong>
                  {translatedText(
                    translationLayout.warningStart + index * 3 + 2
                  )}
                </p>
              </article>
            ))}
          </div>
        ) : names.length ? (
          <div className="notice" style={{ marginTop: 14 }}>
            当前安全规则未发现重复成分、同类重复或已知相互作用。这不代表绝对安全，中药、保健品和未收录药物仍需专业核对。
          </div>
        ) : null}

        {result.spacing.length ? (
          <section style={{ marginTop: 16 }}>
            <h3>需要错开服用的药</h3>
            <ul className="knowledge-list warning-list">
              {result.spacing.map((item, index) => (
                <li key={item}>
                  {translatedText(
                    translationLayout.spacingStart + index
                  )}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        {result.unresolved.length ? (
          <div className="notice warm" style={{ marginTop: 14 }}>
            <ShieldAlert size={20} aria-hidden="true" />
            {tr("以下名称未完全匹配，未计入相互作用结论：")}
            {result.unresolved
              .map((_, index) =>
                translatedText(
                  translationLayout.unresolvedStart + index
                )
              )
              .filter(Boolean)
              .join(listSeparator())}
            {tr("。请核对通用名或补充药盒照片。")}
          </div>
        ) : null}
        </>
        )}
      </section>

      <CameraCaptureModal
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCapture={(imageDataUrl) => {
          setCameraOpen(false);
          void processPhoto(imageDataUrl);
        }}
      />
    </div>
  );
}
