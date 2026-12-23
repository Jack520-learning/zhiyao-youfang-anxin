import {
  CheckCircle2,
  LoaderCircle,
  MessageSquareWarning,
  Send
} from "lucide-react";
import { useState } from "react";
import { useLocation } from "react-router-dom";
import {
  submitUserFeedback,
  type FeedbackCategory
} from "../lib/accountApi";
import { tr } from "../lib/i18n";
import { useAppStore } from "../store/useAppStore";
import { toChineseErrorMessage } from "../lib/userMessage";
import { useAutoDismissValue } from "../lib/useAutoDismissValue";

const categories: Array<{
  value: FeedbackCategory;
  label: string;
}> = [
  { value: "content", label: "药品或药材内容" },
  { value: "ocr", label: "拍照或手写识别" },
  { value: "reminder", label: "提醒或日期时间" },
  { value: "sync", label: "账号或同步" },
  { value: "voice", label: "语音输入或朗读" },
  { value: "other", label: "其他问题" }
];

export function FeedbackForm() {
  const location = useLocation();
  const role = useAppStore((state) => state.role);
  const familyCode = useAppStore((state) => state.familyCode);
  const [category, setCategory] =
    useState<FeedbackCategory>("content");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useAutoDismissValue(
    false,
    (value) => !value
  );
  const [error, setError] = useState("");
  if (role === "admin") return null;
  const feedbackRole = role === "family" ? "family" : "elder";

  async function submit() {
    if (message.trim().length < 2) return;
    setBusy(true);
    setError("");
    setSent(false);
    try {
      await submitUserFeedback({
        familyCode,
        role: feedbackRole,
        page: location.pathname,
        category,
        message: message.trim()
      });
      setMessage("");
      setSent(true);
    } catch (submitError) {
      setError(
        toChineseErrorMessage(
          submitError,
          "反馈提交失败，请稍后重试。"
        )
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="card card-pad feedback-form-card">
      <summary>
        <MessageSquareWarning size={21} aria-hidden="true" />
        <span>
          <strong>{tr("问题反馈")}</strong>
          <small>{tr("发现内容错误或功能异常时告诉我们")}</small>
        </span>
      </summary>
      <div className="feedback-form-body">
        <div className="feedback-category-grid">
          {categories.map((item) => (
            <button
              type="button"
              className={category === item.value ? "active" : ""}
              aria-pressed={category === item.value}
              key={item.value}
              onClick={() => setCategory(item.value)}
            >
              {tr(item.label)}
            </button>
          ))}
        </div>
        <label className="field">
          <span className="field-label">
            {tr("请描述发生了什么")}
          </span>
          <textarea
            className="input"
            rows={4}
            maxLength={1000}
            value={message}
            placeholder={tr(
              "请不要填写与问题无关的完整病历或隐私信息。"
            )}
            onChange={(event) => setMessage(event.target.value)}
          />
        </label>
        <button
          type="button"
          className="btn btn-primary"
          disabled={busy || message.trim().length < 2}
          onClick={() => void submit()}
        >
          {busy ? (
            <LoaderCircle
              size={18}
              className="spin"
              aria-hidden="true"
            />
          ) : sent ? (
            <CheckCircle2 size={18} aria-hidden="true" />
          ) : (
            <Send size={18} aria-hidden="true" />
          )}
          {busy
            ? tr("正在提交…")
            : sent
              ? tr("反馈已提交")
              : tr("提交问题反馈")}
        </button>
        {sent ? (
          <div className="notice" role="status">
            <CheckCircle2 size={19} aria-hidden="true" />
            {tr("反馈已进入后台处理队列。")}
          </div>
        ) : null}
        {error ? (
          <div className="notice warm" role="alert">
            {error}
          </div>
        ) : null}
      </div>
    </details>
  );
}
