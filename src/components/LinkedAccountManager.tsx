import {
  ArrowLeftRight,
  Check,
  KeyRound,
  Plus,
  UsersRound,
  X
} from "lucide-react";
import { FormEvent, useMemo, useState } from "react";
import {
  accountsShareHousehold,
  getHouseholdCode,
  getLinkedFamilyCodes,
  workspaceKey
} from "../lib/workspaces";
import { useAppStore } from "../store/useAppStore";
import type { UserRole } from "../types";
import { getAppLocale, tr } from "../lib/i18n";
import { useLocalizedPersonNames } from "../lib/nameLocalization";
import { toChineseErrorMessage } from "../lib/userMessage";
import { useAutoDismissValue } from "../lib/useAutoDismissValue";

type AddMode = Extract<UserRole, "elder" | "family">;

export function LinkedAccountManager() {
  const accounts = useAppStore((state) => state.accounts);
  const workspaces = useAppStore((state) => state.workspaces);
  const sessionAccountId = useAppStore((state) => state.sessionAccountId);
  const familyCode = useAppStore((state) => state.familyCode);
  const profile = useAppStore((state) => state.profile);
  const createLinkedAccount = useAppStore(
    (state) => state.createLinkedAccount
  );
  const activateFamilyCode = useAppStore(
    (state) => state.activateFamilyCode
  );
  const currentAccount = accounts.find(
    (account) => account.id === sessionAccountId
  );
  const householdCode = currentAccount
    ? getHouseholdCode(currentAccount)
    : "";
  const currentCodes =
    currentAccount?.role === "family"
    ? getLinkedFamilyCodes(currentAccount)
    : [];
  const linkedFamilyAccounts = accounts.filter(
    (account) =>
      account.role === "family" &&
      currentAccount !== undefined &&
      accountsShareHousehold(currentAccount, account)
  );
  const elderProfiles = useMemo(() => {
    if (currentAccount?.role !== "family") return [];
    return currentCodes.map((code) => {
      const elderAccount = accounts.find(
        (account) =>
          account.role === "elder" && account.familyCode === code
      );
      const cached = workspaces[workspaceKey(currentAccount.id, code)];
      const name =
        (code === familyCode ? profile.name : cached?.profile.name) ||
        elderAccount?.displayName ||
      tr("未命名老人");
      return {
        code,
        name,
        username: elderAccount?.username
      };
    });
  }, [
    accounts,
    currentAccount,
    currentCodes,
    familyCode,
    profile.name,
    workspaces
  ]);
  const [addMode, setAddMode] = useState<AddMode | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useAutoDismissValue(
    "",
    (value) => !value.trim()
  );
  const [busy, setBusy] = useState(false);
  const localizedNames = useLocalizedPersonNames([
    ...elderProfiles.map((elder) => elder.name),
    ...linkedFamilyAccounts.map((account) => account.displayName)
  ]);
  const displayElderName = (elder: (typeof elderProfiles)[number]) => {
    if (getAppLocale() === "zh-CN") return elder.name;
    const index = elderProfiles.findIndex(
      (item) => item.code === elder.code
    );
    return localizedNames.values[index] || "…";
  };
  const displayLinkedAccountName = (account: (typeof linkedFamilyAccounts)[number]) => {
    if (getAppLocale() === "zh-CN") return account.displayName;
    const index = linkedFamilyAccounts.findIndex(
      (item) => item.id === account.id
    );
    return (
      localizedNames.values[elderProfiles.length + index] || "…"
    );
  };

  function openForm(mode: AddMode) {
    setAddMode(mode);
    setDisplayName("");
    setUsername("");
    setPassword("");
    setConfirmPassword("");
    setError("");
    setSuccess("");
  }

  function closeForm() {
    setAddMode(null);
    setError("");
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!addMode) return;
    if (password !== confirmPassword) {
      setError(tr("两次输入的密码不一致"));
      return;
    }
    setBusy(true);
    setError("");
    const result = await createLinkedAccount({
      username,
      password,
      displayName,
      role: addMode
    });
    setBusy(false);
    if (!result.ok) {
      setError(
        toChineseErrorMessage(
          result.error,
          "账号添加失败，请重试"
        )
      );
      return;
    }
    setSuccess(
      tr(
        addMode === "family"
          ? "家属账号 {name} 已添加，可以继续添加多个。"
          : "老人档案 {name} 已添加，可在下方切换查看。",
        { name: displayName.trim() || username }
      )
    );
    setAddMode(null);
    setPassword("");
    setConfirmPassword("");
  }

  if (!currentAccount) return null;

  return (
    <details className="card card-pad linked-account-manager">
      <summary>
        <UsersRound size={24} aria-hidden="true" />
        家庭账号
        <span>
          {tr("家属 {count}", { count: linkedFamilyAccounts.length })}
          {currentAccount.role === "family"
            ? ` · ${tr("老人 {count}", { count: elderProfiles.length })}`
            : ""}
        </span>
      </summary>
      <p className="field-hint">
        {tr(
          "当前家庭连接码：{code}。不同老人使用各自独立的用药档案，不会复制或混合药物、风险、对话与过敏信息。",
          { code: householdCode }
        )}
      </p>

      {currentAccount.role === "family" ? (
        <section className="linked-account-section">
          <div className="linked-account-section-head">
            <div>
              <h3>照顾的老人</h3>
              <p>切换后，家属端只显示所选老人的档案。</p>
            </div>
            <span>
              {tr("{count} 个档案", { count: elderProfiles.length })}
            </span>
          </div>
          <div className="linked-elder-list">
            {elderProfiles.map((elder) => {
              const active = elder.code === familyCode;
              return (
                <button
                  type="button"
                  className={active ? "active" : ""}
                  key={elder.code}
                  onClick={() => {
                    if (active) return;
                    const result = activateFamilyCode(elder.code);
                    setSuccess(
                      result.ok
                        ? tr("已切换到 {name} 的档案", {
                            name: displayElderName(elder)
                          })
                        : toChineseErrorMessage(
                            result.error,
                            "切换失败"
                          )
                    );
                  }}
                >
                  <span>
                    <strong>{displayElderName(elder)}</strong>
                    <small>
                      {elder.username ||
                        tr("独立老人健康档案")}
                    </small>
                  </span>
                  {active ? (
                    <Check size={19} aria-hidden="true" />
                  ) : (
                    <ArrowLeftRight size={18} aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>
        </section>
      ) : null}

      <section className="linked-account-section">
        <div className="linked-account-section-head">
          <div>
            <h3>家属账号</h3>
            <p>同一个家庭可以关联多个家属账号。</p>
          </div>
          <span>
            {tr("{count} 个账号", {
              count: linkedFamilyAccounts.length
            })}
          </span>
        </div>
        <div className="linked-family-list">
          {linkedFamilyAccounts.length ? (
            linkedFamilyAccounts.map((account) => (
              <div key={account.id}>
                <span>
                  <strong>
                    {displayLinkedAccountName(account)}
                  </strong>
                  <small>{account.username}</small>
                </span>
                {account.id === sessionAccountId ? <b>当前</b> : null}
              </div>
            ))
          ) : (
            <p className="linked-account-empty">还没有关联家属账号。</p>
          )}
        </div>
      </section>

      {success ? (
        <div className="notice linked-account-success" role="status">
          <Check size={20} aria-hidden="true" />
          {tr(success)}
        </div>
      ) : null}

      <div className="linked-account-actions">
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => openForm("family")}
        >
          <Plus size={19} aria-hidden="true" />
          添加家属账号
        </button>
        {currentAccount.role === "family" ? (
          <button
            type="button"
            className="btn"
            onClick={() => openForm("elder")}
          >
            <Plus size={19} aria-hidden="true" />
            添加老人档案
          </button>
        ) : null}
      </div>

      {addMode ? (
        <form className="linked-account-form" onSubmit={submit}>
          <div className="linked-account-form-head">
            <div>
              <h3>
                {addMode === "family"
                  ? tr("添加家属账号")
                  : tr("添加老人档案")}
              </h3>
              <p>
                {addMode === "family"
                  ? tr("新账号将加入当前家庭 {code}，可查看已授权老人摘要。", {
                      code: householdCode
                    })
                  : tr("新老人将加入当前家庭 {code}，并建立独立健康档案。", {
                      code: householdCode
                    })}
              </p>
            </div>
            <button
              type="button"
              className="icon-btn"
              aria-label={tr("关闭添加账号表单")}
              onClick={closeForm}
            >
              <X size={20} />
            </button>
          </div>
          <div className="form-grid">
            <label className="field">
              <span className="field-label">称呼</span>
              <input
                className="input"
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                placeholder={
                  addMode === "family"
                    ? tr("例如：李女士")
                    : tr("例如：王阿姨")
                }
                required
              />
            </label>
            <label className="field">
              <span className="field-label">登录账号</span>
              <input
                className="input"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                placeholder={tr("3 到 24 位")}
                autoComplete="off"
                required
              />
            </label>
            <label className="field">
              <span className="field-label">初始密码</span>
              <input
                className="input"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder={tr("至少 6 位")}
                autoComplete="new-password"
                minLength={6}
                required
              />
            </label>
            <label className="field">
              <span className="field-label">确认密码</span>
              <input
                className="input"
                type="password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                placeholder={tr("再次输入密码")}
                autoComplete="new-password"
                minLength={6}
                required
              />
            </label>
            <label className="field full">
              <span className="field-label">当前家庭连接码</span>
              <input
                className="input"
                value={householdCode}
                readOnly
              />
              <span className="field-hint">
                {addMode === "family"
                  ? tr("家属账号加入后自动关联当前家庭，并同步所有已授权老人的摘要。")
                  : tr("系统会自动分配独立的老人档案键；其他老人无法查看这份健康数据。")}
              </span>
            </label>
          </div>
          {error ? (
            <p className="auth-error" role="alert">
              {tr(error)}
            </p>
          ) : null}
          <div className="modal-actions">
            <button
              type="submit"
              className="btn btn-primary"
              disabled={busy}
            >
              <KeyRound size={19} aria-hidden="true" />
              {busy ? "正在添加" : "确认添加"}
            </button>
            <button className="btn" type="button" onClick={closeForm}>
              取消
            </button>
          </div>
        </form>
      ) : null}
    </details>
  );
}
