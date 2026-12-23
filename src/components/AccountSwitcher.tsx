import {
  ArrowLeftRight,
  Eye,
  EyeOff,
  KeyRound,
  LoaderCircle,
  LogIn,
  Pencil,
  Trash2,
  X
} from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { unsubscribeFromPush } from "../lib/cloud";
import {
  decryptPassword,
  encryptPassword
} from "../lib/auth";
import { updateServerAccount } from "../lib/accountApi";
import { useAppStore } from "../store/useAppStore";
import { getAppLocale, tr } from "../lib/i18n";
import { toChineseErrorMessage } from "../lib/userMessage";
import {
  accountsShareHousehold,
  getHouseholdCode
} from "../lib/workspaces";
import { useLocalizedPersonNames } from "../lib/nameLocalization";
import { useDialogFocus } from "../lib/useDialogFocus";
import { useAutoDismissValue } from "../lib/useAutoDismissValue";
import type { LocalAccount, UserRole } from "../types";

export function AccountSwitcher({
  open,
  onClose
}: {
  open: boolean;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const accounts = useAppStore((state) => state.accounts);
  const sessionAccountId = useAppStore(
    (state) => state.sessionAccountId
  );
  const verifyAccountPassword = useAppStore(
    (state) => state.verifyAccountPassword
  );
  const deleteLinkedAccount = useAppStore(
    (state) => state.deleteLinkedAccount
  );
  const logoutAccount = useAppStore(
    (state) => state.logoutAccount
  );

  const [notice, setNotice] = useAutoDismissValue(
    "",
    (value) => !value.trim()
  );
  const [revealAccountId, setRevealAccountId] =
    useState<string>();
  const [revealedPassword, setRevealedPassword] =
    useState("");
  const [revealing, setRevealing] = useState(false);
  const [setupPasswordAccountId, setSetupPasswordAccountId] =
    useState<string>();
  const [setupPasswordValue, setSetupPasswordValue] =
    useState("");
  const [setupPasswordError, setSetupPasswordError] =
    useState("");
  const [settingUpPassword, setSettingUpPassword] =
    useState(false);
  const [editTarget, setEditTarget] =
    useState<LocalAccount>();
  const [editUsername, setEditUsername] = useState("");
  const [editDisplayName, setEditDisplayName] =
    useState("");
  const [editCurrentPassword, setEditCurrentPassword] =
    useState("");
  const [editNewPassword, setEditNewPassword] =
    useState("");
  const [editConfirmPassword, setEditConfirmPassword] =
    useState("");
  const [editError, setEditError] = useState("");
  const [editing, setEditing] = useState(false);
  const [deleteTarget, setDeleteTarget] =
    useState<LocalAccount>();
  const [deletePassword, setDeletePassword] = useState("");
  const [showDeletePassword, setShowDeletePassword] =
    useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [deleting, setDeleting] = useState(false);

  const currentAccount = accounts.find(
    (account) => account.id === sessionAccountId
  );
  const dialogRef = useDialogFocus<HTMLElement>(
    open && Boolean(currentAccount),
    closeSwitcher
  );
  const householdCode = currentAccount
    ? getHouseholdCode(currentAccount)
    : "";
  const activeDataCode = (
    currentAccount?.familyCode || ""
  )
    .trim()
    .toUpperCase();
  const switchableAccounts =
    currentAccount && currentAccount.role !== "admin"
      ? accounts.filter((account) => {
          if (account.role === "admin") return false;
          if (
            account.id !== currentAccount.id &&
            !account.serverAccountId
          ) {
            return false;
          }
          return (
            account.id === currentAccount.id ||
            accountsShareHousehold(currentAccount, account)
          );
        })
      : [];
  const localizedNames = useLocalizedPersonNames(
    switchableAccounts.map(
      (account) => account.displayName || account.username
    )
  );

  function resetTransientState() {
    setNotice("");
    setRevealAccountId(undefined);
    setRevealedPassword("");
    setRevealing(false);
    setSetupPasswordAccountId(undefined);
    setSetupPasswordValue("");
    setSetupPasswordError("");
    setSettingUpPassword(false);
    setEditTarget(undefined);
    setEditUsername("");
    setEditDisplayName("");
    setEditCurrentPassword("");
    setEditNewPassword("");
    setEditConfirmPassword("");
    setEditError("");
    setEditing(false);
    setDeleteTarget(undefined);
    setDeletePassword("");
    setShowDeletePassword(false);
    setDeleteError("");
    setDeleting(false);
  }

  useEffect(() => {
    if (!open) resetTransientState();
  }, [open]);

  if (!open || !currentAccount) return null;
  const signedInAccount = currentAccount;

  const displayAccountName = (account: LocalAccount) => {
    if (getAppLocale() === "zh-CN") {
      return account.displayName || account.username;
    }
    const index = switchableAccounts.findIndex(
      (item) => item.id === account.id
    );
    return (
      localizedNames.values[index] ||
      account.displayName ||
      account.username
    );
  };

  const groups: Array<{
    role: Exclude<UserRole, "admin">;
    title: string;
    accounts: LocalAccount[];
  }> = [
    {
      role: "elder",
      title: "老人端",
      accounts: switchableAccounts.filter(
        (account) => account.role === "elder"
      )
    },
    {
      role: "family",
      title: "家属端",
      accounts: switchableAccounts.filter(
        (account) => account.role === "family"
      )
    }
  ];

  async function completeSwitch(account: LocalAccount) {
    onClose();
    navigate(account.role === "family" ? "/family" : "/");
  }

  function startEdit(account: LocalAccount) {
    if (account.id !== signedInAccount.id) {
      setNotice(tr("只能编辑当前登录账号的信息。"));
      return;
    }
    setEditTarget(account);
    setEditUsername(account.username);
    setEditDisplayName(displayAccountName(account));
    setEditCurrentPassword("");
    setEditNewPassword("");
    setEditConfirmPassword("");
    setEditError("");
    setRevealAccountId(undefined);
    setSetupPasswordAccountId(undefined);
    setDeleteTarget(undefined);
    setNotice("");
  }

  async function confirmEdit() {
    if (!editTarget) return;
    if (editTarget.id !== signedInAccount.id) {
      setEditError(tr("只能编辑当前登录账号的信息。"));
      return;
    }
    setEditing(true);
    setEditError("");
    try {
      if (!editCurrentPassword) {
        setEditError("请输入该账号的当前密码");
        return;
      }
      const finalUsername = editUsername.trim();
      const finalDisplayName = editDisplayName.trim();
      const changedUsername =
        Boolean(finalUsername) &&
        finalUsername !== editTarget.username;
      const changedDisplayName =
        Boolean(finalDisplayName) &&
        finalDisplayName !==
          (editTarget.displayName || editTarget.username);
      const changedPassword = editNewPassword.trim();
      if (
        !changedUsername &&
        !changedDisplayName &&
        !changedPassword
      ) {
        setEditError(
          "至少修改用户名、显示名或密码一项"
        );
        return;
      }
      if (
        changedUsername &&
        !/^[a-zA-Z0-9_\u4e00-\u9fa5]{3,24}$/u.test(
          finalUsername
        )
      ) {
        setEditError(
          "账号需为 3 到 24 位中文、字母、数字或下划线"
        );
        return;
      }
      if (changedPassword) {
        if (changedPassword.length < 6) {
          setEditError("新密码至少需要 6 位");
          return;
        }
        if (
          changedPassword !== editConfirmPassword.trim()
        ) {
          setEditError("两次输入的新密码不一致");
          return;
        }
        if (changedPassword === editCurrentPassword) {
          setEditError("新密码不能和当前密码相同");
          return;
        }
      }
      const currentValid =
        await verifyAccountPassword(
          editTarget.id,
          editCurrentPassword
        );
      if (!currentValid) {
        setEditError("当前密码不正确");
        return;
      }
      if (editTarget.serverAccountId) {
        if (!editTarget.sessionToken) {
          setEditError("账号会话已失效，请重新登录后再修改");
          return;
        }
        await updateServerAccount({
          token: editTarget.sessionToken,
          accountId: editTarget.serverAccountId,
          currentPassword: editCurrentPassword,
          ...(changedUsername
            ? { newUsername: finalUsername }
            : {}),
          ...(changedPassword
            ? { newPassword: changedPassword }
            : {}),
          ...(changedDisplayName
            ? { displayName: finalDisplayName }
            : {})
        });
      }
      const newEncryptedPassword = changedPassword
        ? await encryptPassword(
            changedPassword,
            changedUsername
              ? finalUsername
              : editTarget.username
          )
        : undefined;
      const updatedUsername = changedUsername
        ? finalUsername
        : editTarget.username;
      const updatedDisplayName = changedDisplayName
        ? finalDisplayName
        : editTarget.displayName;
      useAppStore.setState((state) => ({
        accounts: state.accounts.map((item) =>
          item.id === editTarget.id
            ? {
                ...item,
                username: updatedUsername,
                displayName: updatedDisplayName,
                ...(newEncryptedPassword
                  ? {
                      encryptedPassword:
                        newEncryptedPassword
                    }
                  : {})
              }
            : item
        ),
        ...(changedDisplayName &&
        state.sessionAccountId === editTarget.id
          ? {
              profile: {
                ...state.profile,
                name: updatedDisplayName
              }
            }
          : {})
      }));
      setEditTarget(undefined);
      setEditCurrentPassword("");
      setEditNewPassword("");
      setEditConfirmPassword("");
      setNotice("账号信息已更新");
    } catch (error) {
      setEditError(
        toChineseErrorMessage(
          error,
          "账号信息更新失败，请稍后重试。"
        )
      );
    } finally {
      setEditing(false);
    }
  }

  async function toggleRevealPassword(account: LocalAccount) {
    if (account.id !== signedInAccount.id) {
      setNotice("只能查看当前登录账号的密码");
      return;
    }
    if (revealAccountId === account.id) {
      setRevealAccountId(undefined);
      setRevealedPassword("");
      return;
    }
    setRevealing(true);
    setNotice("");
    try {
      if (account.encryptedPassword) {
        setRevealedPassword(
          await decryptPassword(
            account.encryptedPassword,
            account.username
          )
        );
        setRevealAccountId(account.id);
      } else {
        setSetupPasswordAccountId(account.id);
        setSetupPasswordValue("");
        setSetupPasswordError("");
      }
    } catch (error) {
      setNotice(
        toChineseErrorMessage(
          error,
          "暂时无法查看密码，请重试。"
        )
      );
    } finally {
      setRevealing(false);
    }
  }

  async function confirmSetupPassword(account: LocalAccount) {
    if (account.id !== signedInAccount.id) {
      setSetupPasswordError(
        "只能查看当前登录账号的密码"
      );
      return;
    }
    if (!setupPasswordValue) {
      setSetupPasswordError("请输入该账号的密码");
      return;
    }
    setSettingUpPassword(true);
    setSetupPasswordError("");
    try {
      const valid = await verifyAccountPassword(
        account.id,
        setupPasswordValue
      );
      if (!valid) {
        setSetupPasswordError("密码不正确");
        return;
      }
      const encrypted = await encryptPassword(
        setupPasswordValue,
        account.username
      );
      useAppStore.setState((state) => ({
        accounts: state.accounts.map((item) =>
          item.id === account.id
            ? { ...item, encryptedPassword: encrypted }
            : item
        )
      }));
      setRevealedPassword(setupPasswordValue);
      setRevealAccountId(account.id);
      setSetupPasswordAccountId(undefined);
      setSetupPasswordValue("");
    } catch (error) {
      setSetupPasswordError(
        toChineseErrorMessage(
          error,
          "密码验证失败，请稍后重试。"
        )
      );
    } finally {
      setSettingUpPassword(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    if (deleteTarget.id !== signedInAccount.id) {
      setDeleteError("只能删除当前登录账号");
      return;
    }
    if (!deletePassword) {
      setDeleteError("请输入当前账号密码");
      return;
    }
    setDeleting(true);
    setDeleteError("");
    try {
      const valid = await verifyAccountPassword(
        deleteTarget.id,
        deletePassword
      );
      if (!valid) {
        setDeleteError("密码不正确，账号尚未删除");
        return;
      }
      await unsubscribeFromPush(
        activeDataCode,
        signedInAccount.sessionToken
      ).catch(() => undefined);
      const result = await deleteLinkedAccount(
        deleteTarget.id,
        deletePassword
      );
      if (!result.ok) {
        setDeleteError(
          toChineseErrorMessage(
            result.error,
            "账号删除失败"
          )
        );
        return;
      }
      resetTransientState();
      onClose();
      navigate("/");
    } catch (error) {
      setDeleteError(
        toChineseErrorMessage(
          error,
          "账号删除失败，请检查连接后重试。"
        )
      );
    } finally {
      setDeleting(false);
    }
  }

  function closeSwitcher() {
    resetTransientState();
    onClose();
  }

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={closeSwitcher}
    >
      <section
        ref={dialogRef}
        className="modal account-switcher"
        role="dialog"
        aria-modal="true"
        aria-labelledby="account-switcher-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          className="icon-btn"
          aria-label={tr("关闭账号切换")}
          style={{ float: "right" }}
          onClick={closeSwitcher}
        >
          <X size={22} />
        </button>
        <h2 id="account-switcher-title">切换账号</h2>
        <div className="account-switch-family-badge">
          <span>{tr("当前家庭连接码")}</span>
          <strong>{householdCode || tr("未绑定")}</strong>
        </div>
        <div className="account-switch-columns">
          {groups.map((group) => (
            <section
              className="account-switch-column"
              key={group.role}
            >
              <h3>
                {tr(group.title)}
                <span>{group.accounts.length}</span>
              </h3>
              <div className="account-switch-list">
                {group.accounts.length ? (
                  group.accounts.map((account) => {
                    const active =
                      account.id === signedInAccount.id;
                    const isRevealed =
                      revealAccountId === account.id;
                    const isSetup =
                      setupPasswordAccountId === account.id;
                    const isEdit =
                      editTarget?.id === account.id;
                    const editLabel = active
                      ? tr("编辑账号：{name}", {
                          name: displayAccountName(account)
                        })
                      : tr("仅当前登录账号可编辑账号信息");
                    const revealLabel = active
                      ? isRevealed
                        ? tr("隐藏密码")
                        : tr("查看密码")
                      : tr("仅当前登录账号可查看密码");
                    const deleteLabel = active
                      ? tr("删除账号：{name}", {
                          name: displayAccountName(account)
                        })
                      : tr("仅当前登录账号可删除账号");
                    const switchLabel = active
                      ? tr("当前登录账号")
                      : tr(
                          "不能直接切换到其他账号，请先退出当前账号再登录"
                        );
                    return (
                      <div key={account.id}>
                        <div
                          className={`account-switch-row ${
                            active ? "active" : ""
                          }`}
                        >
                          <button
                            type="button"
                            className="account-switch-main"
                            disabled={!active}
                            title={switchLabel}
                            aria-label={switchLabel}
                            onClick={() => {
                              if (active) {
                                void completeSwitch(
                                  account
                                );
                              }
                            }}
                            aria-current={
                              active ? "true" : undefined
                            }
                          >
                            <span>
                              <strong>
                                {displayAccountName(account)}
                              </strong>
                              <small>
                                {account.username} ·{" "}
                                {tr(
                                  account.role === "family"
                                    ? "家属"
                                    : "老人"
                                )}
                                {active
                                  ? ` · ${tr("当前账号")}`
                                  : ""}
                              </small>
                            </span>
                            <ArrowLeftRight
                              size={19}
                              aria-hidden="true"
                            />
                          </button>
                          <button
                            type="button"
                            className="account-delete-button"
                            aria-label={editLabel}
                            title={editLabel}
                            disabled={!active || editing}
                            onClick={() =>
                              startEdit(account)
                            }
                          >
                            <Pencil
                              size={15}
                              aria-hidden="true"
                            />
                          </button>
                          <button
                            type="button"
                            className="account-delete-button"
                            aria-label={revealLabel}
                            title={revealLabel}
                            disabled={
                              !active ||
                              revealing ||
                              settingUpPassword
                            }
                            onClick={() =>
                              void toggleRevealPassword(
                                account
                              )
                            }
                          >
                            {revealing ? (
                              <LoaderCircle
                                size={15}
                                className="spin"
                                aria-hidden="true"
                              />
                            ) : isRevealed ? (
                              <EyeOff
                                size={15}
                                aria-hidden="true"
                              />
                            ) : (
                              <Eye
                                size={15}
                                aria-hidden="true"
                              />
                            )}
                          </button>
                          <button
                            type="button"
                            className="account-delete-button"
                            aria-label={deleteLabel}
                            title={deleteLabel}
                            disabled={!active || deleting}
                            onClick={() => {
                              setDeleteTarget(account);
                              setDeletePassword("");
                              setShowDeletePassword(false);
                              setDeleteError("");
                              setEditTarget(undefined);
                              setNotice("");
                            }}
                          >
                            <Trash2
                              size={15}
                              aria-hidden="true"
                            />
                          </button>
                        </div>
                        {isRevealed && revealedPassword ? (
                          <div className="account-revealed-password">
                            <KeyRound
                              size={12}
                              aria-hidden="true"
                            />
                            <span>{revealedPassword}</span>
                          </div>
                        ) : null}
                        {isSetup ? (
                          <div className="account-inline-editor">
                            <span>
                              {tr(
                                "首次查看需输入密码验证并保存"
                              )}
                            </span>
                            <div>
                              <input
                                className="input"
                                type="password"
                                value={setupPasswordValue}
                                onChange={(event) =>
                                  setSetupPasswordValue(
                                    event.target.value
                                  )
                                }
                                placeholder={tr(
                                  "输入该账号密码"
                                )}
                                autoComplete="current-password"
                              />
                              <button
                                className="btn"
                                type="button"
                                disabled={
                                  settingUpPassword
                                }
                                onClick={() =>
                                  void confirmSetupPassword(
                                    account
                                  )
                                }
                              >
                                {settingUpPassword
                                  ? tr("保存中")
                                  : tr("确认")}
                              </button>
                              <button
                                className="btn"
                                type="button"
                                onClick={() => {
                                  setSetupPasswordAccountId(
                                    undefined
                                  );
                                  setSetupPasswordValue("");
                                  setSetupPasswordError("");
                                }}
                              >
                                {tr("取消")}
                              </button>
                            </div>
                            {setupPasswordError ? (
                              <p
                                className="error"
                                role="alert"
                              >
                                {tr(setupPasswordError)}
                              </p>
                            ) : null}
                          </div>
                        ) : null}
                        {isEdit ? (
                          <div className="account-inline-editor">
                            <h4>
                              {tr("编辑当前登录账号")}
                            </h4>
                            <label>
                              <span>
                                {tr(
                                  "用户名（不可与他人重复）"
                                )}
                              </span>
                              <input
                                className="input"
                                value={editUsername}
                                onChange={(event) =>
                                  setEditUsername(
                                    event.target.value
                                  )
                                }
                                maxLength={24}
                              />
                            </label>
                            <label>
                              <span>{tr("显示名")}</span>
                              <input
                                className="input"
                                value={editDisplayName}
                                onChange={(event) =>
                                  setEditDisplayName(
                                    event.target.value
                                  )
                                }
                                maxLength={30}
                              />
                            </label>
                            <label>
                              <span>
                                {tr("当前密码")} *
                              </span>
                              <input
                                className="input"
                                type="password"
                                value={editCurrentPassword}
                                onChange={(event) =>
                                  setEditCurrentPassword(
                                    event.target.value
                                  )
                                }
                                autoComplete="current-password"
                              />
                            </label>
                            <label>
                              <span>
                                {tr(
                                  "新密码（留空则不修改）"
                                )}
                              </span>
                              <input
                                className="input"
                                type="password"
                                value={editNewPassword}
                                onChange={(event) =>
                                  setEditNewPassword(
                                    event.target.value
                                  )
                                }
                                autoComplete="new-password"
                              />
                            </label>
                            {editNewPassword ? (
                              <label>
                                <span>
                                  {tr("确认新密码")}
                                </span>
                                <input
                                  className="input"
                                  type="password"
                                  value={editConfirmPassword}
                                  onChange={(event) =>
                                    setEditConfirmPassword(
                                      event.target.value
                                    )
                                  }
                                  autoComplete="new-password"
                                />
                              </label>
                            ) : null}
                            {editError ? (
                              <p
                                className="error"
                                role="alert"
                              >
                                {tr(editError)}
                              </p>
                            ) : null}
                            <div className="account-inline-actions">
                              <button
                                className="btn"
                                type="button"
                                disabled={editing}
                                onClick={() => {
                                  setEditTarget(undefined);
                                  setEditError("");
                                }}
                              >
                                {tr("取消")}
                              </button>
                              <button
                                className="btn btn-primary"
                                type="button"
                                disabled={editing}
                                onClick={() =>
                                  void confirmEdit()
                                }
                              >
                                {editing
                                  ? tr("保存中...")
                                  : tr("保存")}
                              </button>
                            </div>
                          </div>
                        ) : null}
                      </div>
                    );
                  })
                ) : (
                  <p className="account-switch-empty">
                    {tr("当前家庭暂无{role}账号", {
                      role: tr(group.title)
                    })}
                  </p>
                )}
              </div>
            </section>
          ))}
        </div>
        {notice ? (
          <div
            className="notice account-delete-notice"
            role="status"
          >
            {tr(notice)}
          </div>
        ) : null}
        {deleteTarget ? (
          <section className="account-delete-panel">
            <div>
              <h3>
                {tr("删除当前登录账号：{name}", {
                  name: displayAccountName(deleteTarget)
                })}
              </h3>
              <p>
                {deleteTarget.role === "elder"
                  ? tr(
                      "该老人的健康资料、用药清单、对话记录和云端摘要会一起删除，其他账号不会受影响。"
                    )
                  : tr(
                      "只删除这个家属账号及其访问关系，不会删除老人档案和其他家属账号。"
                    )}
              </p>
            </div>
            <label className="field">
              <span className="field-label">
                {tr("输入当前账号密码确认")}
              </span>
              <div className="account-password-input">
                <input
                  className="input"
                  type={
                    showDeletePassword
                      ? "text"
                      : "password"
                  }
                  value={deletePassword}
                  onChange={(event) =>
                    setDeletePassword(event.target.value)
                  }
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={
                    showDeletePassword
                      ? tr("隐藏密码")
                      : tr("显示密码")
                  }
                  onClick={() =>
                    setShowDeletePassword(
                      (value) => !value
                    )
                  }
                >
                  {showDeletePassword ? (
                    <EyeOff
                      size={18}
                      aria-hidden="true"
                    />
                  ) : (
                    <Eye
                      size={18}
                      aria-hidden="true"
                    />
                  )}
                </button>
              </div>
            </label>
            {deleteError ? (
              <p className="auth-error" role="alert">
                {tr(deleteError)}
              </p>
            ) : null}
            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-danger"
                disabled={deleting}
                onClick={() => void confirmDelete()}
              >
                {deleting ? (
                  <LoaderCircle
                    size={19}
                    className="spin"
                    aria-hidden="true"
                  />
                ) : (
                  <Trash2
                    size={19}
                    aria-hidden="true"
                  />
                )}
                {deleting
                  ? tr("正在删除")
                  : tr("确认删除账号")}
              </button>
              <button
                className="btn"
                type="button"
                disabled={deleting}
                onClick={() => {
                  setDeleteTarget(undefined);
                  setDeletePassword("");
                  setShowDeletePassword(false);
                  setDeleteError("");
                }}
              >
                {tr("取消")}
              </button>
            </div>
          </section>
        ) : null}
        <button
          type="button"
          className="btn btn-primary"
          style={{ width: "100%", marginTop: 12 }}
          onClick={() => {
            logoutAccount();
            closeSwitcher();
            navigate("/");
          }}
        >
          <LogIn size={19} aria-hidden="true" />
          {tr("登录其他账号")}
        </button>
      </section>
    </div>
  );
}
