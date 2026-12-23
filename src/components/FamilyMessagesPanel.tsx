import {
  CheckCircle2,
  LoaderCircle,
  MessageCircleHeart,
  PhoneCall,
  RefreshCw,
  Send
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  markFamilyMessagesReadRemote,
  sendElderMessageToFamily,
  sendFamilyAlert,
  sendFamilyMessageToElder
} from "../lib/cloud";
import { isMisroutedAlertReply } from "../lib/familyCare";
import { createId } from "../lib/ids";
import { getAppLocale, tr } from "../lib/i18n";
import { nowIso } from "../lib/time";
import { useAutoDismissValue } from "../lib/useAutoDismissValue";
import { getLinkedFamilyCodes } from "../lib/workspaces";
import { useAppStore } from "../store/useAppStore";
import type {
  EmergencyContact,
  FamilyReply,
  LocalAccount
} from "../types";

const RECENT_MESSAGE_LIMIT = 6;

function messageKindLabel(kind: FamilyReply["kind"]): string {
  if (kind === "callback") return tr("回电请求");
  if (kind === "refill-request") return tr("开药或取药请求");
  return tr("家庭消息");
}

function normalizedContactName(value: string | undefined): string {
  return String(value || "").trim().toLowerCase();
}

function messageTimestamp(value: string): number {
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? timestamp : 0;
}

function accountMatchesContact(
  account: LocalAccount,
  contact: EmergencyContact | undefined
): boolean {
  if (!contact) return false;
  if (
    contact.linkedAccountId &&
    (account.serverAccountId === contact.linkedAccountId ||
      account.id === contact.linkedAccountId)
  ) {
    return true;
  }
  const contactName = normalizedContactName(contact.name);
  const accountName = normalizedContactName(
    account.displayName
  );
  const username = normalizedContactName(account.username);
  return Boolean(
    contactName &&
      (contactName === accountName ||
        contactName === username ||
        accountName.includes(contactName) ||
        contactName.includes(accountName))
  );
}

export function FamilyMessagesPanel() {
  const role = useAppStore((state) => state.role);
  const familyCode = useAppStore((state) => state.familyCode);
  const profile = useAppStore((state) => state.profile);
  const contacts = useAppStore(
    (state) => state.emergencyContacts
  );
  const replies = useAppStore(
    (state) => state.familyReplies ?? []
  );
  const accounts = useAppStore((state) => state.accounts);
  const sessionAccountId = useAppStore(
    (state) => state.sessionAccountId
  );
  const addFamilyReply = useAppStore(
    (state) => state.addFamilyReply
  );
  const addFamilyAlert = useAppStore(
    (state) => state.addFamilyAlert
  );
  const markFamilyRepliesRead = useAppStore(
    (state) => state.markFamilyRepliesRead
  );
  const currentAccount = accounts.find(
    (account) => account.id === sessionAccountId
  );
  const linkedFamilyAccounts = accounts.filter(
    (account) =>
      account.role === "family" &&
      getLinkedFamilyCodes(account).includes(
        familyCode.toUpperCase()
      )
  );
  const explicitFamilyContacts = contacts.filter(
    (contact) => contact.kind === "family" || contact.kind === "caregiver"
  );
  const familyContacts = [
    ...explicitFamilyContacts,
    ...linkedFamilyAccounts
      .filter(
        (account) =>
          !explicitFamilyContacts.some((contact) =>
            accountMatchesContact(account, contact)
          )
      )
      .map((account) => ({
        id: `linked-family:${account.id}`,
        name: account.displayName || account.username,
        relation: "家属",
        phone: "",
        kind: "family" as const,
        linkedAccountId:
          account.serverAccountId || account.id
      }))
  ];
  const [recipientId, setRecipientId] = useState(
    familyContacts[0]?.id || ""
  );
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useAutoDismissValue(
    "",
    (value) => !value.trim()
  );
  const [error, setError] = useState("");
  const [showAllMessages, setShowAllMessages] = useState(false);
  const threadRef = useRef<HTMLDivElement>(null);
  const isElder = role === "elder";
  const selectedContact =
    familyContacts.find((contact) => contact.id === recipientId) ||
    familyContacts[0];
  const sessionToken = currentAccount?.sessionToken || "";
  const selectedContactAccount =
    linkedFamilyAccounts.find((account) =>
      accountMatchesContact(account, selectedContact)
    ) ||
    (linkedFamilyAccounts.length === 1
      ? linkedFamilyAccounts[0]
      : undefined);
  const scopedReplies = replies
    .filter((reply) => !isMisroutedAlertReply(reply))
    .filter((reply) => {
      if (
        role !== "family" ||
        reply.direction !== "elder-to-family" ||
        !reply.recipientAccountId
      ) {
        return true;
      }
      return (
        reply.recipientAccountId ===
        (currentAccount?.serverAccountId ||
          currentAccount?.id)
      );
    })
    .map((message, index) => ({ message, index }))
    .sort((left, right) => {
      const timeDifference =
        messageTimestamp(left.message.createdAt) -
        messageTimestamp(right.message.createdAt);
      return timeDifference || right.index - left.index;
    })
    .map((entry) => entry.message);
  const hiddenMessageCount = Math.max(
    0,
    scopedReplies.length - RECENT_MESSAGE_LIMIT
  );
  const visibleReplies = showAllMessages
    ? scopedReplies
    : scopedReplies.slice(-RECENT_MESSAGE_LIMIT);
  const latestMessageId =
    scopedReplies[scopedReplies.length - 1]?.id || "";

  useEffect(() => {
    if (
      recipientId &&
      familyContacts.some((contact) => contact.id === recipientId)
    ) {
      return;
    }
    setRecipientId(familyContacts[0]?.id || "");
  }, [familyContacts, recipientId]);

  useEffect(() => {
    setShowAllMessages(false);
  }, [familyCode, profile.name, sessionAccountId]);

  useEffect(() => {
    const thread = threadRef.current;
    if (!thread) return;
    thread.scrollTop = thread.scrollHeight;
  }, [
    latestMessageId,
    showAllMessages,
    visibleReplies.length
  ]);

  function sendElderMessage(
    kind: FamilyReply["kind"],
    content: string
  ) {
    if (!selectedContact) {
      setError(tr("还没有可联系的家人，请先让家属添加紧急联系人。"));
      return;
    }
    if (
      sessionToken &&
      !selectedContactAccount
    ) {
      setError(
        tr(
          "这位家人还没有绑定家属账号，暂时不能定向发送。请先在家属端账号管理中完成绑定。"
        )
      );
      return;
    }
    const message = content.trim().slice(0, 500);
    if (!message) return;
    const replyId = createId("family-reply");
    const recipientLabel =
      selectedContact.relation || selectedContact.name;
    const reply = {
      id: replyId,
      message,
      createdAt: nowIso(),
      sentBy: profile.name || tr("老人"),
      direction: "elder-to-family",
      recipientName: recipientLabel,
      recipientAccountId:
        selectedContactAccount?.serverAccountId ||
        selectedContactAccount?.id,
      recipientAccountName: selectedContact.name,
      kind: kind || "message",
      deliveryStatus: sessionToken
        ? ("sending" as const)
        : ("local" as const)
    } as FamilyReply;
    addFamilyReply(reply);
    if (sessionToken) {
      void sendElderMessageToFamily({
        familyCode,
        token: sessionToken,
        id: reply.id,
        senderName: reply.sentBy,
        recipientName: recipientLabel,
        recipientAccountId:
          selectedContactAccount?.serverAccountId ||
          selectedContactAccount?.id,
        recipientAccountName: selectedContact.name,
        message: reply.message,
        kind: reply.kind
      })
        .then((saved) => {
          addFamilyReply({
            ...saved,
            deliveryStatus: "sent"
          });
          setNotice(
            tr(
              "已发送给{recipient}，家属端会实时收到。",
              { recipient: recipientLabel }
            )
          );
        })
        .catch(() => {
          addFamilyReply({
            ...reply,
            deliveryStatus: "failed"
          });
          setError(
            tr(
              "消息已保存在本机，但暂时没有发送到家属端，请稍后重试。"
            )
          );
        });
    }
    if (kind === "callback" || kind === "refill-request") {
      const alert = {
        id: createId("family-request"),
        type:
          kind === "callback"
            ? ("contact" as const)
            : ("request" as const),
        title:
          kind === "callback"
            ? tr("老人请家人尽快回电话")
            : tr("老人请家人协助开药或取药"),
        message: `${profile.name || tr("老人")}给${recipientLabel}发送：${message}`,
        createdAt: nowIso(),
        urgent: kind === "callback",
        referenceId: replyId
      };
      addFamilyAlert(alert);
      void sendFamilyAlert({
        familyCode,
        elderName: profile.name,
        alert,
        token: sessionToken
      }).catch(() => undefined);
    }
    setDraft("");
    setError("");
    setNotice("");
    if (!sessionToken) {
      setNotice(
        tr("消息已保存在本机，登录或联网后再同步。")
      );
    }
  }

  async function sendFamilyReply(content: string) {
    const message = content.trim().slice(0, 500);
    if (!message || busy) return;
    if (!sessionToken) {
      setError(
        tr("当前账号尚未登录，无法发送回复。")
      );
      return;
    }
    const sentBy =
      currentAccount?.displayName || tr("家属");
    const optimistic: FamilyReply = {
      id: createId("family-reply"),
      source: "message-center",
      message,
      createdAt: nowIso(),
      sentBy,
      direction: "family-to-elder",
      recipientName: "老人",
      kind: "message",
      deliveryStatus: "sending"
    };
    addFamilyReply(optimistic);
    setDraft("");
    await deliverFamilyReply(optimistic);
  }

  async function deliverFamilyReply(message: FamilyReply) {
    if (busy) return;
    if (!sessionToken) {
      setError(
        tr("当前账号尚未登录，无法发送回复。")
      );
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    addFamilyReply({
      ...message,
      deliveryStatus: "sending"
    });
    try {
      const reply = await sendFamilyMessageToElder({
        familyCode,
        token: sessionToken,
        id: message.id,
        senderName:
          message.sentBy ||
          currentAccount?.displayName ||
          tr("家属"),
        message: message.message,
        kind: message.kind
      });
      addFamilyReply({
        ...reply,
        deliveryStatus: "sent"
      });
      setNotice(tr("回复已发送到老人端。"));
    } catch {
      addFamilyReply({
        ...message,
        deliveryStatus: "failed"
      });
      setError(
        tr("回复尚未发送，请检查网络后重试。")
      );
    } finally {
      setBusy(false);
    }
  }

  async function retryMessage(message: FamilyReply) {
    if (message.direction === "elder-to-family") {
      await retryElderMessage(message);
      return;
    }
    await deliverFamilyReply(message);
  }

  async function retryElderMessage(message: FamilyReply) {
    if (busy || message.direction !== "elder-to-family") return;
    if (!sessionToken) {
      setError(
        tr("当前账号尚未登录，无法发送回复。")
      );
      return;
    }
    const recipientAccountId =
      message.recipientAccountId ||
      linkedFamilyAccounts.find(
        (account) =>
          account.displayName.trim().toLowerCase() ===
            (message.recipientAccountName || "").trim().toLowerCase() ||
          account.username.trim().toLowerCase() ===
            (message.recipientAccountName || "").trim().toLowerCase()
      )?.serverAccountId ||
      linkedFamilyAccounts.find(
        (account) =>
          account.displayName.trim().toLowerCase() ===
            (message.recipientAccountName || "").trim().toLowerCase() ||
          account.username.trim().toLowerCase() ===
            (message.recipientAccountName || "").trim().toLowerCase()
      )?.id;
    if (!recipientAccountId) {
      setError(
        tr(
          "这位家人还没有绑定家属账号，暂时不能定向发送。请先在家属端账号管理中完成绑定。"
        )
      );
      return;
    }
    setBusy(true);
    setError("");
    addFamilyReply({
      ...message,
      recipientAccountId,
      deliveryStatus: "sending"
    });
    try {
      const saved = await sendElderMessageToFamily({
        familyCode,
        token: sessionToken,
        id: message.id,
        senderName: message.sentBy || profile.name || tr("老人"),
        recipientName:
          message.recipientName ||
          message.recipientAccountName ||
          tr("家属"),
        recipientAccountId,
        recipientAccountName: message.recipientAccountName,
        message: message.message,
        kind: message.kind
      });
      addFamilyReply({
        ...saved,
        deliveryStatus: "sent"
      });
      setNotice(
        tr(
          "已发送给{recipient}，家属端会实时收到。",
          {
            recipient:
              message.recipientName ||
              message.recipientAccountName ||
              tr("家属")
          }
        )
      );
    } catch {
      addFamilyReply({
        ...message,
        recipientAccountId,
        deliveryStatus: "failed"
      });
      setError(
        tr(
          "消息已保存在本机，但暂时没有发送到家属端，请稍后重试。"
        )
      );
    } finally {
      setBusy(false);
    }
  }

  async function markIncomingRead() {
    const incoming = scopedReplies.filter(
      (reply) =>
        !reply.readAt &&
        (isElder
          ? reply.direction !== "elder-to-family"
          : reply.direction === "elder-to-family")
    );
    if (!incoming.length) return;
    const ids = incoming.map((reply) => reply.id);
    if (!isElder) {
      if (!sessionToken) {
        setError(
          tr("当前账号尚未登录，无法同步已读状态。")
        );
        return;
      }
      setBusy(true);
      try {
        await markFamilyMessagesReadRemote(
          familyCode,
          ids,
          sessionToken
        );
      } catch {
        setError(
          tr("已读状态暂时没有同步，请稍后重试。")
        );
        setBusy(false);
        return;
      } finally {
        setBusy(false);
      }
    }
    markFamilyRepliesRead(ids);
    setNotice(
      isElder
        ? tr("已把家属消息标记为已读。")
        : tr("已把老人留言标记为已读，老人端会同步看到。")
    );
  }

  const hasUnread = scopedReplies.some(
    (reply) =>
      !reply.readAt &&
      (isElder
        ? reply.direction !== "elder-to-family"
        : reply.direction === "elder-to-family")
  );

  return (
    <section className="card card-pad family-messages-panel">
      <div className="section-heading">
        <div>
          <h2>{tr("家庭消息")}</h2>
          <p>
            {isElder
              ? tr("给家人留言、请求回电或请家人协助开药取药，消息会实时同步到家属端。")
              : tr("查看老人留言并直接回复，已读状态会同步回老人端。")}
          </p>
        </div>
        <MessageCircleHeart
          size={23}
          color="var(--primary)"
          aria-hidden="true"
        />
      </div>

      {hiddenMessageCount > 0 ? (
        <div className="family-message-history-bar">
          <span>
            {showAllMessages
              ? tr("正在显示全部 {count} 条消息", {
                  count: scopedReplies.length
                })
              : tr("先显示最近 {count} 条消息", {
                  count: Math.min(
                    RECENT_MESSAGE_LIMIT,
                    scopedReplies.length
                  )
                })}
          </span>
          <button
            type="button"
            className="btn family-message-history-toggle"
            aria-expanded={showAllMessages}
            onClick={() =>
              setShowAllMessages((current) => !current)
            }
          >
            {showAllMessages
              ? tr("收起，只看最近 {count} 条", {
                  count: RECENT_MESSAGE_LIMIT
                })
              : tr("展开更早的 {count} 条", {
                  count: hiddenMessageCount
                })}
          </button>
        </div>
      ) : null}

      {visibleReplies.length ? (
        <div
          ref={threadRef}
          className="family-message-thread"
          aria-live="polite"
        >
          {visibleReplies.map((message) => {
            const isElderMessage =
              message.direction === "elder-to-family";
            const outgoing = isElder
              ? isElderMessage
              : !isElderMessage;
            const senderName =
              message.sentBy?.trim() ||
              (isElderMessage
                ? profile.name || tr("老人")
                : tr("家属"));
            const recipientName = isElderMessage
              ? message.recipientAccountName?.trim() ||
                message.recipientName?.trim() ||
                (message.recipientAccountId
                  ? tr("指定家属")
                  : tr("全体家属"))
              : profile.name?.trim() || tr("老人");
            return (
              <article
                className={`family-message-item ${
                  outgoing ? "outgoing" : "incoming"
                }`}
                key={message.id}
              >
                <div className="family-message-meta">
                  <strong>{senderName}</strong>
                  <span className="family-message-sender-role">
                    {isElderMessage ? tr("老人") : tr("家属")}
                  </span>
                  <span className="chip">
                    {messageKindLabel(message.kind)}
                  </span>
                  <time dateTime={message.createdAt}>
                    {new Date(
                      message.createdAt
                    ).toLocaleString(getAppLocale())}
                  </time>
                </div>
                <p>{message.message}</p>
                <div className="family-message-footer">
                  <small>
                    {tr("发给：{name}", {
                      name: recipientName
                    })}
                    {" · "}
                    {message.readAt
                      ? tr("已读")
                      : message.deliveryStatus === "sending"
                        ? tr("正在发送")
                        : message.deliveryStatus === "failed"
                          ? tr("发送失败，仅本机保存")
                          : message.deliveryStatus === "local"
                            ? tr("仅本机保存，等待同步")
                            : tr("已送达，未读")}
                  </small>
                  {outgoing &&
                  (message.deliveryStatus === "failed" ||
                    message.deliveryStatus === "local") ? (
                    <button
                      type="button"
                      className="btn family-message-retry"
                      disabled={busy}
                      onClick={() =>
                        void retryMessage(message)
                      }
                    >
                      <RefreshCw
                        size={14}
                        aria-hidden="true"
                      />
                      {tr("重试发送")}
                    </button>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <p className="field-hint">
          {tr("还没有双方消息，可以直接在下面发送。")}
        </p>
      )}

      {hasUnread ? (
        <div className="header-actions" style={{ marginTop: 12 }}>
          <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={() => void markIncomingRead()}
          >
            <CheckCircle2 size={17} aria-hidden="true" />
            {tr("把收到的消息标为已读")}
          </button>
        </div>
      ) : null}

      <div className="family-message-composer">
        {isElder ? (
          <>
            <label className="field">
              <span className="field-label">
                {tr("发给哪位家人")}
              </span>
              <select
                className="select"
                value={selectedContact?.id || ""}
                onChange={(event) =>
                  setRecipientId(event.target.value)
                }
              >
                {familyContacts.length ? (
                  familyContacts.map((contact) => (
                    <option
                      key={contact.id}
                      value={contact.id}
                    >
                      {contact.relation
                        ? `${contact.relation} · ${contact.name}`
                        : contact.name}
                    </option>
                  ))
                ) : (
                  <option value="">
                    {tr("暂无家属联系人")}
                  </option>
                )}
              </select>
            </label>
            <div className="family-message-quick-actions">
              {selectedContact?.phone.trim() ? (
                <a
                  className="btn btn-primary"
                  href={`tel:${selectedContact.phone}`}
                >
                  <PhoneCall size={17} aria-hidden="true" />
                  {tr("直接拨打{recipient}的电话", {
                    recipient:
                      selectedContact.relation ||
                      selectedContact.name
                  })}
                </a>
              ) : null}
              <button
                type="button"
                className="btn"
                disabled={!selectedContact}
                onClick={() =>
                  sendElderMessage(
                    "callback",
                    tr("请尽快给我回个电话。")
                  )
                }
              >
                <PhoneCall size={17} aria-hidden="true" />
                {tr("请尽快回电话")}
              </button>
              <button
                type="button"
                className="btn"
                disabled={!selectedContact}
                onClick={() =>
                  sendElderMessage(
                    "refill-request",
                    tr("方便时请帮我开药或取药，谢谢。")
                  )
                }
              >
                {tr("请帮我开药或取药")}
              </button>
            </div>
          </>
        ) : null}
        <label className="field">
          <span className="field-label">
            {isElder
              ? tr("直接给家人发消息")
              : tr("回复老人")}
          </span>
          <textarea
            className="input"
            rows={2}
            maxLength={500}
            value={draft}
            placeholder={
              isElder
                ? tr("例如：我下午去复诊，回来再联系。")
                : tr("例如：收到了，我下午过去看您。")
            }
            onChange={(event) =>
              setDraft(event.target.value)
            }
          />
        </label>
        <button
          type="button"
          className="btn btn-primary"
          disabled={
            !draft.trim() ||
            busy ||
            (isElder && !selectedContact)
          }
          onClick={() =>
            isElder
              ? sendElderMessage("message", draft)
              : void sendFamilyReply(draft)
          }
        >
          {busy ? (
            <LoaderCircle
              size={18}
              className="spin"
              aria-hidden="true"
            />
          ) : (
            <Send size={18} aria-hidden="true" />
          )}
          {tr("发送消息")}
        </button>
      </div>

      {notice ? (
        <div className="notice" role="status">
          <CheckCircle2 size={18} aria-hidden="true" />
          {notice}
        </div>
      ) : null}
      {error ? (
        <div className="notice warm" role="alert">
          {error}
        </div>
      ) : null}
    </section>
  );
}
