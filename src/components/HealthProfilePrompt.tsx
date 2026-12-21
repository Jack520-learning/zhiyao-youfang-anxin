import {
  Camera,
  HeartPulse,
  LoaderCircle,
  UserRound
} from "lucide-react";
import { useState } from "react";
import { useAppStore } from "../store/useAppStore";
import { listSeparator, tr } from "../lib/i18n";
import { canonicalizeHealthTerm } from "../lib/healthTerms";
import { useDialogFocus } from "../lib/useDialogFocus";
import { CameraCaptureModal } from "./CameraCaptureModal";
import { recognizeMedicalRecordImage } from "../lib/ocr";
import {
  mergeCommaList,
  parseMedicalRecord
} from "../lib/medicalRecord";
import { toChineseErrorMessage } from "../lib/userMessage";
import type {
  AlcoholUseStatus,
  ElderSex,
  KidneyFunctionStatus,
  LiverFunctionStatus
} from "../types";

export function HealthProfilePrompt() {
  const role = useAppStore((state) => state.role);
  const profile = useAppStore((state) => state.profile);
  const updateProfile = useAppStore((state) => state.updateProfile);
  const [name, setName] = useState(profile.name);
  const [age, setAge] = useState(
    profile.healthProfileCompleted ? profile.age || "" : ""
  );
  const [conditions, setConditions] = useState(
    profile.healthProfileCompleted
      ? profile.conditions.join(listSeparator())
      : ""
  );
  const [allergies, setAllergies] = useState(
    profile.healthProfileCompleted
      ? profile.allergies.join(listSeparator())
      : ""
  );
  const [sex, setSex] = useState<ElderSex>(
    profile.sex ?? "unknown"
  );
  const [heightCm, setHeightCm] = useState(
    profile.heightCm ? String(profile.heightCm) : ""
  );
  const [weightKg, setWeightKg] = useState(
    profile.weightKg ? String(profile.weightKg) : ""
  );
  const [kidneyFunction, setKidneyFunction] =
    useState<KidneyFunctionStatus>(
      profile.kidneyFunction ?? "unknown"
    );
  const [liverFunction, setLiverFunction] =
    useState<LiverFunctionStatus>(
      profile.liverFunction ?? "unknown"
    );
  const [swallowingDifficulty, setSwallowingDifficulty] =
    useState(
      profile.swallowingDifficulty === true
        ? "yes"
        : profile.swallowingDifficulty === false
          ? "no"
          : ""
    );
  const [alcoholUse, setAlcoholUse] =
    useState<AlcoholUseStatus>(
      profile.alcoholUse ?? "unknown"
    );
  const [medicalRecordSummary, setMedicalRecordSummary] =
    useState(profile.medicalRecordSummary ?? "");
  const [showMore, setShowMore] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [recordBusy, setRecordBusy] = useState(false);
  const [recordProgress, setRecordProgress] = useState("");
  const [error, setError] = useState("");
  const visible =
    role === "elder" &&
    !profile.healthProfileCompleted &&
    !profile.healthProfilePromptSeen;
  const dialogRef = useDialogFocus<HTMLElement>(visible);

  if (!visible) return null;

  async function recognizeRecord(imageDataUrl: string) {
    setCameraOpen(false);
    setRecordBusy(true);
    setRecordProgress("正在准备识别病例图片");
    setError("");
    try {
      const recognized = await recognizeMedicalRecordImage(
        imageDataUrl,
        (_progress, label) => setRecordProgress(label)
      );
      if (!recognized.text.trim()) {
        setError("没有识别到清晰文字，请重新拍摄完整病例");
        return;
      }
      const extracted = parseMedicalRecord(recognized.text);
      if (extracted.name) setName(extracted.name);
      if (extracted.age) setAge(String(extracted.age));
      if (extracted.sex !== "unknown") setSex(extracted.sex);
      if (extracted.heightCm) {
        setHeightCm(String(extracted.heightCm));
      }
      if (extracted.weightKg) {
        setWeightKg(String(extracted.weightKg));
      }
      setConditions((current) =>
        mergeCommaList(current, extracted.conditions)
      );
      setAllergies((current) =>
        mergeCommaList(current, extracted.allergies)
      );
      if (extracted.kidneyFunction !== "unknown") {
        setKidneyFunction(extracted.kidneyFunction);
      }
      if (extracted.liverFunction !== "unknown") {
        setLiverFunction(extracted.liverFunction);
      }
      if (extracted.swallowingDifficulty === true) {
        setSwallowingDifficulty("yes");
      }
      if (extracted.alcoholUse !== "unknown") {
        setAlcoholUse(extracted.alcoholUse);
      }
      if (extracted.summary) {
        setMedicalRecordSummary(extracted.summary);
      }
      setShowMore(true);
    } catch (recordError) {
      setError(
        toChineseErrorMessage(
          recordError,
          "病例识别未完成，请换一张清晰完整的病历或检查单照片。"
        )
      );
    } finally {
      setRecordBusy(false);
      setRecordProgress("");
    }
  }

  function save() {
    const parsedAge = Number(age);
    if (!name.trim()) {
      setError(tr("请填写您的称呼"));
      return;
    }
    if (!Number.isFinite(parsedAge) || parsedAge < 1 || parsedAge > 120) {
      setError(tr("请填写 1 到 120 岁之间的年龄"));
      return;
    }
    const parsedHeight = heightCm ? Number(heightCm) : undefined;
    if (
      parsedHeight !== undefined &&
      (!Number.isFinite(parsedHeight) ||
        parsedHeight < 80 ||
        parsedHeight > 230)
    ) {
      setError(tr("身高需要填写在 80 到 230 厘米之间"));
      return;
    }
    const parsedWeight = weightKg ? Number(weightKg) : undefined;
    if (
      parsedWeight !== undefined &&
      (!Number.isFinite(parsedWeight) ||
        parsedWeight < 15 ||
        parsedWeight > 300)
    ) {
      setError(tr("体重需要填写在 15 到 300 公斤之间"));
      return;
    }
    updateProfile({
      name: name.trim(),
      age: parsedAge,
      healthProfileCompleted: true,
      healthProfilePromptSeen: true,
      conditions: conditions
        .split(/[、,，]/)
        .map((item) => canonicalizeHealthTerm(item))
        .filter(Boolean),
      allergies: allergies
        .split(/[、,，]/)
        .map((item) => canonicalizeHealthTerm(item))
        .filter(Boolean),
      sex,
      heightCm: parsedHeight,
      weightKg: parsedWeight,
      kidneyFunction,
      liverFunction,
      swallowingDifficulty:
        swallowingDifficulty === "yes"
          ? true
          : swallowingDifficulty === "no"
            ? false
            : undefined,
      alcoholUse,
      medicalRecordSummary:
        medicalRecordSummary.trim() || undefined
    });
  }

  return (
    <div className="modal-backdrop health-profile-backdrop">
      <section
        ref={dialogRef}
        className="modal health-profile-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="health-profile-title"
      >
        <span className="auth-brand-mark" style={{ width: 58, height: 58 }}>
          <HeartPulse size={30} aria-hidden="true" />
        </span>
        <p className="eyebrow" style={{ marginTop: 14 }}>
          建立个人档案
        </p>
        <h2 id="health-profile-title">先了解您的身体情况</h2>
        <p>
          这些信息只用于判断用药风险。可以不填疾病和过敏史，后续仍可在“我的”中修改。
        </p>
        <div className="form-grid" style={{ marginTop: 18 }}>
          <label className="field">
            <span className="field-label">称呼 *</span>
            <input
              className="input"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="您希望我们怎么称呼您"
            />
          </label>
          <label className="field">
            <span className="field-label">年龄 *</span>
            <input
              className="input"
              type="number"
              min="1"
              max="120"
              value={age}
              onChange={(event) => setAge(event.target.value)}
              placeholder="例如：68"
            />
          </label>
          <label className="field full">
            <span className="field-label">已有疾病（可选）</span>
            <input
              className="input"
              value={conditions}
              onChange={(event) => setConditions(event.target.value)}
              placeholder="例如：高血压、糖尿病；没有可留空"
            />
          </label>
          <label className="field full">
            <span className="field-label">过敏史（可选）</span>
            <input
              className="input"
              value={allergies}
              onChange={(event) => setAllergies(event.target.value)}
              placeholder="例如：青霉素；没有可留空"
            />
          </label>
          <div className="health-record-tools full">
            <div>
              <strong>拍病例或检查单识别</strong>
              <span>
                可以拍摄病历、出院小结或检查单，自动填写姓名、年龄、疾病和过敏等信息。
              </span>
            </div>
            <button
              className="btn"
              type="button"
              disabled={recordBusy}
              onClick={() => setCameraOpen(true)}
            >
              {recordBusy ? (
                <LoaderCircle
                  size={18}
                  className="spin"
                  aria-hidden="true"
                />
              ) : (
                <Camera size={18} aria-hidden="true" />
              )}
              {recordBusy ? "正在识别病例" : "拍照识别"}
            </button>
          </div>
          {recordBusy ? (
            <p className="field-hint full" role="status">
              {recordProgress || "正在识别病例文字"}
            </p>
          ) : null}
          <label className="field full">
            <span className="field-label">
              病例摘要或其他健康资料（可选）
            </span>
            <textarea
              className="input health-record-textarea"
              value={medicalRecordSummary}
              maxLength={2000}
              placeholder="可以拍照自动识别，也可以填写就诊记录、检查结果等。"
              onChange={(event) =>
                setMedicalRecordSummary(event.target.value)
              }
            />
          </label>
          <div className="field full">
            <button
              className="btn"
              type="button"
              onClick={() => setShowMore((current) => !current)}
            >
              {showMore
                ? "收起更多健康资料"
                : "填写更多健康资料（可不填）"}
            </button>
          </div>
          {showMore ? (
            <>
              <label className="field">
                <span className="field-label">性别</span>
                <select
                  className="input"
                  value={sex}
                  onChange={(event) =>
                    setSex(event.target.value as ElderSex)
                  }
                >
                  <option value="unknown">未填写</option>
                  <option value="female">女</option>
                  <option value="male">男</option>
                </select>
              </label>
              <label className="field">
                <span className="field-label">身高（厘米）</span>
                <input
                  className="input"
                  type="number"
                  value={heightCm}
                  onChange={(event) =>
                    setHeightCm(event.target.value)
                  }
                />
              </label>
              <label className="field">
                <span className="field-label">体重（公斤）</span>
                <input
                  className="input"
                  type="number"
                  value={weightKg}
                  onChange={(event) =>
                    setWeightKg(event.target.value)
                  }
                />
              </label>
              <label className="field">
                <span className="field-label">肾功能</span>
                <select
                  className="input"
                  value={kidneyFunction}
                  onChange={(event) =>
                    setKidneyFunction(
                      event.target.value as KidneyFunctionStatus
                    )
                  }
                >
                  <option value="unknown">未填写</option>
                  <option value="normal">正常</option>
                  <option value="mild">轻度异常</option>
                  <option value="moderate">中度异常</option>
                  <option value="severe">重度异常</option>
                  <option value="dialysis">透析中</option>
                </select>
              </label>
              <label className="field">
                <span className="field-label">肝功能</span>
                <select
                  className="input"
                  value={liverFunction}
                  onChange={(event) =>
                    setLiverFunction(
                      event.target.value as LiverFunctionStatus
                    )
                  }
                >
                  <option value="unknown">未填写</option>
                  <option value="normal">正常</option>
                  <option value="impaired">异常</option>
                </select>
              </label>
              <label className="field">
                <span className="field-label">吞咽情况</span>
                <select
                  className="input"
                  value={swallowingDifficulty}
                  onChange={(event) =>
                    setSwallowingDifficulty(event.target.value)
                  }
                >
                  <option value="">未填写</option>
                  <option value="no">不困难</option>
                  <option value="yes">有困难</option>
                </select>
              </label>
              <label className="field">
                <span className="field-label">饮酒情况</span>
                <select
                  className="input"
                  value={alcoholUse}
                  onChange={(event) =>
                    setAlcoholUse(
                      event.target.value as AlcoholUseStatus
                    )
                  }
                >
                  <option value="unknown">未填写</option>
                  <option value="none">不饮酒</option>
                  <option value="occasional">偶尔饮酒</option>
                  <option value="regular">经常饮酒</option>
                </select>
              </label>
            </>
          ) : null}
        </div>
        {error ? (
          <p className="auth-error" style={{ marginTop: 12 }} role="alert">
            {error}
          </p>
        ) : null}
        <div className="header-actions" style={{ marginTop: 18 }}>
          <button className="btn btn-primary" type="button" onClick={save}>
            <UserRound size={19} aria-hidden="true" />
            保存个人资料
          </button>
          <button
            className="btn"
            type="button"
            onClick={() => {
              updateProfile({ healthProfilePromptSeen: true });
            }}
          >
            稍后填写
          </button>
        </div>
      </section>
      <CameraCaptureModal
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCapture={(imageDataUrl) => {
          void recognizeRecord(imageDataUrl);
        }}
        eyebrow="拍病例或资料识别"
        title="把病历、出院小结或检查单放在画面中间"
        subjectLabel="病例或检查单"
      />
    </div>
  );
}
