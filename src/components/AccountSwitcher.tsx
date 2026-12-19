import {
  ArrowLeftRight,
  LogIn,
  X
} from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAppStore } from "../store/useAppStore";
import { getAppLocale, tr } from "../lib/i18n";
import { getLinkedFamilyCodes } from "../lib/workspaces";
import { useLocalizedPersonNames } from "../lib/nameLocalization";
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
  const switchAccount = useAppStore(
    (state) => state.switchAccount
  );
  const logoutAccount = useAppStore(
    (state) => state.logoutAccount
  );
  const [notice, setNotice] = useState("");
  const currentAccount = accounts.find(
    (account) => account.id === sessionAccountId
  );
  const activeFamilyCode = (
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
            Boolean(
              activeFamilyCode &&
                getLinkedFamilyCodes(account).includes(
                  activeFamilyCode
                )
            )
          );
        })
      : [];
  const localizedNames = useLocalizedPersonNames(
    switchableAccounts.map(
      (account) => account.displayName || account.username
    )
  );

  useEffect(() => {
    if (!open) setNotice("");
  }, [open]);

  if (!open || !currentAccount) return null;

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

  async function switchTo(account: LocalAccount) {
    setNotice("");
    if (account.id !== currentAccount?.id) {
      const result = await switchAccount(account.id);
      if (!result.ok) {
        setNotice(
          result.error || tr("账号切换失败，请稍后重试。")
        );
        return;
      }
    }
    await completeSwitch(account);
  }

  function closeSwitcher() {
    setNotice("");
    onClose();
  }

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={closeSwitcher}
    >
      <section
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
        <p>
          {tr(
            "仅展示当前家庭中已绑定的老人和家属账号，可在这里直接切换；账号资料、密码和删除操作不在这里提供。"
          )}
        </p>
        <div className="account-switch-family-badge">
          <span>{tr("当前家庭连接码")}</span>
          <strong>{activeFamilyCode || tr("未绑定")}</strong>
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
                      account.id === currentAccount.id;
                    return (
                      <button
                        type="button"
                        key={account.id}
                        className={`account-switch-main account-switch-row ${
                          active ? "active" : ""
                        }`}
                        onClick={() => void switchTo(account)}
                        aria-current={active ? "true" : undefined}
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
          <p className="auth-error" role="alert">
            {tr(notice)}
          </p>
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
