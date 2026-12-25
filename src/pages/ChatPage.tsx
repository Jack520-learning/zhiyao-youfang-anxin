import {
  ArrowLeft,
  ArrowDown,
  BellOff,
  BellRing,
  BookOpenText,
  Camera,
  ChevronRight,
  ChevronDown,
  Copy,
  ExternalLink,
  FileText,
  FolderPlus,
  LoaderCircle,
  Leaf,
  MessageCircleHeart,
  MessageSquareText,
  Mic,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  Zap
} from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode
} from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { RiskBadge } from "../components/RiskBadge";
import { SourcesBlock } from "../components/SourcesBlock";
import { CameraCaptureModal } from "../components/CameraCaptureModal";
import { VoiceMessagePlayer } from "../components/VoiceMessagePlayer";
import { createId } from "../lib/ids";
import { answerWithRules, checkNewMedication } from "../lib/riskEngine";
import {
  sendElderMessageToFamily,
  sendConcernAlert,
  sendFamilyAlert
} from "../lib/cloud";
import { streamAssistantAnswer } from "../lib/assistantStream";
import {
  isAnswerModeCompliant,
  isQuestionFocusedAnswer,
  isResponseRelevantToQuestion
} from "../lib/assistantAnswer";
import {
  toElderVoice,
  toElderVoiceResponse
} from "../lib/elderVoice";
import {
  catalogResponseFromRuns,
  planAgentTools,
  runAgentPlan,
  safetyResponseFromRuns
} from "../lib/agentTools";
import { createManualDraft, recognizeMedicineImage } from "../lib/ocr";
import {
  answerFromDrugCatalog,
  buildAutomaticMedicineReport,
  currentCatalogCompanionSlugs
} from "../catalog/chatBridge";
import { findBestMedicine } from "../catalog/retrieval";
import { findHerbsInText } from "../catalog/herbs";
import { buildLocalGuidance } from "../catalog/guidance";
import {
  buildDraftsFromVision,
  requestVisionIdentification
} from "../lib/vision";
import {
  getSpeechStatus,
  consumeSpeechFallbackNotice,
  consumeSpeechFallbackVoiceReset,
  preloadSpeech,
  speakText,
  stopSpeaking
} from "../lib/speech";
import { buildFollowUpQuestions } from "../lib/followUpQuestions";
import { useQwenSpeechRecognition } from "../lib/qwenSpeech";
import {
  parseElderPageCommand,
  type ElderPageCommand
} from "../lib/pageCommands";
import {
  describeHighRiskAction,
  parseConfirmationReply,
  parseHighRiskCommand,
  type HighRiskElderAction
} from "../lib/highRiskCommands";
import {
  parseGuidedOperation,
  parseGuidedOperationReply,
  type GuidedOperation
} from "../lib/guidedOperations";
import { parseFamilyMessageOperation } from "../lib/familyCommands";
import { findFamilyAccountForRecipient } from "../lib/familyCare";
import {
  doseReminderAt,
  nowIso,
  getNextDose,
  getTodayDoses,
  formatMessageTime
} from "../lib/time";
import {
  buildDailyConversationResponse,
  buildStandardAssistantResponse,
  canUseCompanionChat,
  hasCompanionChatIntent,
  hasMedicationTopicIntent,
  isDailyChatAnswerAcceptable,
  isDailyConversationQuery,
  isContextualDailyReply,
  resolveAdaptiveAnswerMode
} from "../lib/dailyConversation";
import { buildAssistantHelpReply } from "../lib/assistantCapabilities";
import {
  captureLongTermMemories,
  getLongTermMemoryPromptLines,
  handleLongTermMemoryRequest,
  nextLongTermMemoryTimestamp,
  normalizeLongTermMemoryTombstones
} from "../lib/longTermMemory";
import {
  applyHealthProfileContext,
  buildHealthProfileAnswer,
  healthProfileSignature,
  isHealthProfileQuery
} from "../lib/healthProfileContext";
import {
  isCurrentMedicationListQuestion,
  isInactiveMedicationReference,
  queryMentionsInactiveMedication,
  textMentionsInactiveMedication,
  inactiveMedicationReferences
} from "../lib/medicationContext";
import {
  stripWakePhrase,
  useWakeWord
} from "../lib/useWakeWord";
import { useWakeWordPreference } from "../lib/wakeWordPreference";
import { useDialogFocus } from "../lib/useDialogFocus";
import { useAutoDismissValue } from "../lib/useAutoDismissValue";
import {
  loadChatComposerPreferences,
  saveChatComposerPreferences
} from "../lib/chatComposerPreferences";
import {
  clearPendingFamilyMessage,
  loadPendingFamilyMessage,
  savePendingFamilyMessage,
  type PendingFamilyMessageOperation
} from "../lib/chatPendingFamilyMessage";
import { normalizeDialogueInput } from "../lib/dialogueNormalization";
import {
  detectDialogueSubject,
  subjectAwareProfile
} from "../lib/dialogueSubject";
import {
  buildDialogueState,
  buildRecentConversationQuestion
} from "../lib/conversationMemory";
import { buildHerbChatResponse } from "../lib/herbAnswers";
import {
  buildPublicKnowledgeResponse,
  isKnowledgeGap,
  lookupPublicKnowledge
} from "../lib/knowledgeLookup";
import {
  buildMedicationActivityResponse,
  isMedicationActivityQuery
} from "../lib/medicationActivity";
import {
  analyzeUnavailableQuestion,
  buildUnavailableAnswerFromAnalysis
} from "../lib/unavailableAnswer";
import {
  buildSkillResponse,
  isSkillAnswerCompliant,
  shouldUseMultiDrugReviewAutomatically,
  type ChatSkill
} from "../lib/skillResponses";
import {
  buildGeneralKnowledgeResponse,
  isHealthAdjacentQuestion,
  isGeneralKnowledgeQuestion,
  withGeneralKnowledgeNotice
} from "../lib/generalKnowledge";
import { useAppStore } from "../store/useAppStore";
import { cleanAnswerForChat } from "../lib/chatAnswer";
import { resolveChatRegeneration } from "../lib/chatRegeneration";
import {
  beginChatGeneration,
  endChatGeneration
} from "../lib/chatSyncGuard";
import type {
  AssistantResponse,
  AssistantStage,
  ChatMessage,
  ConversationGroup,
  FamilyReply,
  RiskCheck
} from "../types";
import { dateKey } from "../lib/time";
import { resolveInitialChatView } from "../lib/chatView";
import {
  conversationGroupForPath,
  effectiveConversationGroupId,
  latestConversationForGroup,
  limitRecentConversations,
  MAX_RECENT_CONVERSATIONS,
  resolveConversationGroupId,
  sortConversationGroup,
  UNGROUPED_CONVERSATION_GROUP_ID
} from "../lib/conversationGroups";
import {
  hasMeaningfulAnswerVariation,
  varyRegeneratedAnswer
} from "../lib/answerVariation";
import {
  CHINESE_DIALECTS,
  SELECTABLE_CHINESE_DIALECTS,
  dialectDisplayLabel,
  getAppLocale,
  getChineseDialect,
  getCustomDialectName,
  listSeparatorFor,
  translateStaticText,
  translateDynamicText,
  tr,
  type AppLocale,
  type ChineseDialect
} from "../lib/i18n";
import {
  findOrCreateLearnedDialect,
  normalizeDetectedDialect
} from "../lib/learnedDialects";
import { isTooShortVoiceCapture } from "../lib/voiceCapture";
import {
  detectTextLanguage,
  resolveInputLanguage,
  resolveVisualInputLanguage
} from "../lib/inputLanguage";
import {
  localizeFallbackResponse,
  localizeRiskCheckForScenario
} from "../lib/localizedFallback";
import { localizeQueryForRuleAnalysis } from "../lib/queryLanguage";
import {
  localizeHerbName,
  localizeDrugName,
  localizeMedicationValue,
  useLocalizedDrugNames
} from "../lib/nameLocalization";
import {
  translateContentOnce,
  useLocalizedTexts
} from "../lib/contentTranslation";
import { buildWelcomeRecommendations } from "../lib/welcomeRecommendations";
import { getMedicationSupplyStatus } from "../lib/medicationSupply";

const UNGROUPED = UNGROUPED_CONVERSATION_GROUP_ID;
const DELETE_GROUP_CONVERSATIONS =
  "__delete_group_conversations__";

function isLocalizedDailyConversationQuery(
  query: string,
  locale: ReturnType<typeof getAppLocale>
): boolean {
  if (locale === "zh-CN") return false;
  const text = query.trim().toLowerCase();
  if (!text) return false;
  if (locale === "en-US") {
    return /^(hi|hello|hey|good\s+(morning|afternoon|evening)|how\s+are\s+you|thank(s| you)|goodnight|good\s*night|bye|who\s+are\s+you|what\s+can\s+you\s+do|i\s+feel\s+(lonely|sad|tired|bored)|can\s+we\s+(talk|chat)|tell\s+me\s+(a\s+joke|a\s+story))\b/i.test(
      text
    );
  }
  return /^(안녕|안녕하세요|좋은\s*(아침|저녁)|어떻게\s*지내|고마워|감사|잘\s*자|안녕히|너는\s*누구|무엇을\s*할\s*수|외로워|슬퍼|피곤해|심심해|이야기해)/.test(
    text
  );
}

type ComposerSkill = Exclude<ChatSkill, "multi-drug">;
type AnswerMode = "quick" | "safety" | "detailed";
type VoiceInputMode = "transcribe" | "voiceOnly";
type ContinuousVoiceSource = "manual" | "wake" | null;
interface SubmitQuestionOptions {
  regenerateMessageId?: string;
  previousAnswer?: string;
  skipUserMessage?: boolean;
  answerModeOverride?: AnswerMode;
  composerSkillOverride?: ComposerSkill | null;
  contextQuestion?: string;
  contextModeLabel?: string;
  voiceOnly?: boolean;
  dialectOverride?: ChineseDialect;
  dialectNameOverride?: string;
  voiceAudioDataUrl?: string;
  voiceAudioDurationMs?: number;
}

const composerSkills: Array<{
  id: ComposerSkill;
  label: string;
  icon: typeof Camera;
  placeholder: string;
  researchPath: string;
  researchLabel: string;
}> = [
  {
    id: "catalog",
    label: "药品百科",
    icon: BookOpenText,
    placeholder: "输入药名，实时询问用法、禁忌、副作用和同服风险…",
    researchPath: "/catalog",
    researchLabel: "深度查药品百科"
  },
  {
    id: "herbs",
    label: "识中药材",
    icon: Leaf,
    placeholder: "输入中药材名，实时询问辨识、用法和搭配风险…",
    researchPath: "/herbs",
    researchLabel: "进入中药材图谱"
  }
];

function needsMedicationReview(question: string, skill?: ChatSkill): boolean {
  if (
    skill === "photo" ||
    skill === "catalog" ||
    skill === "multi-drug"
  ) {
    return true;
  }
  const medicineMatch = findBestMedicine(question);
  if (medicineMatch && medicineMatch.score >= 0.68) return true;
  return /(药|胶囊|片|颗粒|剂量|用量|用法|服用|怎么吃|什么时候吃|毫克|mg|同服|一起吃|相互作用|漏服|补服|停药|副作用|不良反应|头晕|恶心|心慌|胸闷|不舒服)/i.test(
    question
  );
}

function wait(milliseconds: number) {
  return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
}

function isSilentSpeechStopCommand(text: string): boolean {
  const normalized = text
    .toLowerCase()
    .replace(/[\s，。,.!?！？、：:；;"'“”‘’]/g, "");
  return /(别说话|不要说话|停止说话|别说了|不要说了|闭嘴|别讲了|别念了|不要念了|别播了|不要播了|停止朗读|暂停朗读|停止播报|暂停播报)/.test(
    normalized
  );
}

function shortenContextQuestion(value: string): string {
  const compact = value.trim().replace(/\s+/g, " ");
  return compact.length > 28
    ? `${compact.slice(0, 28)}…`
    : compact;
}

function renderInlineMarkdown(text: string): ReactNode[] {
  return text
    .split(/(\*\*[^*]+\*\*|`[^`]+`)/g)
    .filter(Boolean)
    .map((part, index) => {
      if (part.startsWith("**") && part.endsWith("**")) {
        return <strong key={index}>{part.slice(2, -2)}</strong>;
      }
      if (part.startsWith("`") && part.endsWith("`")) {
        return <code key={index}>{part.slice(1, -1)}</code>;
      }
      return <span key={index}>{part}</span>;
    });
}

function AssistantMarkdown({ content }: { content: string }) {
  const cleaned = content
    .replace(/^\s*[\-*_]{3,}\s*$/gm, "")
    .replace(/^\s*\|.*\|\s*$/gm, "")
    .replace(/^\s*:?-{2,}:?\s*$/gm, "");
  const lines = cleaned.replace(/\r\n/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let listItems: string[] = [];
  let listType: "ul" | "ol" | null = null;
  let paragraph: string[] = [];

  const flushParagraph = () => {
    if (!paragraph.length) return;
    blocks.push(
      <p key={`p-${blocks.length}`}>
        {renderInlineMarkdown(paragraph.join("\n"))}
      </p>
    );
    paragraph = [];
  };
  const flushList = () => {
    if (!listItems.length || !listType) return;
    const List = listType;
    blocks.push(
      <List key={`list-${blocks.length}`}>
        {listItems.map((item, index) => (
          <li key={index}>{renderInlineMarkdown(item)}</li>
        ))}
      </List>
    );
    listItems = [];
    listType = null;
  };

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    const trimmed = line.trim();
    const ordered = trimmed.match(/^\d+\.\s+(.+)$/);
    const bullet = trimmed.match(/^[-*]\s+(.+)$/);
    const heading = trimmed.match(/^#{1,4}\s+(.+)$/);
    const bracketHeading = trimmed.match(/^【(.+)】$/);
    const quote = trimmed.match(/^>\s?(.+)$/);

    if (!trimmed) {
      flushParagraph();
      flushList();
      continue;
    }
    if (heading || bracketHeading) {
      flushParagraph();
      flushList();
      blocks.push(
        <h4 key={`h-${blocks.length}`}>
          {renderInlineMarkdown(heading?.[1] || bracketHeading?.[1] || "")}
        </h4>
      );
      continue;
    }
    if (quote) {
      flushParagraph();
      flushList();
      blocks.push(
        <blockquote key={`quote-${blocks.length}`}>
          {renderInlineMarkdown(quote[1])}
        </blockquote>
      );
      continue;
    }
    if (ordered || bullet) {
      flushParagraph();
      const nextType = ordered ? "ol" : "ul";
      if (listType && listType !== nextType) flushList();
      listType = nextType;
      listItems.push((ordered?.[1] || bullet?.[1] || "").trim());
      continue;
    }
    flushList();
    paragraph.push(trimmed);
  }
  flushParagraph();
  flushList();
  return <div className="assistant-markdown">{blocks}</div>;
}

export function ChatPage() {
  const [searchParams] = useSearchParams();
  const learnDialectRequested =
    searchParams.get("learnDialect") === "1";
  const location = useLocation();
  const navigate = useNavigate();
  const hydrated = useAppStore((state) => state.hydrated);
  const role = useAppStore((state) => state.role);
  const conversations = useAppStore((state) => state.conversations);
  const conversationGroups = useAppStore(
    (state) => state.conversationGroups
  );
  const activeConversationId = useAppStore(
    (state) => state.activeConversationId
  );
  const activeConversation = conversations.find(
    (conversation) => conversation.id === activeConversationId
  );
  const messages = activeConversation?.messages ?? [];
  const medications = useAppStore((state) => state.medications);
  const medicationChanges = useAppStore(
    (state) => state.medicationChanges
  );
  const doseEvents = useAppStore((state) => state.doseEvents);
  const profile = useAppStore((state) => state.profile);
  const preferences = useAppStore((state) => state.preferences);
  const automaticSpeechEnabled =
    profile.voiceEnabled && preferences.soundEnabled;
  const setAutomaticSpeechEnabled = useAppStore(
    (state) => state.setAutomaticSpeechEnabled
  );
  const updatePreferences = useAppStore((state) => state.updatePreferences);
  const familyCode = useAppStore((state) => state.familyCode);
  const sessionAccountId = useAppStore(
    (state) => state.sessionAccountId
  );
  const addFamilyAlert = useAppStore((state) => state.addFamilyAlert);
  const addChatMessage = useAppStore((state) => state.addChatMessage);
  const replaceChatMessage = useAppStore(
    (state) => state.replaceChatMessage
  );
  const saveIntakeDraft = useAppStore((state) => state.saveIntakeDraft);
  const createConversation = useAppStore((state) => state.createConversation);
  const ensureConversationGroup = useAppStore(
    (state) => state.ensureConversationGroup
  );
  const ensureGroupConversation = useAppStore(
    (state) => state.ensureGroupConversation
  );
  const createConversationGroup = useAppStore(
    (state) => state.createConversationGroup
  );
  const deleteConversationGroup = useAppStore(
    (state) => state.deleteConversationGroup
  );
  const renameConversationGroup = useAppStore(
    (state) => state.renameConversationGroup
  );
  const placeConversationGroup = useAppStore(
    (state) => state.placeConversationGroup
  );
  const placeConversation = useAppStore(
    (state) => state.placeConversation
  );
  const renameConversation = useAppStore(
    (state) => state.renameConversation
  );
  const deleteConversation = useAppStore((state) => state.deleteConversation);
  const deleteChatMessage = useAppStore((state) => state.deleteChatMessage);
  const setActiveConversation = useAppStore(
    (state) => state.setActiveConversation
  );
  const setConversationMedicineContext = useAppStore(
    (state) => state.setConversationMedicineContext
  );
  const setConversationTopicState = useAppStore(
    (state) => state.setConversationTopicState
  );
  const inactiveMedicationTerms = inactiveMedicationReferences(
    medications,
    medicationChanges ?? []
  );
  const conversationMedicineContextName =
    activeConversation?.medicineContext?.name?.trim() || "";
  const usableConversationMedicineContextName =
    conversationMedicineContextName &&
    !isInactiveMedicationReference(
      conversationMedicineContextName,
      inactiveMedicationTerms
    )
      ? conversationMedicineContextName
      : "";
  function conversationHasValidMedicineContext(
    conversation:
      | { medicineContext?: { name?: string } }
      | undefined
  ): boolean {
    const name =
      conversation?.medicineContext?.name?.trim() || "";
    return Boolean(name) &&
      !isInactiveMedicationReference(
        name,
        inactiveMedicationTerms
      );
  }
  const [input, setInput] = useState(searchParams.get("q") ?? "");
  const [sending, setSending] = useState(false);
  const [stages, setStages] = useState<AssistantStage[]>([]);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoProgress, setPhotoProgress] = useState("");
  const [photoNotice, setPhotoNotice] = useAutoDismissValue(
    "",
    (value) => !value.trim(),
    5_000
  );
  const [reminderNotice, setReminderNotice] = useAutoDismissValue(
    "",
    (value) => !value.trim()
  );
  const [cameraOpen, setCameraOpen] = useState(false);
  const [view, setView] = useState<"home" | "conversation">(
    resolveInitialChatView({
      query: searchParams.get("q"),
      messageCount: activeConversation?.messages.length ?? 0,
      hasMedicineContext: Boolean(
        usableConversationMedicineContextName
      )
    })
  );
  const composerPreferencesAccountId =
    sessionAccountId?.trim() || "guest";
  const [composerSkill, setComposerSkill] =
    useState<ComposerSkill | undefined>(() =>
      loadChatComposerPreferences(
        sessionAccountId
      ).composerSkill
    );
  const [answerMode, setAnswerMode] = useState<AnswerMode>(
    () =>
      loadChatComposerPreferences(sessionAccountId)
        .answerMode
  );
  const [
    composerSettingsAccountId,
    setComposerSettingsAccountId
  ] = useState(composerPreferencesAccountId);
  const [skillMenuOpen, setSkillMenuOpen] = useState(false);
  const [newGroupName, setNewGroupName] = useState("");
  const [newGroupOpen, setNewGroupOpen] = useState(false);
  const [groupError, setGroupError] = useState("");
  const [selectedGroupId, setSelectedGroupId] = useState(() =>
    conversationGroupForPath(
      location.pathname,
      new URLSearchParams(location.search),
      conversationGroups
    )
  );
  const [collapsedGroupIds, setCollapsedGroupIds] = useState<string[]>(() => {
    try {
      const saved = JSON.parse(
        localStorage.getItem("chat-collapsed-groups") || "[]"
      );
      return Array.isArray(saved)
        ? saved
            .filter((id): id is string => typeof id === "string")
            .slice(0, 50)
        : [];
    } catch {
      return [];
    }
  });
  const [showScrollToBottom, setShowScrollToBottom] = useState(false);
  const requestedActiveGroup =
    selectedGroupId === UNGROUPED
      ? UNGROUPED
      : selectedGroupId ||
        (activeConversation?.groupId === UNGROUPED
          ? UNGROUPED
          : activeConversation?.groupId);
  const activeGroupId =
    requestedActiveGroup === UNGROUPED
      ? UNGROUPED
      : resolveConversationGroupId(
          requestedActiveGroup,
          conversationGroups
        );
  const [streamingMessageId, setStreamingMessageId] = useState("");
  const streamingMessageIdRef = useRef("");
  const [thinkingLabel, setThinkingLabel] = useState("正在思考并组织回答…");
  const [conversationToDelete, setConversationToDelete] = useState<{
    id: string;
    title: string;
    groupId: string;
  }>();
  const conversationDialogRef =
    useDialogFocus<HTMLElement>(
      Boolean(conversationToDelete),
      () => setConversationToDelete(undefined)
    );
  const [groupToDelete, setGroupToDelete] =
    useState<ConversationGroup>();
  const groupDialogRef = useDialogFocus<HTMLElement>(
    Boolean(groupToDelete),
    () => {
      setGroupToDelete(undefined);
      setGroupDeleteDestinationId("");
    }
  );
  const [groupDeleteDestinationId, setGroupDeleteDestinationId] =
    useState("");
  const [editingGroupId, setEditingGroupId] = useState("");
  const [editingGroupName, setEditingGroupName] = useState("");
  const [editingConversationId, setEditingConversationId] =
    useState("");
  const [editingConversationTitle, setEditingConversationTitle] =
    useState("");
  const [draggingGroupId, setDraggingGroupId] = useState("");
  const [dragPoint, setDragPoint] = useState({ x: 0, y: 0 });
  const [dragTarget, setDragTarget] = useState<{
    groupId: string;
    placement: "before" | "after";
  }>();
  const dragTargetRef = useRef<
    { groupId: string; placement: "before" | "after" } | undefined
  >(undefined);
  const dragCleanupRef = useRef<(() => void) | null>(null);
  const [draggingConversationId, setDraggingConversationId] =
    useState("");
  const [conversationDragPoint, setConversationDragPoint] =
    useState({ x: 0, y: 0 });
  const [conversationDragTarget, setConversationDragTarget] =
    useState<{
      groupId: string;
      conversationId?: string;
      placement: "before" | "after";
    }>();
  const conversationDragTargetRef = useRef<
    | {
        groupId: string;
        conversationId?: string;
        placement: "before" | "after";
      }
    | undefined
  >(undefined);
  const conversationDragCleanupRef = useRef<
    (() => void) | null
  >(null);
  const [copiedMessageId, setCopiedMessageId] = useState("");
  const [revealedVoiceTranscriptIds, setRevealedVoiceTranscriptIds] =
    useState<Set<string>>(new Set());
  const [speakingMessageId, setSpeakingMessageId] = useState("");
  const [speechNotice, setSpeechNotice] = useState("");
  const [voiceInputMode, setVoiceInputMode] =
    useState<VoiceInputMode>(() =>
      searchParams.get("wake") === "1" ||
      searchParams.get("learnDialect") === "1" ||
      localStorage.getItem("chat-voice-input-mode") === "voiceOnly"
        ? "voiceOnly"
        : "transcribe"
    );
  const [continuousVoiceEnabled, setContinuousVoiceEnabled] =
    useState(() => searchParams.get("wake") === "1");
  const [continuousVoiceSource, setContinuousVoiceSource] =
    useState<ContinuousVoiceSource>(() =>
      searchParams.get("wake") === "1" ? "wake" : null
    );
  const [wakeWordArmed] = useWakeWordPreference();
  const [chatModeEnabled, setChatModeEnabled] = useState(
    () =>
      typeof window !== "undefined" &&
      window.localStorage.getItem("zhiyao-chat-mode") === "1"
  );
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState(() => {
    const saved = localStorage.getItem("chat-sidebar-width");
    const parsed = saved ? Number(saved) : 220;
    return Number.isFinite(parsed) && parsed >= 160 && parsed <= 400 ? parsed : 220;
  });
  const [isResizing, setIsResizing] = useState(false);
  const resizeStartRef = useRef<{ mouseX: number; width: number } | null>(null);
  const latestSidebarWidth = useRef(220);
  const messagesRef = useRef<HTMLDivElement>(null);
  const composerInputRef = useRef<HTMLTextAreaElement>(null);
  const initialQueryHandled = useRef("");
  const conversationIdOnMountRef = useRef(
    typeof window === "undefined"
      ? ""
      : sessionStorage.getItem(
          "chat-open-conversation"
        ) || ""
  );
  const learnDialectGuideHandledRef = useRef(false);
  const autoScrollRef = useRef(false);
  const streamTraceRef = useRef<AssistantStage[]>([]);
  const abortControllerRef = useRef<AbortController | null>(null);
  const generationRunRef = useRef(0);
  const regenerationTargetIdRef = useRef("");
  const speechRunRef = useRef(0);
  const regenerationVariationRef = useRef(0);
  const continuousVoiceRef = useRef(continuousVoiceEnabled);
  const continuousBusyRef = useRef(false);
  const continuousRestartTimerRef = useRef(0);
  const sendingRef = useRef(sending);
  const speechBusyRef = useRef(false);
  const pendingHighRiskRef = useRef<{
    action: HighRiskElderAction;
    stage: 1 | 2;
  } | null>(null);
  const pendingGuidedOperationRef =
    useRef<GuidedOperation | null>(null);
  const pendingContextFollowUpRef = useRef<{
    question: string;
    options: SubmitQuestionOptions;
  } | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(
        "chat-collapsed-groups",
        JSON.stringify(collapsedGroupIds)
      );
    } catch {
      // Local storage can be unavailable in private browsing modes.
    }
  }, [collapsedGroupIds]);

  useEffect(() => {
    return () => {
      generationRunRef.current += 1;
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
      stopSpeaking();
      dragCleanupRef.current?.();
      conversationDragCleanupRef.current?.();
      document.body.classList.remove("chat-group-dragging");
      document.body.classList.remove(
        "chat-conversation-dragging"
      );
    };
  }, []);

  // 上次请求被刷新、关闭页面或浏览器中断时，持久化的 pending 消息不会
  // 再有人负责结束。进入页面后统一恢复，避免一直显示“正在思考”。
  useEffect(() => {
    if (!hydrated) return;
    const state = useAppStore.getState();
    const locale = getAppLocale();
    const retryMessage = translateStaticText(
      "上一次回答没有完成，请点击“重新生成”重试。",
      locale
    );
    const interruptedSuffix = translateStaticText(
      "（回答已中断，可点击“重新生成”继续）",
      locale
    );
    for (const conversation of state.conversations) {
      for (const message of conversation.messages) {
        if (message.role !== "assistant" || !message.pending) {
          continue;
        }
        const partial = message.content.trim();
        state.replaceChatMessage(
          message.id,
          {
            ...message,
            pending: false,
            followUpContext: "none",
            content: partial
              ? `${partial}\n\n_${interruptedSuffix}_`
              : retryMessage
          },
          conversation.id
        );
      }
    }
  }, [hydrated]);

  const speech = useQwenSpeechRecognition(
    (transcript, metadata) => {
      if (continuousVoiceRef.current) {
        continuousBusyRef.current = true;
        void submitVoiceOnlyInput(
          transcript,
          metadata?.detectedDialect,
          metadata?.audioDataUrl,
          metadata?.audioDurationMs,
          metadata?.emptyAudio
        ).finally(() => {
          continuousBusyRef.current = false;
          scheduleContinuousListen(900);
        });
        return;
      }
      if (voiceInputMode === "voiceOnly") {
        void submitVoiceOnlyInput(
          transcript,
          metadata?.detectedDialect,
          metadata?.audioDataUrl,
          metadata?.audioDurationMs,
          metadata?.emptyAudio
        );
      } else {
        setInput(metadata?.emptyAudio ? "" : transcript);
        setSpeechNotice("");
      }
    },
    {
      detectDialect:
        voiceInputMode === "voiceOnly" ||
        continuousVoiceEnabled,
      silenceStopMs: continuousVoiceEnabled ? 2800 : undefined,
      maxDurationMs: continuousVoiceEnabled ? 60000 : undefined
    }
  );
  const wake = useWakeWord({
    enabled:
      hydrated &&
      role === "elder" &&
      wakeWordArmed &&
      !continuousVoiceEnabled &&
      !speech.listening &&
      !speech.processing &&
      !sending &&
      !speakingMessageId,
    onWake: () => {
      window.clearTimeout(continuousRestartTimerRef.current);
      setVoiceInputMode("voiceOnly");
      continuousVoiceRef.current = true;
      setContinuousVoiceSource("wake");
      setContinuousVoiceEnabled(true);
    }
  });
  const activeLocale = getAppLocale();
  const activeDialect = getChineseDialect();
  const learnedDialects = preferences.learnedDialects ?? [];
  const selectedDialectValue =
    preferences.activeLearnedDialectId &&
    learnedDialects.some(
      (entry) =>
        entry.id === preferences.activeLearnedDialectId
    )
      ? preferences.activeLearnedDialectId
      : preferences.chineseDialect ?? "mandarin";
  const selectedLearnedDialect = learnedDialects.find(
    (entry) => entry.id === selectedDialectValue
  );
  const selectedDialectDefinition = CHINESE_DIALECTS.find(
    (dialect) => dialect.id === selectedDialectValue
  );
  const selectedDialectLabel =
    selectedLearnedDialect?.name ||
    (selectedDialectValue === "custom"
      ? preferences.customDialectName?.trim() ||
        tr("自定义方言")
      : selectedDialectDefinition
        ? dialectDisplayLabel(selectedDialectDefinition)
        : tr("普通话"));

  function recentContextQuestion(
    messages: ChatMessage[]
  ): string {
    for (
      let index = messages.length - 1;
      index >= 0;
      index -= 1
    ) {
      const message = messages[index];
      if (message.role !== "user") continue;
      if (
        message.voiceOnly &&
        !message.voiceTranscript?.trim()
      ) {
        continue;
      }
      const text = normalizeDialogueInput(
        message.voiceTranscript || message.content
      );
      if (
        !text ||
        /^语音输入（不转文字）$/.test(text)
      ) {
        continue;
      }
      if (
        /^(?:确认|确认执行|取消|算了|不用|不用了|好的|可以|是的|对|嗯+|哦+|好+|你好|您好|嗨|在吗|谢谢|感谢|再见|晚安)[。！!？?]*$/.test(
          text
        )
      ) {
        continue;
      }
      if (
        parseElderPageCommand(text, {
          learnedDialects
        })
      ) {
        continue;
      }
      if (
        buildAssistantHelpReply(
          text,
          profile.name,
          activeLocale
        )
      ) {
        continue;
      }
      return text;
    }
    return "";
  }

  function setPendingGuidedOperation(
    operation: GuidedOperation | null
  ) {
    pendingGuidedOperationRef.current = operation;
    if (
      operation?.type === "send-family-message"
    ) {
      savePendingFamilyMessage(
        sessionAccountId,
        operation as PendingFamilyMessageOperation
      );
      return;
    }
    clearPendingFamilyMessage(sessionAccountId);
  }

  function selectComposerDialect(value: string) {
    if (value.startsWith("learned:")) {
      const entry = learnedDialects.find(
        (item) => item.id === value
      );
      if (!entry) return;
      updatePreferences({
        chineseDialect: entry.baseDialect,
        activeLearnedDialectId: entry.id,
        customDialectName:
          entry.baseDialect === "custom"
            ? entry.name
            : undefined
      });
      void announceControlPrompt(
        tr(
          "已切换到{dialect}。",
          { dialect: entry.name }
        )
      );
      return;
    }
    updatePreferences({
      chineseDialect: value as ChineseDialect,
      activeLearnedDialectId: undefined,
      ...(value === "custom"
        ? {}
        : { customDialectName: undefined })
    });
    const definition = CHINESE_DIALECTS.find(
      (dialect) => dialect.id === value
    );
    const nextLabel =
      definition
        ? dialectDisplayLabel(definition)
        : value === "custom"
          ? preferences.customDialectName?.trim() ||
            tr("自定义方言")
          : tr("普通话");
    void announceControlPrompt(
      tr(
        "已切换到{dialect}。",
        { dialect: nextLabel }
      )
    );
  }

  function selectVoiceInputMode(
    next: VoiceInputMode
  ) {
    continuousVoiceRef.current = false;
    setContinuousVoiceEnabled(false);
    setContinuousVoiceSource(null);
    speech.cancel();
    setVoiceInputMode(next);
    speech.clearError();
  }

  function announceControlPrompt(
    prompt: string,
    options?: { forceSpeak?: boolean }
  ): Promise<boolean> {
    setSpeechNotice(prompt);
    const latestState = useAppStore.getState();
    if (
      !options?.forceSpeak &&
      (!latestState.profile.voiceEnabled ||
        !latestState.preferences.soundEnabled)
    ) {
      return Promise.resolve(false);
    }
    const promptRunId = speechRunRef.current + 1;
    speechRunRef.current = promptRunId;
    setSpeakingMessageId("");
    return speakText(
      prompt,
      true,
      latestState.preferences.voiceMode,
      latestState.preferences.customVoiceId,
      {
        locale: activeLocale,
        dialect:
          activeLocale === "zh-CN"
            ? getChineseDialect()
            : "mandarin",
        customDialectName:
          activeLocale === "zh-CN"
            ? getCustomDialectName()
            : ""
      }
    ).then((started) => {
      if (
        speechRunRef.current === promptRunId &&
        !started
      ) {
        setSpeechNotice(prompt);
      }
      return started;
    });
  }

  function announceVoiceInputMode(
    next: VoiceInputMode
  ) {
    void announceControlPrompt(
      tr(
        next === "voiceOnly"
          ? "已切换为不转文字。"
          : "已切换为转文字。"
      )
    );
  }

  function toggleVoiceInputMode() {
    const next: VoiceInputMode =
      voiceInputMode === "transcribe"
        ? "voiceOnly"
        : "transcribe";
    selectVoiceInputMode(next);
    announceVoiceInputMode(next);
  }

  const drugLookupNames = Array.from(
    new Set(
      medications
        .flatMap((medication) => [
          medication.name,
          medication.genericName,
          ...medication.ingredients
        ])
        .concat(
          usableConversationMedicineContextName
            ? [usableConversationMedicineContextName]
            : []
        )
        .filter(Boolean)
    )
  );
  const localizedDrugLookup = useLocalizedDrugNames(
    drugLookupNames
  );
  const localizedDrugMap = new Map(
    drugLookupNames.map((name, index) => [
      name,
      localizedDrugLookup.values[index] || ""
    ])
  );
  const messagesForTranslation = messages.filter(
    (message) =>
      message.id !== "welcome-message" &&
      !message.pending &&
      message.content &&
      !message.language
  );
  const messageTranslationTexts = Array.from(
    new Set(
      messagesForTranslation
        .map((message) => message.content)
        .filter(
          (content) =>
            activeLocale !== "zh-CN" &&
            /\p{Script=Han}/u.test(content)
        )
    )
  );
  const localizedMessageTexts = useLocalizedTexts(
    messageTranslationTexts,
    activeLocale,
    "content"
  );
  const localizedMessageContentMap = new Map(
    messageTranslationTexts.map((text, index) => [
      text,
      localizedMessageTexts.values[index] || ""
    ])
  );
  const conversationTitleTexts = Array.from(
    new Set(
      conversations
        .map((conversation) => conversation.title)
        .filter(
          (title) =>
            activeLocale !== "zh-CN" &&
            /\p{Script=Han}/u.test(title) &&
            tr(title) === title
        )
    )
  );
  const localizedConversationTitles = useLocalizedTexts(
    conversationTitleTexts,
    activeLocale,
    "content"
  );
  const localizedConversationTitleMap = new Map(
    conversationTitleTexts.map((title, index) => [
      title,
      localizedConversationTitles.values[index] || ""
    ])
  );
  const displayConversationTitleText = (title: string) => {
    if (activeLocale === "zh-CN" || !/\p{Script=Han}/u.test(title)) {
      return title;
    }
    const direct = tr(title);
    if (direct !== title) return direct;
    return (
      localizedConversationTitleMap.get(title) ||
      (localizedConversationTitles.loading ? "…" : "…")
    );
  };
  const displayDrugName = (
    name: string,
    language: AppLocale = activeLocale
  ) => {
    if (!name || language === "zh-CN") return name;
    if (!/\p{Script=Han}/u.test(name)) return name;
    const herbName = localizeHerbName(name, language);
    if (herbName !== name) return herbName;
    if (language === activeLocale) {
      const mapped = localizedDrugMap.get(name);
      if (mapped) return mapped;
    }
    return localizeDrugName(name, language);
  };
  const localizeMedicationForModel = (
    medication: (typeof medications)[number],
    language: AppLocale = activeLocale
  ) => ({
    ...medication,
    name: displayDrugName(medication.name, language) || medication.name,
    genericName:
      displayDrugName(medication.genericName, language) ||
      medication.genericName,
    ingredients: medication.ingredients.map(
      (ingredient) =>
        displayDrugName(ingredient, language) || ingredient
    ),
    dosage: localizeMedicationValue(medication.dosage, language),
    relation: translateStaticText(medication.relation, language)
  });
  const needsLocalizedAnswerFor = (
    language: AppLocale,
    dialect = "mandarin"
  ) => language !== "zh-CN" || dialect !== "mandarin";
  const localizeAnswerFor = (
    text: string,
    language: AppLocale,
    dialect = "mandarin"
  ) =>
    needsLocalizedAnswerFor(language, dialect)
      ? text
      : toElderVoice(text);
  const localizeResponseFor = (
    response: AssistantResponse,
    language: AppLocale,
    dialect = "mandarin"
  ) =>
    needsLocalizedAnswerFor(language, dialect)
      ? response
      : toElderVoiceResponse(response);

  useEffect(() => {
    if (automaticSpeechEnabled) return;
    speechRunRef.current += 1;
    setSpeakingMessageId("");
    setSpeechNotice("");
    stopSpeaking();
  }, [automaticSpeechEnabled]);

  useEffect(() => {
    if (view === "conversation" && activeConversationId) {
      sessionStorage.setItem(
        "chat-open-conversation",
        activeConversationId
      );
    }
  }, [view, activeConversationId]);

  useEffect(() => {
    const inputElement = composerInputRef.current;
    if (!inputElement) return;
    inputElement.style.height = "auto";
    const nextHeight = Math.min(
      Math.max(inputElement.scrollHeight + 2, 48),
      160
    );
    inputElement.style.height = `${nextHeight}px`;
  }, [input, view, composerSkill, chatModeEnabled]);

  useEffect(() => {
    if (
      activeConversationId &&
      (messages.length > 0 ||
        Boolean(usableConversationMedicineContextName)) &&
      sessionStorage.getItem("chat-open-conversation") ===
        activeConversationId
    ) {
      setView("conversation");
    }
  }, [
    activeConversationId,
    usableConversationMedicineContextName,
    messages.length
  ]);

  function updateScrollAvailability() {
    const container = messagesRef.current;
    if (!container) {
      setShowScrollToBottom(false);
      return;
    }
    setShowScrollToBottom(
      container.scrollHeight - container.scrollTop - container.clientHeight > 60
    );
  }

  useEffect(() => {
    if (!autoScrollRef.current) return;
    const container = messagesRef.current;
    if (!container) return;
    container.scrollTo({
      top: container.scrollHeight,
      behavior: "smooth"
    });
    setShowScrollToBottom(false);
  }, [messages, sending, stages, photoBusy, photoProgress]);

  useEffect(() => {
    const container = messagesRef.current;
    if (!container) return;
    container.scrollTop =
      view === "conversation" ? container.scrollHeight : 0;
    setShowScrollToBottom(false);
  }, [activeConversationId, view]);

  useEffect(() => {
    const container = messagesRef.current;
    if (!container) {
      setShowScrollToBottom(false);
      return;
    }
    updateScrollAvailability();
    const observer = new ResizeObserver(updateScrollAvailability);
    observer.observe(container);
    return () => observer.disconnect();
  }, [view, messages, sending, stages]);

  useEffect(() => {
    const initialQuery = searchParams.get("q")?.trim() || "";
    const groupId = conversationGroupForPath(
      location.pathname,
      searchParams,
      conversationGroups
    );
    const signature = [
      location.key,
      groupId,
      initialQuery,
      searchParams.get("concern") || ""
    ].join("|");
    if (initialQueryHandled.current === signature) return;
    initialQueryHandled.current = signature;
    const resolvedGroupId = groupId
      ? ensureConversationGroup(groupId)
      : "";
    const state = useAppStore.getState();
    const persistedConversationId =
      conversationIdOnMountRef.current;
    const restorePersistedConversation =
      !initialQuery &&
      searchParams.get("concern") !== "1" &&
      searchParams.get("wake") !== "1" &&
      searchParams.get("learnDialect") !== "1" &&
      Boolean(persistedConversationId) &&
      state.activeConversationId === persistedConversationId;
    const persistedConversation =
      restorePersistedConversation
        ? state.conversations.find(
            (conversation) =>
              conversation.id === persistedConversationId
          )
        : undefined;
    const existingConversation =
      persistedConversation ||
      (resolvedGroupId
        ? latestConversationForGroup(
            state.conversations,
            resolvedGroupId,
            state.conversationGroups
          )
        : sortConversationGroup(
            limitRecentConversations(
              state.conversations.filter(
                (conversation) =>
                  conversation.groupId === UNGROUPED
              )
            )
          )[0]);
    const shouldCreateConversation =
      Boolean(initialQuery) || searchParams.get("concern") === "1";
    const conversationId =
      existingConversation?.id ||
      (shouldCreateConversation
        ? ensureGroupConversation(resolvedGroupId)
        : "");
    if (conversationId) {
      setActiveConversation(conversationId);
    } else {
      setActiveConversation("");
    }
    const target = useAppStore
      .getState()
      .conversations.find(
        (conversation) => conversation.id === conversationId
      );
    const targetGroupId = target
      ? effectiveConversationGroupId(
          target.groupId,
          useAppStore.getState().conversationGroups
        )
      : "";
    const selectionGroupId = persistedConversation
      ? targetGroupId
      : resolvedGroupId || targetGroupId;
    setSelectedGroupId(selectionGroupId);
    if (selectionGroupId && selectionGroupId !== UNGROUPED) {
      setCollapsedGroupIds((current) =>
        current.includes(selectionGroupId)
          ? current.filter((id) => id !== selectionGroupId)
          : current
      );
    }
    setView(
      target?.messages.some((message) => message.role === "user") ||
        conversationHasValidMedicineContext(target)
        ? "conversation"
        : "home"
    );
    if (initialQuery) {
      const submitSignature = `chat-auto:${groupId}:${location.key}:${initialQuery}`;
      if (!sessionStorage.getItem(submitSignature)) {
        sessionStorage.setItem(submitSignature, "1");
        void submitQuestion(initialQuery, false);
      }
    }
  }, [searchParams, location.key]);

  useEffect(() => {
    if (!learnDialectRequested) {
      learnDialectGuideHandledRef.current = false;
      return;
    }
    if (learnDialectGuideHandledRef.current) return;
    learnDialectGuideHandledRef.current = true;
    setContinuousVoiceEnabled(false);
    continuousVoiceRef.current = false;
    setContinuousVoiceSource(null);
    setVoiceInputMode("voiceOnly");
    speech.clearError();
    void announceControlPrompt(
      tr(
        "请按住麦克风，用家乡话说几句话。识别后会自动加入“我的方言”。"
      )
    );
  }, [learnDialectRequested]);

  useEffect(() => {
    const update = () => {
      if (getSpeechStatus() === "idle") {
        setSpeakingMessageId("");
        if (continuousVoiceRef.current) {
          scheduleContinuousListen(700);
        }
      }
    };
    window.addEventListener("speech-state-change", update);
    return () => window.removeEventListener("speech-state-change", update);
  }, []);

  useEffect(() => {
    continuousVoiceRef.current = continuousVoiceEnabled;
    sendingRef.current = sending;
    speechBusyRef.current = speech.listening || speech.processing;
  }, [
    continuousVoiceEnabled,
    sending,
    speech.listening,
    speech.processing
  ]);

  useEffect(() => {
    if (
      !continuousVoiceEnabled ||
      !speech.supported ||
      speech.listening ||
      speech.processing ||
      speech.starting ||
      sending ||
      speakingMessageId ||
      /麦克风|权限/.test(speech.error) ||
      getSpeechStatus() !== "idle"
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      if (
        continuousVoiceRef.current &&
        !sendingRef.current &&
        !speechBusyRef.current &&
        !continuousBusyRef.current &&
        getSpeechStatus() === "idle"
      ) {
        scheduleContinuousListen(0);
      }
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [
    continuousVoiceEnabled,
    sending,
    speakingMessageId,
    speech.error,
    speech.listening,
    speech.processing,
    speech.starting,
    speech.supported
  ]);

  useEffect(() => {
    let cancelled = false;
    window.clearTimeout(continuousRestartTimerRef.current);
    if (!continuousVoiceEnabled) return;
    setVoiceInputMode("voiceOnly");
    speech.clearError();
    if (!speech.supported) {
      setSpeechNotice(
        "当前浏览器不支持连续语音输入，请改用文字输入。"
      );
      return;
    }
    const activatedByWake =
      continuousVoiceSource === "wake";
    const prompt = tr(
      activatedByWake
        ? "我在，连续语音对话已开启。您可以直接问药，或者告诉我想做什么。"
        : "连续语音对话已开启。"
    );
    setSpeechNotice(prompt);
    const beginListening = () => {
      if (cancelled || !continuousVoiceRef.current) return;
      window.clearTimeout(continuousRestartTimerRef.current);
      continuousRestartTimerRef.current =
        window.setTimeout(() => {
          if (
            cancelled ||
            !continuousVoiceRef.current
          ) {
            return;
          }
          stopSpeaking();
          scheduleContinuousListen(300);
        }, 300);
    };
    const latestState = useAppStore.getState();
    const shouldReadPrompt =
      activatedByWake ||
      (latestState.profile.voiceEnabled &&
        latestState.preferences.soundEnabled);
    if (shouldReadPrompt) {
      // speakText resolves when playback starts. The global
      // speech-state-change listener starts listening only after the
      // actual audio finishes, preventing the prompt from being cut off.
      void announceControlPrompt(prompt, {
        forceSpeak: activatedByWake
      });
    } else {
      beginListening();
    }
    return () => {
      cancelled = true;
      window.clearTimeout(continuousRestartTimerRef.current);
    };
  }, [
    continuousVoiceEnabled,
    continuousVoiceSource,
    speech.supported
  ]);

  useEffect(
    () => () => {
      window.clearTimeout(continuousRestartTimerRef.current);
    },
    []
  );

  useEffect(() => {
    latestSidebarWidth.current = sidebarWidth;
  }, [sidebarWidth]);

  useEffect(() => {
    if (learnDialectRequested) return;
    localStorage.setItem("chat-voice-input-mode", voiceInputMode);
  }, [voiceInputMode, learnDialectRequested]);

  useEffect(() => {
    localStorage.setItem(
      "zhiyao-chat-mode",
      chatModeEnabled ? "1" : "0"
    );
  }, [chatModeEnabled]);

  useEffect(() => {
    if (
      composerSettingsAccountId ===
      composerPreferencesAccountId
    ) {
      return;
    }
    const restored = loadChatComposerPreferences(
      sessionAccountId
    );
    setAnswerMode(restored.answerMode);
    setComposerSkill(restored.composerSkill);
    setComposerSettingsAccountId(
      composerPreferencesAccountId
    );
  }, [
    composerPreferencesAccountId,
    composerSettingsAccountId,
    sessionAccountId
  ]);

  useEffect(() => {
    if (
      composerSettingsAccountId !==
      composerPreferencesAccountId
    ) {
      return;
    }
    saveChatComposerPreferences(sessionAccountId, {
      answerMode,
      composerSkill:
        composerSkill === "catalog" ||
        composerSkill === "herbs"
          ? composerSkill
          : undefined
    });
  }, [
    answerMode,
    composerPreferencesAccountId,
    composerSettingsAccountId,
    composerSkill,
    sessionAccountId
  ]);

  useEffect(() => {
    pendingGuidedOperationRef.current =
      loadPendingFamilyMessage(sessionAccountId);
  }, [sessionAccountId]);

  // Sidebar resize handling — uses delta from mousedown for pixel-perfect sensitivity
  useEffect(() => {
    if (!isResizing) return;
    const start = resizeStartRef.current;
    if (!start) return;

    function onMove(event: MouseEvent) {
      const delta = event.clientX - start!.mouseX;
      const next = Math.min(400, Math.max(160, start!.width + delta));
      setSidebarWidth(next);
    }
    function onUp() {
      setIsResizing(false);
      resizeStartRef.current = null;
      localStorage.setItem(
        "chat-sidebar-width",
        String(latestSidebarWidth.current)
      );
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    }
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
  }, [isResizing]);

  function scheduleContinuousListen(delay = 700) {
    window.clearTimeout(continuousRestartTimerRef.current);
    continuousRestartTimerRef.current = window.setTimeout(() => {
      if (
        !continuousVoiceRef.current ||
        sendingRef.current ||
        speechBusyRef.current ||
        continuousBusyRef.current ||
        getSpeechStatus() !== "idle"
      ) {
        return;
      }
      stopSpeaking();
      speech.start();
    }, delay);
  }

  function toggleContinuousVoice() {
    const next = !continuousVoiceEnabled;
    continuousVoiceRef.current = next;
    if (!next) {
      window.clearTimeout(continuousRestartTimerRef.current);
      continuousBusyRef.current = false;
      speech.cancel();
      stopSpeaking();
      setContinuousVoiceEnabled(false);
      setContinuousVoiceSource(null);
      void announceControlPrompt(
        tr("已结束连续语音对话。")
      );
      return;
    }
    setContinuousVoiceSource("manual");
    setContinuousVoiceEnabled(next);
  }

  function setCompanionChatMode(enabled: boolean) {
    setChatModeEnabled(enabled);
    void announceControlPrompt(
      tr(
        enabled
          ? "聊天模式已开启。"
          : "已退出聊天模式。"
      )
    );
  }

  function executePageCommand(command: ElderPageCommand): {
    responseKey: string;
    values?: Record<string, string>;
    dialect?: ChineseDialect;
    dialectName?: string;
  } {
    const state = useAppStore.getState();
    if (command.type === "font-size") {
      const current = state.preferences.fontScale;
      let next = current;
      if (command.action === "large") next = "large";
      if (command.action === "extra-large") {
        next = "extra-large";
      }
      if (command.action === "minimum") next = "standard";
      if (command.action === "reset") next = "standard";
      if (command.action === "up") {
        next =
          current === "standard"
            ? "large"
            : "extra-large";
      }
      if (command.action === "down") {
        next =
          current === "extra-large"
            ? "large"
            : "standard";
      }
      if (next !== current) {
        updatePreferences({ fontScale: next });
      }
      if (next === current && command.action === "up" && current === "extra-large") {
        return { responseKey: "字体已经是最大了。" };
      }
      if (command.action === "minimum") {
        return {
          responseKey:
            next === current && current === "standard"
              ? "字体已经是最小了。"
              : "好的，已把字体调到最小。"
        };
      }
      return {
        responseKey:
          next === "extra-large"
            ? "好的，已把字体调到特大字。"
            : next === "large"
              ? "好的，已把字体调到大字。"
              : "好的，字体已经恢复为标准大小。"
      };
    }
    if (command.type === "high-contrast") {
      const current = state.preferences.highContrast;
      const next =
        command.action === "toggle"
          ? !current
          : command.action === "on";
      if (next !== current) {
        updatePreferences({ highContrast: next });
      }
      return {
        responseKey: next
          ? "好的，已开启高对比模式。"
          : "好的，已关闭高对比模式。"
      };
    }
    if (command.type === "auto-speech") {
      setAutomaticSpeechEnabled(command.enabled);
      if (!command.enabled && continuousVoiceRef.current) {
        toggleContinuousVoice();
      }
      return {
        responseKey: command.enabled
          ? "好的，已开启自动语音朗读。"
          : "好的，已关闭自动语音朗读。"
      };
    }
    if (command.type === "tap-to-read") {
      window.dispatchEvent(
        new CustomEvent("zhiyao-tap-to-read", {
          detail: command.enabled
        })
      );
      return {
        responseKey: command.enabled
          ? "好的，已开启点读。"
          : "好的，已关闭点读。"
      };
    }
    if (command.type === "reminders") {
      state.updatePreferences({
        remindersEnabled: command.enabled
      });
      if (!command.enabled) {
        // 关闭提醒时顺手停掉正在播放的提醒播报，避免老人以为没关掉。
        setReminderNotice("");
      }
      return {
        responseKey: command.enabled
          ? "好的，已经打开吃药提醒。"
          : "好的，已经关闭吃药提醒。"
      };
    }
    if (command.type === "stop-continuous") {
      if (continuousVoiceRef.current) {
        toggleContinuousVoice();
      } else {
        speech.cancel();
        stopSpeaking();
      }
      if (chatModeEnabled) {
        setCompanionChatMode(false);
        return {
          responseKey: "好的，已停止连续对话，也退出了聊天模式。需要我时再叫我。"
        };
      }
      return { responseKey: "好的，已停止连续对话。需要我时再叫我。" };
    }
    if (command.type === "chat-mode") {
      setCompanionChatMode(command.enabled);
      return {
        responseKey: command.enabled
          ? "好的，我们慢慢聊。我在听，您想说什么都可以。"
          : "好的，已退出聊天模式。"
      };
    }
    if (command.type === "answer-mode") {
      setAnswerMode(command.mode);
      setSkillMenuOpen(false);
      return {
        responseKey:
          command.mode === "quick"
            ? "好的，已切换为快速回答。它在输入框右下方“智能问药”菜单的“回答方式”里，之后会先给简短结论。"
            : command.mode === "detailed"
              ? "好的，已切换为详细解释。它在输入框右下方“智能问药”菜单的“回答方式”里，之后会说明原因、管理和求助条件。"
              : "好的，已切换为安全问药。它在输入框右下方“智能问药”菜单的“回答方式”里，之后会先说明风险边界和立即行动。"
      };
    }
    if (command.type === "composer-skill") {
      setComposerSkill(
        command.skill === "auto" ? undefined : command.skill
      );
      setSkillMenuOpen(false);
      return {
        responseKey:
          command.skill === "catalog"
            ? "好的，已切换到药品百科。它在输入框右下方“智能问药”菜单里，接下来输入药名、成分或想了解的问题即可。"
            : command.skill === "herbs"
              ? "好的，已切换到识中药材。它在输入框右下方“智能问药”菜单里，接下来输入药材名或别名；要拍药材，就点输入框旁边的相机。"
              : "好的，已切回智能问药。它在输入框右下方“智能问药”菜单里，适合核对用药安全和同服风险。"
      };
    }
    if (command.type === "dialect") {
      if (command.learnedDialectId) {
        const learned = (
          state.preferences.learnedDialects ?? []
        ).find(
          (entry) =>
            entry.id === command.learnedDialectId
        );
        if (learned) {
          updatePreferences({
            chineseDialect: learned.baseDialect,
            activeLearnedDialectId: learned.id,
            customDialectName:
              learned.baseDialect === "custom"
                ? learned.name
                : undefined
          });
          return {
            responseKey:
              "好的，已把方言切换到{dialect}。之后的中文回答和朗读会使用这个方言。",
            values: { dialect: learned.name },
            dialect: learned.baseDialect,
            dialectName: learned.name
          };
        }
      }
      if (
        command.dialect === "custom" &&
        command.customDialectName
      ) {
        const existingLearned =
          state.preferences.learnedDialects ?? [];
        const resolved = findOrCreateLearnedDialect(
          command.customDialectName,
          existingLearned
        );
        if (resolved?.entry) {
          const alreadySaved = existingLearned.some(
            (entry) => entry.id === resolved.entry!.id
          );
          updatePreferences({
            learnedDialects: alreadySaved
              ? existingLearned
              : [...existingLearned, resolved.entry],
            chineseDialect: "custom",
            activeLearnedDialectId: resolved.entry.id,
            customDialectName: resolved.entry.name
          });
          return {
            responseKey:
              "好的，已把方言切换到{dialect}。之后的中文回答和朗读会使用这个方言。",
            values: { dialect: resolved.entry.name },
            dialect: "custom",
            dialectName: resolved.entry.name
          };
        }
      }
      updatePreferences({
        chineseDialect: command.dialect,
        activeLearnedDialectId: undefined,
        ...(command.dialect === "custom"
          ? {
              customDialectName:
                command.customDialectName || ""
            }
          : { customDialectName: undefined })
      });
      const definition =
        CHINESE_DIALECTS.find(
          (dialect) =>
            dialect.id === command.dialect
        ) ?? CHINESE_DIALECTS[0];
      const dialectLabel = dialectDisplayLabel(definition);
      return {
        responseKey:
          "好的，已把方言切换到{dialect}。之后的中文回答和朗读会使用这个方言。",
        values: { dialect: dialectLabel },
        dialect: command.dialect,
        dialectName: ""
      };
    }
    if (command.type === "photo-scan") {
      window.setTimeout(() => startCameraScan(), 650);
      return {
        responseKey:
          "好的，正在打开拍照识药。您可以拍摄药盒，也可以从相册选择清晰照片。"
      };
    }
    if (command.type === "open-sos") {
      window.dispatchEvent(
        new CustomEvent("zhiyao-open-sos")
      );
      return {
        responseKey:
          "好的，已经打开求助页面。您可以直接联系家人，紧急时拨打 120。"
      };
    }
    if (command.path.startsWith("/chat")) {
      return { responseKey: "您当前就在问药识药页面。" };
    }
    window.setTimeout(
      () => navigate(command.path),
      650
    );
    return {
      responseKey: "好的，正在打开{page}。",
      values: { page: command.pageLabel }
    };
  }

  function executeHighRiskAction(
    action: HighRiskElderAction,
    responseLanguage: AppLocale
  ): {
    responseKey: string;
    values?: Record<string, string>;
    callPhone?: string;
  } {
    const state = useAppStore.getState();
    if (action.type === "confirm-dose") {
      state.updateDose(
        action.medicationId,
        action.scheduledAt,
        "taken",
        action.doseId
      );
      return {
        responseKey: "已确认记录本次服用{name}。",
        values: {
          name: localizeDrugName(
            action.medicationName,
            responseLanguage
          )
        }
      };
    }
    if (action.type === "stop-medication") {
      state.updateMedication(action.medicationId, {
        status: "stopped"
      });
      return {
        responseKey:
          "已将{name}标记为停用。请按处方或医生要求处理。",
        values: {
          name: localizeDrugName(
            action.medicationName,
            responseLanguage
          )
        }
      };
    }
    if (action.type === "change-dose") {
      state.updateMedication(action.medicationId, {
        dosage: action.dosage
      });
      return {
        responseKey:
          "已将{name}的每次剂量改为{dose}。请按处方或说明书核对。",
        values: {
          name: localizeDrugName(
            action.medicationName,
            responseLanguage
          ),
          dose: localizeMedicationValue(
            action.dosage,
            responseLanguage
          )
        }
      };
    }
    if (action.type === "update-supply") {
      state.updateMedication(action.medicationId, {
        remainingDoses: action.remainingDoses
      });
      return {
        responseKey:
          "已将{name}的剩余药量更新为{count}次。",
        values: {
          name: localizeDrugName(
            action.medicationName,
            responseLanguage
          ),
          count: String(action.remainingDoses)
        }
      };
    }
    if (action.type === "delete-medication") {
      state.deleteMedication(action.medicationId);
      return {
        responseKey: "已删除{name}。",
        values: {
          name: localizeDrugName(
            action.medicationName,
            responseLanguage
          )
        }
      };
    }
    return {
      responseKey: "正在拨打{name}的电话。",
      values: { name: action.contactName },
      callPhone: action.phone
    };
  }

  function guidedOperationPrompt(
    operation: GuidedOperation
  ): {
    responseKey: string;
    values?: Record<string, string>;
  } {
    if (operation.type === "add-medication") {
      if (operation.stage === "choose") {
        return {
          responseKey:
            "好的，可以加药。您是想拍照加药，还是输入药名手动加药？"
        };
      }
      return operation.mode === "photo"
        ? {
            responseKey:
              "您选择的是拍照加药。确认后我会打开拍照页面，可以吗？"
          }
        : {
            responseKey:
              "您选择的是输入药名手动加药。确认后我会打开手动填写页面，可以吗？"
          };
    }
    if (operation.type === "edit-health-profile") {
      return {
        responseKey:
          "您要打开并修改健康资料。确认后我会进入健康资料编辑页面，可以吗？"
      };
    }
    if (operation.type === "set-reminders") {
      return {
        responseKey: operation.enabled
          ? "您要打开吃药提醒。确认后才会修改，可以吗？"
          : "您要关闭吃药提醒。确认后才会修改，可以吗？"
      };
    }
    if (operation.type === "set-answer-mode") {
      return {
        responseKey:
          operation.mode === "quick"
            ? "您想把回答方式切换为快速回答。它在输入框右下方“智能问药”菜单的“回答方式”里，之后会先给简短结论。确认后才会切换，可以吗？"
            : operation.mode === "detailed"
              ? "您想把回答方式切换为详细解释。它在输入框右下方“智能问药”菜单的“回答方式”里，之后会说明原因、管理和求助条件。确认后才会切换，可以吗？"
              : "您想把回答方式切换为安全问药。它在输入框右下方“智能问药”菜单的“回答方式”里，之后会先说明风险边界和立即行动。确认后才会切换，可以吗？"
      };
    }
    if (operation.type === "set-composer-skill") {
      return {
        responseKey:
          operation.skill === "catalog"
            ? "您想切换到药品百科。它在输入框右下方“智能问药”菜单里，用来查询药名、成分、用法、禁忌和相互作用。确认后才会切换，可以吗？"
            : operation.skill === "herbs"
              ? "您想切换到识中药材。它在输入框右下方“智能问药”菜单里，用来输入药材名或别名查询；要拍药材，就点输入框旁边的相机。确认后才会切换，可以吗？"
              : "您想切回智能问药。它在输入框右下方“智能问药”菜单里，用来核对用药安全和同服风险。确认后才会切换，可以吗？"
      };
    }
    if (operation.type === "send-family-message") {
      if (operation.stage === "await-message") {
        return {
          responseKey:
            "好的，要给{recipient}发消息。请直接说出消息内容，我会先复述并请您确认。",
          values: {
            recipient: operation.recipientLabel
          }
        };
      }
      if (operation.kind === "callback") {
        return {
          responseKey:
            "您要请{recipient}尽快给您回电话。确认后才会发送，可以吗？",
          values: {
            recipient: operation.recipientLabel
          }
        };
      }
      if (operation.kind === "refill-request") {
        return {
          responseKey:
            "您要请{recipient}帮您开药或取药。确认后才会发送，可以吗？",
          values: {
            recipient: operation.recipientLabel
          }
        };
      }
      return {
        responseKey:
          "您要给{recipient}发消息：“{message}”。确认后才会发送，可以吗？",
        values: {
          recipient: operation.recipientLabel,
          message: operation.message
        }
      };
    }
    if (operation.stage === "choose") {
      return {
        responseKey:
          "您想换成哪一种音色？可以说温和女声、明亮女声、清晰男声、沉稳男声，或者我的专属音色。"
      };
    }
    const voiceLabel =
      operation.voiceMode === "warm"
        ? "温和女声"
        : operation.voiceMode === "clear"
          ? "明亮女声"
          : operation.voiceMode === "male"
            ? "清晰男声"
            : operation.voiceMode === "calm"
              ? "沉稳男声"
              : "我的专属音色";
    return {
      responseKey:
        "您要{action}。确认后才会生效，可以吗？",
      values: {
        action: translateStaticText(
          "将朗读音色切换为{voice}",
          getAppLocale(),
          {
            voice: translateStaticText(
              voiceLabel,
              getAppLocale()
            )
          }
        )
      }
    };
  }

  async function executeGuidedOperation(
    operation: GuidedOperation
  ): Promise<{
    responseKey: string;
    values?: Record<string, string>;
    navigatePath?: string;
  }> {
    const state = useAppStore.getState();
    if (operation.type === "add-medication") {
      if (operation.mode === "photo") {
        return {
          responseKey: "好的，正在打开拍照加药。",
          navigatePath: "/add-medication?from=chat&capture=1"
        };
      }
      return {
        responseKey: "好的，正在打开输入药名加药。",
        navigatePath: "/add-medication?from=chat&mode=manual"
      };
    }
    if (operation.type === "edit-health-profile") {
      return {
        responseKey: "好的，正在打开健康资料编辑。",
        navigatePath: "/profile?edit=health#health-profile"
      };
    }
    if (operation.type === "set-reminders") {
      state.updatePreferences({
        remindersEnabled: operation.enabled
      });
      return {
        responseKey: operation.enabled
          ? "好的，已经打开吃药提醒。"
          : "好的，已经关闭吃药提醒。"
      };
    }
    if (operation.type === "set-answer-mode") {
      return executePageCommand({
        type: "answer-mode",
        mode: operation.mode,
        label: operation.label
      });
    }
    if (operation.type === "set-composer-skill") {
      return executePageCommand({
        type: "composer-skill",
        skill: operation.skill,
        label: operation.label
      });
    }
    if (operation.type === "send-family-message") {
      const locale = getAppLocale();
      const outboundMessage =
        operation.kind === "callback"
          ? translateStaticText(
              "请尽快给我回个电话。",
              locale
            )
          : operation.kind === "refill-request"
            ? translateStaticText(
                "方便时请帮我开药或取药，谢谢。",
                locale
              )
            : operation.message;
      const replyId = createId("family-reply");
      const localReply: FamilyReply = {
        id: replyId,
        message: outboundMessage,
        createdAt: nowIso(),
        sentBy: state.profile.name || "老人",
        direction: "elder-to-family",
        recipientName: operation.recipientLabel,
        recipientAccountId:
          operation.recipientAccountId,
        recipientAccountName:
          operation.recipientName,
        kind: operation.kind,
        deliveryStatus: "local"
      };
      state.addFamilyReply(localReply);
      const currentAccount = state.accounts.find(
        (account) =>
          account.id === state.sessionAccountId
      );
      let messageDelivered = false;
      if (
        currentAccount?.sessionToken &&
        operation.recipientAccountId
      ) {
        state.addFamilyReply({
          ...localReply,
          deliveryStatus: "sending"
        });
        try {
          const saved = await sendElderMessageToFamily({
            familyCode: state.familyCode,
            token: currentAccount.sessionToken,
            id: replyId,
            senderName:
              state.profile.name || "老人",
            recipientName: operation.recipientLabel,
            recipientAccountId:
              operation.recipientAccountId,
            recipientAccountName:
              operation.recipientName,
            message: outboundMessage,
            kind: operation.kind
          });
          state.addFamilyReply({
            ...saved,
            deliveryStatus: "sent"
          });
          messageDelivered = true;
        } catch {
          state.addFamilyReply({
            ...localReply,
            deliveryStatus: "failed"
          });
        }
      }
      let alertDelivered = false;
      if (
        operation.kind === "callback" ||
        operation.kind === "refill-request"
      ) {
        const alertId = createId("family-request");
        const alert = {
          id: alertId,
          type:
            operation.kind === "callback"
              ? ("contact" as const)
              : ("request" as const),
          title:
            operation.kind === "callback"
              ? "老人请家人尽快回电话"
              : "老人请家人协助开药或取药",
          message: `${state.profile.name || "老人"}给${
            operation.recipientLabel
          }发送：${outboundMessage}`,
          createdAt: nowIso(),
          urgent: operation.kind === "callback",
          referenceId: replyId
        };
        state.addFamilyAlert(alert);
        try {
          await sendFamilyAlert({
            familyCode: state.familyCode,
            elderName: state.profile.name,
            alert,
            token: currentAccount?.sessionToken
          });
          alertDelivered = true;
        } catch {
          alertDelivered = false;
        }
      }
      const delivered =
        messageDelivered ||
        (operation.kind !== "message" && alertDelivered);
      return {
        responseKey:
          !delivered
            ? "消息暂时没有发送到家属端，已保存在本机，请稍后重试。"
            : operation.kind === "callback"
              ? "好的，已经请{recipient}尽快给您回电话，家属端会马上收到。"
              : operation.kind === "refill-request"
                ? "好的，已经把开药或取药请求发给{recipient}，家属端会马上收到。"
                : "好的，已经给{recipient}发送留言。对方看到后可以在家属端回复您。",
        values: {
          recipient: operation.recipientLabel
        }
      };
    }
    if (operation.stage !== "confirm") {
      return {
        responseKey: "请先选择要更换的音色。"
      };
    }
    if (
      operation.voiceMode === "custom" &&
      !state.preferences.customVoices.length
    ) {
      return {
        responseKey:
          "您还没有创建专属音色，我先为您打开我的页面。",
        navigatePath: "/profile"
      };
    }
    state.updatePreferences({
      voiceMode: operation.voiceMode
    });
    return {
      responseKey: "好的，已经切换朗读音色。"
    };
  }

  async function submitVoiceOnlyInput(
    transcript: string,
    detectedDialect?: string,
    audioDataUrl?: string,
    audioDurationMs?: number,
    emptyAudio = false
  ) {
    const cleanTranscript = transcript.trim();
    if (
      emptyAudio ||
      !cleanTranscript ||
      isTooShortVoiceCapture(audioDurationMs)
    ) {
      submitEmptyVoiceInput(audioDataUrl, audioDurationMs);
      return;
    }
    setSpeechNotice("");
    const normalized = normalizeDetectedDialect(detectedDialect);
    const state = useAppStore.getState();
    const existingLearned = state.preferences.learnedDialects ?? [];
    const explicitDialectCommand = parseElderPageCommand(
      cleanTranscript,
      { learnedDialects: existingLearned }
    );
    const explicitDialectSwitch =
      explicitDialectCommand?.type === "dialect";
    let dialectOverride: ChineseDialect | undefined;
    let dialectNameOverride: string | undefined;

    if (
      normalized?.baseDialect === "mandarin" &&
      !explicitDialectSwitch
    ) {
      dialectOverride = "mandarin";
      if (learnDialectRequested) {
        setSpeechNotice(
          tr("已识别为普通话，无需新增方言。")
        );
      }
    } else if (normalized && !explicitDialectSwitch) {
      const resolved = findOrCreateLearnedDialect(
        detectedDialect,
        existingLearned
      );
      if (resolved?.entry) {
        const alreadySaved = existingLearned.some(
          (entry) => entry.id === resolved.entry!.id
        );
        updatePreferences({
          learnedDialects: alreadySaved
            ? existingLearned
            : [...existingLearned, resolved.entry],
          activeLearnedDialectId: resolved.entry.id,
          chineseDialect: resolved.baseDialect,
          customDialectName:
            resolved.baseDialect === "custom"
              ? resolved.entry.name
              : undefined
        });
        setSpeechNotice(
          tr(
            "已识别为{dialect}，并保存到“我的方言”。",
            {
              dialect: resolved.entry.name
            }
          )
        );
        dialectOverride = resolved.baseDialect;
        dialectNameOverride = resolved.entry.name;
      }
    } else if (learnDialectRequested) {
      setSpeechNotice(
        tr(
          "暂未识别出具体方言，请再说几句话试试。"
        )
      );
    }

    await submitQuestion(transcript, true, {
      voiceOnly: true,
      dialectOverride,
      dialectNameOverride,
      voiceAudioDataUrl: audioDataUrl,
      voiceAudioDurationMs: audioDurationMs
    });
  }

  function submitEmptyVoiceInput(
    audioDataUrl?: string,
    audioDurationMs?: number
  ) {
    const responseLanguage = activeLocale;
    const responseDialect =
      responseLanguage === "zh-CN" ? activeDialect : "mandarin";
    const voiceInputLabel = translateStaticText(
      "语音输入（不转文字）",
      responseLanguage
    );
    const reply = translateStaticText(
      "没有录到声音，请再按住说一次。",
      responseLanguage
    );
    const state = useAppStore.getState();
    const liveConversation = state.conversations.find(
      (conversation) =>
        conversation.id === state.activeConversationId
    );
    const liveGroupId = currentCreationGroupId(
      liveConversation?.groupId
    );
    const targetConversationId =
      liveConversation?.id || createConversation(liveGroupId);
    const createdAt = nowIso();
    addChatMessage(
      {
        id: createId("chat"),
        role: "user",
        content: "",
        createdAt,
        language: responseLanguage,
        dialect: responseDialect,
        voiceOnly: true,
        voiceTranscript: voiceInputLabel,
        emptyAudio: true,
        audioDataUrl,
        audioDurationMs:
          typeof audioDurationMs === "number"
            ? audioDurationMs
            : 0
      },
      targetConversationId
    );
    const emptyAudioReplyId = createId("chat");
    addChatMessage(
      {
        id: emptyAudioReplyId,
        role: "assistant",
        content: reply,
        createdAt: nowIso(),
        language: responseLanguage,
        dialect: responseDialect,
        answerMode: "quick",
        followUpContext: "none"
      },
      targetConversationId
    );
    setView("conversation");
    setInput("");
    setSpeechNotice(reply);
    autoScrollRef.current = true;
    setShowScrollToBottom(false);
    autoSpeakAnswer(
      emptyAudioReplyId,
      reply,
      responseLanguage,
      responseDialect
    );
  }

  async function submitQuestion(
    question = input,
    autoScroll = true,
    options?: SubmitQuestionOptions
  ) {
    if (sendingRef.current) return;
    sendingRef.current = true;
    regenerationTargetIdRef.current =
      options?.regenerateMessageId || "";
    setSending(true);
    beginChatGeneration();
    try {
      await generateQuestionAnswer(question, autoScroll, options);
    } catch {
      const state = useAppStore.getState();
      const regenerationTargetId =
        options?.regenerateMessageId ||
        regenerationTargetIdRef.current;
      const conversation =
        (regenerationTargetId
          ? state.conversations.find((item) =>
              item.messages.some(
                (message) =>
                  message.id === regenerationTargetId
              )
            )
          : undefined) ||
        state.conversations.find(
          (item) => item.id === state.activeConversationId
        );
      const replaceId =
        streamingMessageIdRef.current ||
        regenerationTargetId ||
        "";
      const pending = conversation?.messages.find(
        (message) => message.id === replaceId
      );
      const fallback = translateStaticText(
        "回答没有完成，请稍后重试或点击“重新生成”。",
        getAppLocale()
      );
      let spokenId = "";
      let spokenText = "";
      if (conversation && pending) {
        const partial = pending.content.trim();
        const content = partial
          ? `${partial}\n\n_${fallback}_`
          : fallback;
        state.replaceChatMessage(
          pending.id,
          {
            ...pending,
            pending: false,
            followUpContext: "none",
            content
          },
          conversation.id
        );
        spokenId = pending.id;
        spokenText = cleanAnswerForChat(content);
      } else if (conversation && !regenerationTargetId) {
        const fallbackId = createId("chat");
        state.addChatMessage(
          {
            id: fallbackId,
            role: "assistant",
            content: fallback,
            createdAt: nowIso(),
            answerMode: "quick",
            followUpContext: "none"
          },
          conversation.id
        );
        spokenId = fallbackId;
        spokenText = fallback;
      }
      if (spokenId) {
        autoSpeakAnswer(
          spokenId,
          spokenText,
          getAppLocale()
        );
      } else {
        setSpeechNotice(fallback);
      }
    } finally {
      endChatGeneration();
      sendingRef.current = false;
      regenerationTargetIdRef.current = "";
      abortControllerRef.current = null;
      streamingMessageIdRef.current = "";
      setStreamingMessageId("");
      setStages([]);
      setSending(false);
      autoScrollRef.current = false;
      const contextualFollowUp =
        pendingContextFollowUpRef.current;
      pendingContextFollowUpRef.current = null;
      if (contextualFollowUp) {
        window.setTimeout(() => {
          void submitQuestion(
            contextualFollowUp.question,
            true,
            contextualFollowUp.options
          );
        }, 0);
      }
    }
  }

  async function generateQuestionAnswer(
    question = input,
    autoScroll = true,
    options?: SubmitQuestionOptions
  ) {
    const spokenQuestion = normalizeDialogueInput(question);
    const clean =
      normalizeDialogueInput(
        stripWakePhrase(spokenQuestion) || spokenQuestion
      ) || spokenQuestion;
    const answerModeForTurn =
      options?.answerModeOverride ?? answerMode;
    const composerSkillForTurn =
      options?.composerSkillOverride === null
        ? undefined
        : options?.composerSkillOverride ?? composerSkill;
    const dialogueSubject = detectDialogueSubject(clean);
    const responseLanguage = resolveInputLanguage(clean, activeLocale);
    const responseDialect =
      responseLanguage === "zh-CN"
        ? options?.dialectOverride ?? activeDialect
        : "mandarin";
    const responseCustomDialectName =
      responseLanguage === "zh-CN"
        ? options?.dialectNameOverride ||
          (responseDialect === "custom"
            ? getCustomDialectName()
            : "")
        : "";
    const contextualLead =
      options?.contextQuestion &&
      options.contextModeLabel
        ? translateStaticText(
            "好的，已按{mode}重新说明，并接着刚才关于“{question}”的问题回答。",
            responseLanguage,
            {
              mode: translateStaticText(
                options.contextModeLabel,
                responseLanguage
              ),
              question: shortenContextQuestion(
                options.contextQuestion
              )
            }
          )
        : "";
    const withContextLead = (content: string) =>
      contextualLead && content.trim()
        ? `${contextualLead}\n\n${content}`
        : content;
    const needsLocalizedTurn = needsLocalizedAnswerFor(
      responseLanguage,
      responseDialect
    );
    const ruleQuestion = localizeQueryForRuleAnalysis(
      clean,
      responseLanguage
    );
    const automaticMultiDrugSkill =
      !composerSkillForTurn &&
      shouldUseMultiDrugReviewAutomatically(ruleQuestion);
    const activeSkill: ChatSkill | undefined =
      composerSkillForTurn ??
      (automaticMultiDrugSkill ? "multi-drug" : undefined);
    if (!clean) return;
    const regenerateMessageId = options?.regenerateMessageId;
    const isRegeneration = Boolean(regenerateMessageId);
    const regenerationSeed = isRegeneration
      ? (regenerationVariationRef.current += 1)
      : 0;
    const runId = generationRunRef.current + 1;
    generationRunRef.current = runId;
    const generationController = new AbortController();
    abortControllerRef.current = generationController;
    const hasExplicitMedicationIntent =
      Boolean(activeSkill) ||
      hasMedicationTopicIntent(ruleQuestion) ||
      /药名|药物|药盒|处方|剂量|用量|服用|吃药|停药|副作用|不良反应|治疗/.test(
        `${clean} ${ruleQuestion}`
      );
    const liveConversation = useAppStore
      .getState()
      .conversations.find(
        (conversation) =>
          conversation.id === useAppStore.getState().activeConversationId
      );
    const liveGroupId = currentCreationGroupId(
      liveConversation?.groupId
    );
    if (!isRegeneration && !liveConversation) {
      createConversation(liveGroupId);
    }
    setView("conversation");
    autoScrollRef.current = autoScroll;
    if (!isRegeneration) setInput("");
    setSending(true);
    setStreamingMessageId("");
    streamingMessageIdRef.current = "";
    streamTraceRef.current = [];
    const targetConversationId =
      useAppStore.getState().activeConversationId ||
      createConversation(liveGroupId);
    const voiceOnly = options?.voiceOnly === true;
    const userMessage: ChatMessage = {
      id: isRegeneration
        ? `${regenerateMessageId}-question`
        : createId("chat"),
      role: "user",
      content:
        voiceOnly && options?.voiceAudioDataUrl
          ? ""
          : voiceOnly
            ? translateStaticText(
                "语音输入（不转文字）",
                responseLanguage
              )
            : clean,
      language: responseLanguage,
      dialect: responseDialect,
      dialectName:
        responseCustomDialectName || undefined,
      voiceOnly: voiceOnly || undefined,
      voiceTranscript: voiceOnly ? clean : undefined,
      audioDataUrl:
        voiceOnly && options?.voiceAudioDataUrl
          ? options.voiceAudioDataUrl
          : undefined,
      audioDurationMs:
        voiceOnly &&
        typeof options?.voiceAudioDurationMs === "number"
          ? options.voiceAudioDurationMs
          : undefined,
      createdAt: nowIso()
    };
    if (
      !isRegeneration &&
      !options?.skipUserMessage
    ) {
      addChatMessage(userMessage, targetConversationId);
    }
    const regenerationTargetMessage = isRegeneration
      ? liveConversation?.messages.find(
          (message) => message.id === regenerateMessageId
        )
      : undefined;
    const previousAnswerForRegeneration =
      options?.previousAnswer ||
      regenerationTargetMessage?.content ||
      "";
    if (
      isRegeneration &&
      regenerateMessageId &&
      regenerationTargetMessage
    ) {
      replaceChatMessage(
        regenerateMessageId,
        {
          ...regenerationTargetMessage,
          content: "",
          riskCheck: undefined,
          pending: true,
          followUpContext: "none"
        },
        targetConversationId
      );
      setStreamingMessageId(regenerateMessageId);
      streamingMessageIdRef.current =
        regenerateMessageId;
    }
    const commitAssistantMessage = (
      message: ChatMessage,
      conversationId: string
    ): string => {
      const messageWithContext = options?.contextQuestion
        ? {
            ...message,
            contextQuestion: options.contextQuestion
          }
        : message;
      const contentWithContext = withContextLead(
        messageWithContext.content
      );
      const preparedMessage =
        isRegeneration && responseLanguage === "zh-CN"
          ? {
              ...messageWithContext,
              content: varyRegeneratedAnswer(
                contentWithContext,
                answerModeForTurn,
                clean,
                regenerationSeed,
                {
                  companionTone:
                    message.followUpContext === "daily",
                  previousAnswer:
                    previousAnswerForRegeneration || undefined
                }
              )
            }
          : {
              ...messageWithContext,
              content: contentWithContext
            };
      if (!isRegeneration || !regenerateMessageId) {
        addChatMessage(preparedMessage, conversationId);
        return preparedMessage.id;
      }
      const replacement: ChatMessage = {
        ...preparedMessage,
        id: regenerateMessageId,
        createdAt:
          regenerationTargetMessage?.createdAt ||
          preparedMessage.createdAt,
        pending: false
      };
      replaceChatMessage(
        regenerateMessageId,
        replacement,
        conversationId
      );
      return regenerateMessageId;
    };

    const currentMemories =
      useAppStore.getState().preferences.assistantMemories ?? [];
    const memoryReply = handleLongTermMemoryRequest(
      currentMemories,
      clean,
      profile.name,
      responseLanguage
    );
    if (memoryReply) {
      if (
        memoryReply.changed &&
        memoryReply.items
      ) {
        const timestamp =
          nextLongTermMemoryTimestamp(
            useAppStore.getState().preferences
              .assistantMemoryUpdatedAt
          );
        const tombstones = {
          ...normalizeLongTermMemoryTombstones(
            useAppStore.getState().preferences
              .assistantMemoryTombstones
          )
        };
        for (const id of memoryReply.removedIds || []) {
          tombstones[id] = timestamp;
        }
        updatePreferences({
          assistantMemories: memoryReply.items,
          assistantMemoryUpdatedAt: timestamp,
          assistantMemoryTombstones: tombstones
        });
      }
      pendingHighRiskRef.current = null;
      setPendingGuidedOperation(null);
      const memoryId = commitAssistantMessage(
        {
          id: isRegeneration
            ? regenerateMessageId!
            : createId("chat"),
          role: "assistant",
          content: memoryReply.message,
          createdAt: nowIso(),
          language: responseLanguage,
          dialect: responseDialect,
          dialectName:
            responseCustomDialectName || undefined,
          answerMode: "quick",
          followUpContext: "page-command"
        },
        targetConversationId
      );
      setStages([]);
      setSending(false);
      autoScrollRef.current = autoScroll;
      autoSpeakAnswer(
        memoryId,
        memoryReply.message,
        responseLanguage,
        responseDialect,
        responseCustomDialectName,
        voiceOnly
      );
      return;
    }
    if (!isRegeneration) {
      const captured = captureLongTermMemories(
        currentMemories,
        clean,
        responseLanguage
      );
      if (captured.added.length) {
        updatePreferences({
          assistantMemories: captured.items,
          assistantMemoryUpdatedAt:
            nextLongTermMemoryTimestamp(
              useAppStore.getState().preferences
                .assistantMemoryUpdatedAt
            )
        });
      }
    }

    let highRiskReply:
      | {
          responseKey: string;
          values?: Record<string, string>;
          callPhone?: string;
        }
      | undefined;
    const pendingHighRisk = pendingHighRiskRef.current;
    const confirmationReply = parseConfirmationReply(clean);
    if (pendingHighRisk) {
      if (confirmationReply === "cancel") {
        pendingHighRiskRef.current = null;
        highRiskReply = {
          responseKey:
            "好的，不做了，您不用着急，我们保持原来的记录。"
        };
      } else if (
        confirmationReply === "confirm" ||
        confirmationReply === "final-confirm"
      ) {
        if (pendingHighRisk.stage === 1) {
          pendingHighRisk.stage = 2;
          highRiskReply = {
            responseKey:
              "知道您已经确认了，您别着急，我陪您慢慢核对。为了确保没有听错，请再说一次“确认执行”，我才会{action}；如果不想做，直接说“取消”也可以。",
            values: {
              action: describeHighRiskAction(
                pendingHighRisk.action,
                responseLanguage
              )
            }
          };
        } else if (confirmationReply === "final-confirm") {
          highRiskReply = executeHighRiskAction(
            pendingHighRisk.action,
            responseLanguage
          );
          pendingHighRiskRef.current = null;
        } else {
          highRiskReply = {
            responseKey:
              "您已经确认过了，不用着急，我再陪您核对最后一次。请说“确认执行”；如果累了，直接说“取消”，我们就先不做。"
          };
        }
      } else {
        // Any unrelated turn safely clears an unfinished high-risk action.
        pendingHighRiskRef.current = null;
      }
    }

    if (!highRiskReply) {
      const liveState = useAppStore.getState();
      const parsedHighRisk = parseHighRiskCommand(clean, {
        medications: liveState.medications,
        doseEvents: liveState.doseEvents,
        contacts: liveState.emergencyContacts,
        timeZone: liveState.profile.timeZone
      });
      if (parsedHighRisk?.kind === "clarify") {
        highRiskReply = {
          responseKey: parsedHighRisk.responseKey
        };
      } else if (parsedHighRisk?.kind === "action") {
        setPendingGuidedOperation(null);
        pendingHighRiskRef.current = {
          action: parsedHighRisk.action,
          stage: 1
        };
        highRiskReply = {
          responseKey:
            "您别着急，我先陪您核对。您要求{action}。因为这会修改真实记录，确认无误后请说“确认”；不想做就说“取消”。",
          values: {
            action: describeHighRiskAction(
              parsedHighRisk.action,
              responseLanguage
            )
          }
        };
      }
    }

    if (highRiskReply) {
      const replyText = translateStaticText(
        highRiskReply.responseKey,
        responseLanguage,
        highRiskReply.values
      );
      const replyId = commitAssistantMessage(
        {
          id: isRegeneration
            ? regenerateMessageId!
            : createId("chat"),
          role: "assistant",
          content: replyText,
          createdAt: nowIso(),
          language: responseLanguage,
          dialect: responseDialect,
          dialectName:
            responseCustomDialectName || undefined,
          answerMode: "quick",
          followUpContext:
            pendingHighRiskRef.current ||
            highRiskReply.responseKey.includes("确认")
              ? "confirmation"
              : "page-command"
        },
        targetConversationId
      );
      setStages([]);
      setSending(false);
      autoScrollRef.current = autoScroll;
      autoSpeakAnswer(
        replyId,
        replyText,
        responseLanguage,
        responseDialect,
        responseCustomDialectName,
        voiceOnly
      );
      if (highRiskReply.callPhone) {
        const phone = highRiskReply.callPhone;
        window.setTimeout(() => {
          window.location.href = `tel:${phone}`;
        }, 900);
      }
      return;
    }

    // 吃药提醒开关与“停止/不需要了”属于即时设置，不等二次确认，
    // 也不应先被引导流程拦住；说话里带了“小智小智”前缀也能识别。
    const immediatePageCommand = parseElderPageCommand(
      clean,
      { learnedDialects }
    );
    const pendingOperationBeforeImmediate =
      pendingGuidedOperationRef.current;
    const cancellingPendingOperation = Boolean(
      pendingOperationBeforeImmediate &&
        parseGuidedOperationReply(
          clean,
          pendingOperationBeforeImmediate
        )?.kind === "cancel"
    );
    if (
      immediatePageCommand &&
      (immediatePageCommand.type === "reminders" ||
        immediatePageCommand.type === "stop-continuous") &&
      !cancellingPendingOperation
    ) {
      setPendingGuidedOperation(null);
      pendingHighRiskRef.current = null;
      const immediateResult = executePageCommand(immediatePageCommand);
      const immediateReply = translateStaticText(
        immediateResult.responseKey,
        responseLanguage,
        immediateResult.values
      );
      const immediateId = commitAssistantMessage(
        {
          id: isRegeneration
            ? regenerateMessageId!
            : createId("chat"),
          role: "assistant",
          content: immediateReply,
          createdAt: nowIso(),
          language: responseLanguage,
          dialect: responseDialect,
          dialectName: responseCustomDialectName || undefined,
          answerMode: "quick",
          followUpContext: "page-command"
        },
        targetConversationId
      );
      setStages([]);
      setSending(false);
      autoScrollRef.current = autoScroll;
      if (
        immediatePageCommand.type !== "stop-continuous" ||
        !isSilentSpeechStopCommand(clean)
      ) {
        autoSpeakAnswer(
          immediateId,
          immediateReply,
          responseLanguage,
          responseDialect,
          responseCustomDialectName,
          voiceOnly
        );
      }
      return;
    }

    let guidedReply:
      | {
          responseKey: string;
          values?: Record<string, string>;
          navigatePath?: string;
          contextQuestion?: string;
          followUpContext?:
            | "guided-operation"
            | "page-command"
            | "none";
        }
      | undefined;
    const pendingGuided = pendingGuidedOperationRef.current;
    if (pendingGuided) {
      if (
        pendingGuided.type === "send-family-message" &&
        pendingGuided.stage === "await-message"
      ) {
        const cancelReply = parseGuidedOperationReply(
          clean,
          pendingGuided
        );
        if (cancelReply?.kind === "cancel") {
          setPendingGuidedOperation(null);
          guidedReply = {
            responseKey:
              "好的，不发了，保持原来的设置。",
            followUpContext: "none"
          };
        } else if (
          cancelReply?.kind === "reject"
        ) {
          setPendingGuidedOperation(pendingGuided);
          guidedReply = {
            responseKey:
              "好的，请直接说出您真正要发给{recipient}的内容。",
            values: {
              recipient:
                pendingGuided.recipientLabel
            },
            followUpContext: "guided-operation"
          };
        } else {
          const message = clean.trim().slice(0, 500);
          if (message) {
            const confirmedOperation: GuidedOperation = {
              ...pendingGuided,
              message,
              stage: "confirm"
            };
            setPendingGuidedOperation(confirmedOperation);
            guidedReply = guidedOperationPrompt(
              confirmedOperation
            );
          } else {
            setPendingGuidedOperation(null);
          }
        }
      } else {
      const guidedResponse = parseGuidedOperationReply(
        clean,
        pendingGuided
      );
      if (guidedResponse?.kind === "cancel") {
        setPendingGuidedOperation(null);
        guidedReply = {
          responseKey:
            "好的，不做了，保持原来的设置。",
          followUpContext: "none"
        };
      } else if (
        guidedResponse?.kind === "reject" &&
        pendingGuided.type ===
          "send-family-message" &&
        pendingGuided.stage === "confirm"
      ) {
        const revisedOperation: GuidedOperation = {
          ...pendingGuided,
          message: "",
          stage: "await-message"
        };
        setPendingGuidedOperation(
          revisedOperation
        );
        guidedReply = {
          responseKey:
            "好的，这条内容不发送。请重新告诉我您真正要发给{recipient}的内容。",
          values: {
            recipient:
              pendingGuided.recipientLabel
          },
          followUpContext: "guided-operation"
        };
      } else if (
        guidedResponse?.kind === "reject"
      ) {
        setPendingGuidedOperation(null);
        guidedReply = {
          responseKey:
            "好的，不做了，保持原来的设置。",
          followUpContext: "none"
        };
      } else if (
        guidedResponse?.kind === "choose" &&
        pendingGuided.type === "add-medication"
      ) {
        const confirmedOperation: GuidedOperation = {
          type: "add-medication",
          mode: guidedResponse.mode,
          stage: "confirm"
        };
        setPendingGuidedOperation(confirmedOperation);
        guidedReply = guidedOperationPrompt(confirmedOperation);
      } else if (
        guidedResponse?.kind === "choose-voice" &&
        pendingGuided.type === "select-voice"
      ) {
        const confirmedOperation: GuidedOperation = {
          type: "select-voice",
          voiceMode: guidedResponse.voiceMode,
          stage: "confirm"
        };
        setPendingGuidedOperation(confirmedOperation);
        guidedReply = guidedOperationPrompt(confirmedOperation);
      } else if (guidedResponse?.kind === "confirm") {
        setPendingGuidedOperation(null);
        const executed = await executeGuidedOperation(
          pendingGuided
        );
        const isModeOrSkillChange =
          pendingGuided.type === "set-answer-mode" ||
          pendingGuided.type === "set-composer-skill";
        const contextQuestion =
          isModeOrSkillChange && !isRegeneration
            ? recentContextQuestion(
                liveConversation?.messages ?? []
              )
            : "";
        if (contextQuestion) {
          const answerModeOverride =
            pendingGuided.type === "set-answer-mode"
              ? pendingGuided.mode
              : undefined;
          const composerSkillOverride =
            pendingGuided.type === "set-composer-skill"
              ? pendingGuided.skill === "auto"
                ? null
                : pendingGuided.skill
              : undefined;
          const contextModeLabel =
            pendingGuided.type === "set-answer-mode" ||
            pendingGuided.type === "set-composer-skill"
              ? pendingGuided.label
              : "";
          pendingContextFollowUpRef.current = {
            question: contextQuestion,
            options: {
              skipUserMessage: true,
              answerModeOverride,
              composerSkillOverride,
              contextQuestion,
              contextModeLabel
            }
          };
          return;
        }
        guidedReply = {
          ...executed,
          followUpContext:
            isModeOrSkillChange
              ? "page-command"
              : "guided-operation"
        };
      } else {
        setPendingGuidedOperation(null);
      }
      }
    }

    if (!guidedReply) {
      const familyCommand = parseFamilyMessageOperation(
        clean,
        useAppStore.getState().emergencyContacts
      );
      if (familyCommand?.kind === "clarify") {
        guidedReply = {
          responseKey: familyCommand.responseKey,
          followUpContext: "none"
        };
      } else if (familyCommand?.kind === "operation") {
        const familyState = useAppStore.getState();
        const senderAccount = familyState.accounts.find(
          (account) =>
            account.id === familyState.sessionAccountId
        );
        let operation = familyCommand.operation;
        if (senderAccount?.sessionToken) {
          const targetAccount =
            findFamilyAccountForRecipient(
              familyState.accounts,
              familyState.familyCode,
              {
                recipientAccountId:
                  operation.recipientAccountId,
                recipientName:
                  operation.recipientName,
                recipientLabel:
                  operation.recipientLabel
              }
            );
          if (!targetAccount) {
            guidedReply = {
              responseKey:
                "没有找到与{recipient}绑定的家属账号，暂时不能定向发送。请先在家属账号管理中完成绑定。",
              values: {
                recipient: operation.recipientLabel
              },
              followUpContext: "none"
            };
          } else {
            operation = {
              ...operation,
              recipientAccountId:
                targetAccount.serverAccountId ||
                targetAccount.id
            };
          }
        }
        if (!guidedReply) {
          setPendingGuidedOperation(operation);
          guidedReply = guidedOperationPrompt(
            operation
          );
        }
      } else {
        const guidedOperation = parseGuidedOperation(clean);
        if (guidedOperation) {
          setPendingGuidedOperation(guidedOperation);
          guidedReply = guidedOperationPrompt(guidedOperation);
        }
      }
    }

    let pageCommand: ElderPageCommand | undefined;
    if (!guidedReply) {
      pageCommand = parseElderPageCommand(clean, {
        learnedDialects:
          useAppStore.getState().preferences.learnedDialects ??
          []
      });
      const confirmationOperation: GuidedOperation | undefined =
        pageCommand?.type === "answer-mode"
          ? {
              type: "set-answer-mode",
              mode: pageCommand.mode,
              label: pageCommand.label,
              stage: "confirm"
            }
          : pageCommand?.type === "composer-skill"
            ? {
                type: "set-composer-skill",
                skill: pageCommand.skill,
                label: pageCommand.label,
                stage: "confirm"
              }
            : undefined;
      if (confirmationOperation) {
        pendingHighRiskRef.current = null;
        setPendingGuidedOperation(confirmationOperation);
        const prompt = guidedOperationPrompt(
          confirmationOperation
        );
        const contextQuestion = recentContextQuestion(
          liveConversation?.messages ?? []
        );
        guidedReply = contextQuestion
          ? {
              ...prompt,
              contextQuestion
            }
          : prompt;
      }
    }

    if (guidedReply) {
      const guidedBody = translateStaticText(
        guidedReply.responseKey,
        responseLanguage,
        guidedReply.values
      );
      const replyText = guidedReply.contextQuestion
        ? `${translateStaticText(
            "我接着刚才关于“{question}”的问题。",
            responseLanguage,
            {
              question: shortenContextQuestion(
                guidedReply.contextQuestion
              )
            }
          )}\n\n${guidedBody}`
        : guidedBody;
      const replyId = commitAssistantMessage(
        {
          id: isRegeneration
            ? regenerateMessageId!
            : createId("chat"),
          role: "assistant",
          content: replyText,
          createdAt: nowIso(),
          language: responseLanguage,
          dialect: responseDialect,
          dialectName:
            responseCustomDialectName || undefined,
          answerMode: "quick",
          followUpContext:
            guidedReply.followUpContext ??
            "guided-operation"
        },
        targetConversationId
      );
      setStages([]);
      setSending(false);
      autoScrollRef.current = autoScroll;
      autoSpeakAnswer(
        replyId,
        replyText,
        responseLanguage,
        responseDialect,
        responseCustomDialectName,
        voiceOnly
      );
      if (guidedReply.navigatePath) {
        const path = guidedReply.navigatePath;
        window.setTimeout(() => navigate(path), 650);
      }
      return;
    }

    if (pageCommand) {
      const commandResult = executePageCommand(pageCommand);
      const commandDialect =
        responseLanguage === "zh-CN"
          ? commandResult.dialect ?? responseDialect
          : "mandarin";
      const commandDialectName =
        responseLanguage === "zh-CN"
          ? commandResult.dialectName ??
            responseCustomDialectName
          : "";
      const commandValues =
        pageCommand.type === "navigate" &&
        commandResult.values?.page
          ? {
              ...commandResult.values,
              page: translateStaticText(
                commandResult.values.page,
                responseLanguage
              )
            }
          : commandResult.values;
      const commandReply = translateStaticText(
        commandResult.responseKey,
        responseLanguage,
        commandValues
      );
      const commandMessageId = commitAssistantMessage(
        {
          id: isRegeneration
            ? regenerateMessageId!
            : createId("chat"),
          role: "assistant",
          content: commandReply,
          createdAt: nowIso(),
          language: responseLanguage,
          dialect: commandDialect,
          dialectName:
            commandDialectName || undefined,
          answerMode: "quick",
          followUpContext:
            pageCommand.type === "chat-mode" &&
            pageCommand.enabled
              ? "daily"
              : "page-command"
        },
        targetConversationId
      );
      setStages([]);
      setSending(false);
      autoScrollRef.current = autoScroll;
      if (
        pageCommand.type !== "stop-continuous" ||
        !isSilentSpeechStopCommand(clean)
      ) {
        autoSpeakAnswer(
          commandMessageId,
          commandReply,
          responseLanguage,
          commandDialect,
          commandDialectName,
          voiceOnly
        );
      }
      return;
    }

    const capabilityReply = buildAssistantHelpReply(
      clean,
      profile.name,
      responseLanguage
    );
    if (capabilityReply) {
      const capabilityId = commitAssistantMessage(
        {
          id: isRegeneration
            ? regenerateMessageId!
            : createId("chat"),
          role: "assistant",
          content: capabilityReply,
          createdAt: nowIso(),
          language: responseLanguage,
          dialect: responseDialect,
          dialectName:
            responseCustomDialectName || undefined,
          answerMode: "quick",
          followUpContext: "page-command"
        },
        targetConversationId
      );
      setStages([]);
      setSending(false);
      autoScrollRef.current = autoScroll;
      autoSpeakAnswer(
        capabilityId,
        capabilityReply,
        responseLanguage,
        responseDialect,
        responseCustomDialectName,
        voiceOnly
      );
      return;
    }

    const activeMedications = medications.filter(
      (medication) => medication.status === "active"
    );
    const stateAfterMessage = useAppStore.getState();
    const currentConversation = stateAfterMessage.conversations.find(
      (conversation) =>
        conversation.id === stateAfterMessage.activeConversationId
    );
    const regeneration = isRegeneration
      ? resolveChatRegeneration(
          currentConversation?.messages ?? [],
          regenerateMessageId!
        )
      : null;
    const regenerationTargetIsLatest =
      !isRegeneration ||
      !regeneration ||
      regeneration.targetIndex ===
        (currentConversation?.messages.length ?? 0) - 1;
    const currentProfileSignature =
      healthProfileSignature(profile);
    const profileChangedSinceConversation =
      Boolean(
        currentConversation?.healthProfileSignature &&
          currentConversation.healthProfileSignature !==
            currentProfileSignature
      );
    const currentListQuestion =
      (dialogueSubject.kind === "self" ||
        dialogueSubject.kind === "unknown") &&
      isCurrentMedicationListQuestion(clean);
    const mentionedInactiveReferences =
      queryMentionsInactiveMedication(
        clean,
        inactiveMedicationTerms
      );
    const blockedInactiveReferences =
      inactiveMedicationTerms.filter(
        (reference) =>
          !mentionedInactiveReferences.includes(reference)
      );
    const rawPreviousMessages = isRegeneration
      ? regeneration?.historyMessages ?? []
      : (currentConversation?.messages ?? []).filter(
          (message) => message.id !== userMessage.id
        );
    const historyMessages =
      profileChangedSinceConversation ||
      currentListQuestion
        ? []
        : rawPreviousMessages.filter(
            (message) =>
              !textMentionsInactiveMedication(
                `${message.content} ${
                  message.voiceTranscript || ""
                }`,
                blockedInactiveReferences
              )
          );
    const previousMessages = historyMessages;
    const previousUserMessage = [...previousMessages]
      .reverse()
      .find((message) => message.role === "user");
    const previousAssistantMessage = [...previousMessages]
      .reverse()
      .find((message) => message.role === "assistant");
    const recentMemoryMessages = previousMessages
      .slice(-8)
      .map((message) => ({
        role: message.role,
        content:
          message.voiceTranscript || message.content
      }));
    const draftCandidate =
      currentConversation?.medicineContext ??
      stateAfterMessage.intakeDraft;
    const currentConversationDraft =
      currentListQuestion ||
      (draftCandidate?.name &&
        isInactiveMedicationReference(
          draftCandidate.name,
          blockedInactiveReferences
        ))
        ? undefined
        : draftCandidate;
    const rawTopicState = regenerationTargetIsLatest
      ? currentConversation?.topicState
      : undefined;
    const topicState = currentListQuestion
      ? undefined
      : rawTopicState
        ? {
            ...rawTopicState,
            medicineNames:
              rawTopicState.medicineNames.filter(
                (name) =>
                  !isInactiveMedicationReference(
                    name,
                    blockedInactiveReferences
                  )
              ),
            lastUserQuestion:
              textMentionsInactiveMedication(
                rawTopicState.lastUserQuestion,
                blockedInactiveReferences
              )
                ? ""
                : rawTopicState.lastUserQuestion,
            lastAssistantConclusion:
              profileChangedSinceConversation ||
              textMentionsInactiveMedication(
                rawTopicState.lastAssistantConclusion,
                blockedInactiveReferences
              )
                ? ""
                : rawTopicState.lastAssistantConclusion
          }
        : undefined;
    const dialogueState = buildDialogueState({
      query: clean,
      subject: dialogueSubject,
      medicineName:
        currentListQuestion ||
        dialogueSubject.kind === "other" ||
        dialogueSubject.kind === "mixed"
          ? undefined
          : currentConversationDraft?.name,
      currentMedicationNames: activeMedications.map(
        (medication) => medication.name
      ),
      includeAllCurrentMedications: currentListQuestion,
      topicState,
      recentMessages: recentMemoryMessages
    });
    const effectiveSubject = {
      kind: dialogueState.subject,
      ...(dialogueState.subjectLabel
        ? { label: dialogueState.subjectLabel }
        : {}),
      hasSelfReference:
        dialogueState.subject === "self" ||
        dialogueState.subject === "mixed",
      hasOtherReference:
        dialogueState.subject === "other" ||
        dialogueState.subject === "mixed"
    };
    const isOtherPersonQuestion =
      effectiveSubject.kind === "other" ||
      effectiveSubject.kind === "mixed";
    const safetyMedications = isOtherPersonQuestion
      ? []
      : activeMedications;
    const safetyProfile = subjectAwareProfile(
      profile,
      effectiveSubject
    );
    if (
      responseLanguage === "zh-CN" &&
      !isOtherPersonQuestion &&
      isHealthProfileQuery(clean)
    ) {
      const profileAnswer = buildHealthProfileAnswer(profile);
      const profileReplyId = commitAssistantMessage(
        {
          id: isRegeneration
            ? regenerateMessageId!
            : createId("chat"),
          role: "assistant",
          content: profileAnswer.message,
          createdAt: nowIso(),
          language: responseLanguage,
          dialect: responseDialect,
          dialectName: responseCustomDialectName || undefined,
          answerMode: "quick",
          riskCheck: profileAnswer.riskCheck,
          followUpContext: "medicine"
        },
        targetConversationId
      );
      setStages(
        profileAnswer.stages.map((stage) => ({
          ...stage,
          status: "done" as const
        }))
      );
      setSending(false);
      autoScrollRef.current = autoScroll;
      autoSpeakAnswer(
        profileReplyId,
        profileAnswer.message,
        responseLanguage,
        responseDialect,
        responseCustomDialectName,
        voiceOnly
      );
      return;
    }
    const ordinaryConversationCandidate =
      !hasExplicitMedicationIntent &&
      (isDailyConversationQuery(clean) ||
        isLocalizedDailyConversationQuery(clean, responseLanguage) ||
        hasCompanionChatIntent(clean) ||
        isContextualDailyReply(
          clean,
          previousAssistantMessage?.content
        ));
    const dailyConversation =
      chatModeEnabled &&
      (ordinaryConversationCandidate ||
        (!hasExplicitMedicationIntent &&
          canUseCompanionChat(clean)));
    const standardConversation =
      !chatModeEnabled && ordinaryConversationCandidate;
    const conversationOnlyTurn =
      dailyConversation || standardConversation;
    let contextualQuestion =
      conversationOnlyTurn
        ? clean
        : buildRecentConversationQuestion({
            query: clean,
            medicineName: isOtherPersonQuestion
              ? undefined
              : currentConversationDraft?.name,
            recentMessages: previousMessages.slice(-8).map((message) => ({
              role: message.role,
              content:
                message.voiceTranscript || message.content
            }))
          });
    if (
      !conversationOnlyTurn &&
      dialogueState.followUp &&
      dialogueState.activeMedicineNames.length
    ) {
      const topicMedicine = dialogueState.activeMedicineNames.find(
        (name) => !contextualQuestion.includes(name)
      );
      if (topicMedicine) {
        contextualQuestion = `${topicMedicine} ${contextualQuestion}`;
      }
    }
    const ruleContextualQuestion = localizeQueryForRuleAnalysis(
      contextualQuestion,
      responseLanguage
    );
    const responseHerb = conversationOnlyTurn
      ? undefined
      : findHerbsInText(ruleContextualQuestion)[0];
    const medicationActivityQuery =
      !conversationOnlyTurn &&
      !isOtherPersonQuestion &&
      isMedicationActivityQuery(ruleContextualQuestion);
    const generalKnowledgeQuery =
      !conversationOnlyTurn &&
      !medicationActivityQuery &&
      isGeneralKnowledgeQuestion(
        ruleContextualQuestion,
        Boolean(activeSkill)
      );
    const healthAdjacentGeneralQuery =
      generalKnowledgeQuery &&
      isHealthAdjacentQuestion(clean);
    const formatGeneralKnowledgeAnswer = (
      text: string
    ) =>
      needsLocalizedTurn || healthAdjacentGeneralQuery
        ? text
        : withGeneralKnowledgeNotice(text);
    const effectiveAnswerMode =
      conversationOnlyTurn
        ? "quick"
        : resolveAdaptiveAnswerMode(
            ruleContextualQuestion,
            answerModeForTurn
          );
    setThinkingLabel(
      dailyConversation
        ? "正在接着刚才的话题回答…"
        : standardConversation
          ? "正在组织正常回答…"
        : needsMedicationReview(ruleContextualQuestion, activeSkill)
          ? "正在结合上一轮问题核对用药安全…"
          : effectiveAnswerMode === "detailed"
            ? "正在整理详细解释…"
            : "正在思考并组织回答…"
    );
    const plannedTools =
      activeSkill === "multi-drug" ||
      conversationOnlyTurn ||
      medicationActivityQuery ||
      generalKnowledgeQuery ||
      Boolean(responseHerb)
      ? []
      : planAgentTools(
          ruleContextualQuestion,
          Boolean(
            currentConversationDraft?.name &&
              !isOtherPersonQuestion
          )
        );
    const agentRuns = runAgentPlan(plannedTools, {
      query: ruleContextualQuestion,
      profile: safetyProfile,
      medications: safetyMedications,
      answerMode: effectiveAnswerMode
    });
    const agentTrace = agentRuns.map((run) => ({
      id: `tool-${run.name}`,
      label: run.label,
      summary: run.summary,
      durationMs: run.durationMs
    }));
    let localResponse = responseHerb
      ? buildHerbChatResponse(
          responseHerb,
          ruleContextualQuestion,
          safetyMedications,
          safetyProfile,
          effectiveAnswerMode
        )
      : medicationActivityQuery
      ? buildMedicationActivityResponse(
          ruleContextualQuestion,
          safetyMedications,
          doseEvents,
          safetyProfile,
          new Date(),
          effectiveAnswerMode
        )
      : dailyConversation
      ? buildDailyConversationResponse(
          ruleContextualQuestion,
          safetyProfile,
          previousAssistantMessage?.content
        )
      : standardConversation
        ? buildStandardAssistantResponse(
            ruleContextualQuestion,
            safetyProfile,
            responseLanguage
          )
      : generalKnowledgeQuery
        ? buildGeneralKnowledgeResponse(
            ruleContextualQuestion,
            effectiveAnswerMode
          )
      : safetyResponseFromRuns(agentRuns) ??
        answerWithRules(
          ruleContextualQuestion,
          safetyMedications,
          safetyProfile,
          {
            answerMode: effectiveAnswerMode,
            subject: effectiveSubject
          }
        );
    const explicitSkillResponse = buildSkillResponse(
      activeSkill,
      ruleContextualQuestion,
      {
        profile: safetyProfile,
        medications: safetyMedications,
        currentMedicationNames: safetyMedications.map(
          (medication) => medication.name
        ),
        answerMode: effectiveAnswerMode
      }
    );
    if (explicitSkillResponse) localResponse = explicitSkillResponse;
    const catalogResponse =
      conversationOnlyTurn ||
        medicationActivityQuery ||
        generalKnowledgeQuery ||
        Boolean(responseHerb)
      ? null
      : catalogResponseFromRuns(agentRuns) ??
        answerFromDrugCatalog(
          ruleContextualQuestion,
          safetyProfile,
          safetyMedications.map((medication) => medication.name),
          undefined,
          effectiveAnswerMode
        );
    const analysisText = `${clean} ${ruleContextualQuestion}`;
    const mentionsCurrentMedication = activeMedications.some((medication) =>
      analysisText.includes(medication.name) ||
      analysisText.includes(medication.genericName) ||
      medication.ingredients.some((ingredient) =>
        analysisText.includes(ingredient)
      )
    );
    const catalogQuestionIntent =
      /(副作用|不良反应|禁忌|禁用|老人|老年|孕妇|孕期|哺乳|肾|肝|饮酒|喝酒|食物|饮食|开车|驾驶|嗜睡|储存|保存|过量|吃多|怎么吃|剂量|注意|价格|漏服)/.test(
      analysisText
      );
    if (
      !activeSkill &&
      !isOtherPersonQuestion &&
      catalogResponse &&
      (!mentionsCurrentMedication ||
        catalogQuestionIntent ||
        catalogResponse.riskCheck.level === "high")
    ) {
      localResponse = catalogResponse;
    }
    if (isKnowledgeGap(localResponse)) {
      setThinkingLabel("正在检索可追溯的公开资料并更新知识库…");
      try {
        const publicProfileContext = {
          age: safetyProfile.age,
          conditions: safetyProfile.conditions,
          allergies: safetyProfile.allergies,
          medicationNames: safetyMedications.map(
            (medication) => medication.name
          ),
          sex: safetyProfile.sex,
          heightCm: safetyProfile.heightCm,
          weightKg: safetyProfile.weightKg,
          kidneyFunction:
            safetyProfile.kidneyFunction,
          liverFunction:
            safetyProfile.liverFunction,
          swallowingDifficulty:
            safetyProfile.swallowingDifficulty,
          alcoholUse: safetyProfile.alcoholUse,
          medicalRecordSummary:
            safetyProfile.medicalRecordSummary
        };
        const publicKnowledge = await lookupPublicKnowledge(
          contextualQuestion,
          publicProfileContext
        );
        localResponse = buildPublicKnowledgeResponse(publicKnowledge, {
          ...publicProfileContext,
          answerMode: effectiveAnswerMode
        });
      } catch {
        const gapContext = {
          currentMedicationNames: safetyMedications.map(
            (medication) => medication.name
          ),
          age: safetyProfile.age,
          conditions: safetyProfile.conditions,
          allergies: safetyProfile.allergies,
          sourceChecked: "public" as const
        };
        const analysis = analyzeUnavailableQuestion(
          contextualQuestion,
          gapContext
        );
        const unavailable = buildUnavailableAnswerFromAnalysis(
          analysis,
          effectiveAnswerMode
        );
        localResponse = {
          ...localResponse,
          message: unavailable,
          riskCheck: {
            ...localResponse.riskCheck,
            title: analysis.heading,
            summary: analysis.conclusion,
            nextStep: analysis.nextStep,
            reasons: [
              "公开资料检索暂不可用",
              analysis.boundary,
              ...analysis.missing
                .slice(0, 3)
                .map((item) => `尚缺：${item}`)
            ]
          },
          groundingOnly: true
        };
      }
    }
    localResponse = applyHealthProfileContext(localResponse, safetyProfile, {
      query: contextualQuestion,
      dailyConversation: conversationOnlyTurn,
      generalKnowledge: generalKnowledgeQuery || Boolean(responseHerb),
      answerMode: effectiveAnswerMode
    });
    localResponse = localizeResponseFor(
      localResponse,
      responseLanguage,
      responseDialect
    );
    const groundingMessageForModel = localResponse.message;
    if (needsLocalizedTurn && !standardConversation) {
      localResponse = localizeFallbackResponse(
        localResponse,
        {
          query: contextualQuestion,
          medications: safetyMedications.map((medication) =>
            localizeMedicationForModel(medication, responseLanguage)
          ),
          generalKnowledge: generalKnowledgeQuery,
          dailyConversation,
          answerMode: effectiveAnswerMode,
          subject: effectiveSubject
        },
        {
          locale: responseLanguage,
          dialect: responseDialect,
          customDialectName: responseCustomDialectName
        }
      );
    }
    if (
      isRegeneration &&
      responseLanguage === "zh-CN" &&
      localResponse.groundingOnly
    ) {
      localResponse = {
        ...localResponse,
        message: varyRegeneratedAnswer(
          localResponse.message,
          effectiveAnswerMode,
          clean,
          regenerationSeed,
          {
            companionTone: dailyConversation,
            previousAnswer:
              previousAnswerForRegeneration || undefined
          }
        )
      };
    }
    const discomfortRegex =
      /(不舒服|头晕|难受|胸闷|恶心|心慌|side\s*effect|dizzy|nausea|uncomfortable|어지럽|메스꺼|불편|부작용)/i;
    if (
      !conversationOnlyTurn &&
      discomfortRegex.test(analysisText) &&
      searchParams.get("concern") !== "1"
    ) {
      const concernTitle =
        responseLanguage === "en-US"
          ? "The older adult reported feeling unwell"
          : responseLanguage === "ko-KR"
            ? "어르신이 몸이 불편하다고 알렸습니다"
            : "老人说身体不舒服";
      const concernMessage =
        responseLanguage === "en-US"
          ? `The older adult said: ${clean.slice(0, 80)}`
          : responseLanguage === "ko-KR"
            ? `어르신의 말: ${clean.slice(0, 80)}`
            : `老人说：${clean.slice(0, 80)}`;
      const alert = {
        id: createId("concern"),
        type: "concern" as const,
        title: concernTitle,
        message: concernMessage,
        createdAt: nowIso()
      };
      addFamilyAlert(alert);
      const concernState = useAppStore.getState();
      const concernAccount = concernState.accounts.find(
        (account) =>
          account.id === concernState.sessionAccountId
      );
      void sendConcernAlert({
        familyCode,
        elderName: profile.name,
        message: alert.message,
        token: concernAccount?.sessionToken
      }).catch(() => undefined);
    }
    setStages(
      [
        ...localResponse.stages,
        ...agentTrace.map((trace) => ({
          id: `trace-${trace.id}`,
          label: trace.label,
          status: "pending" as const
        }))
      ].map((stage, index) => ({
        ...stage,
        status: index === 0 ? "active" : "pending"
      }))
    );

    const localStageCount =
      localResponse.stages.length + agentTrace.length;
    for (let index = 0; index < localStageCount; index += 1) {
      await wait(260);
      if (
        generationRunRef.current !== runId ||
        generationController.signal.aborted
      ) {
        return;
      }
      setStages((current) =>
        current.map((stage, stageIndex) => ({
          ...stage,
          status:
            stageIndex < index + 1
              ? "done"
              : stageIndex === index + 1
                ? "active"
                : "pending"
        }))
      );
    }

    let response: AssistantResponse = localResponse;
    let streamedAssistantMessageId = "";
    const speechPreferences = useAppStore.getState().preferences;
    const shouldPreloadSpeech =
      voiceOnly ||
      (useAppStore.getState().profile.voiceEnabled &&
        speechPreferences.soundEnabled);
    const otherQuestionText = [
      clean,
      previousUserMessage?.voiceTranscript || "",
      previousUserMessage?.content || ""
    ]
      .join(" ")
      .toLowerCase();
    const privateMedicationTermsForOther =
      effectiveSubject.kind === "other"
        ? Array.from(
            new Set(
              activeMedications.flatMap((medication) => [
                medication.name,
                medication.genericName,
                ...medication.ingredients
              ])
            )
          )
            .map((term) => term.trim())
            .filter(
              (term) =>
                term.length >= 2 &&
                !otherQuestionText.includes(
                  term.toLowerCase()
                )
            )
        : [];
    if (
      (needsLocalizedTurn || !localResponse.groundingOnly) &&
      localResponse.riskCheck.level !== "emergency"
    ) {
      streamedAssistantMessageId =
        regenerateMessageId || createId("chat");
      const existingMessage = isRegeneration
        ? currentConversation?.messages.find(
            (message) => message.id === regenerateMessageId
          )
        : undefined;
      const streamedMessage: ChatMessage = {
        id: streamedAssistantMessageId,
        role: "assistant",
        content: "",
        createdAt: existingMessage?.createdAt || nowIso(),
        language: responseLanguage,
        dialect: responseDialect,
        dialectName: responseCustomDialectName || undefined,
        answerMode: effectiveAnswerMode,
        pending: true,
        contextQuestion: options?.contextQuestion,
        followUpContext: dailyConversation
          ? "daily"
          : standardConversation
            ? "standard"
            : "medicine"
      };
      if (isRegeneration) {
        replaceChatMessage(
          streamedAssistantMessageId,
          streamedMessage,
          targetConversationId
        );
      } else {
        addChatMessage(streamedMessage, targetConversationId);
      }
      setStreamingMessageId(streamedAssistantMessageId);
      streamingMessageIdRef.current = streamedAssistantMessageId;
      let speechPreloadStarted = false;
      let timedOut = false;
      const streamTimeoutMs = dailyConversation
        ? 30000
        : effectiveAnswerMode === "detailed"
          ? 30000
          : effectiveAnswerMode === "safety"
            ? 20000
            : 14000;
      let timeout = 0;
      let removeAbortListener: () => void = () => {};
      const interrupted = new Promise<never>((_, reject) => {
        const onAbort = () =>
          reject(
            new DOMException(
              "回答生成已中断",
              "AbortError"
            )
          );
        if (generationController.signal.aborted) {
          onAbort();
          return;
        }
        generationController.signal.addEventListener(
          "abort",
          onAbort,
          { once: true }
        );
        removeAbortListener = () =>
          generationController.signal.removeEventListener(
            "abort",
            onAbort
          );
        timeout = window.setTimeout(() => {
          timedOut = true;
          generationController.abort();
          onAbort();
        }, streamTimeoutMs);
      });
      try {
        const streamed = localizeAnswerFor(await Promise.race([
          streamAssistantAnswer(
          {
            query: clean,
            profile: safetyProfile,
            medications: safetyMedications.map((medication) =>
              localizeMedicationForModel(
                medication,
                responseLanguage
              )
            ),
            subjectContext: {
              kind: effectiveSubject.kind,
              label: effectiveSubject.label
            },
            dialogueState,
            evidence: localResponse.riskCheck.sourceIds,
            riskLevel: localResponse.riskCheck.level,
            groundingText: generalKnowledgeQuery
              ? healthAdjacentGeneralQuery
                ? "这是与健康、生活习惯相关的问题，请直接、可靠地回答；如果涉及用药安全，应说明需要结合具体药名、剂量和个人情况。"
                : "这是与健康用药无关的一般常识问题，请直接、可靠地回答当前问题。"
              : groundingMessageForModel,
            skill: generalKnowledgeQuery
              ? "general-knowledge"
              : dailyConversation
                ? "daily-chat"
                : activeSkill,
            skillLabel: generalKnowledgeQuery
              ? "一般常识"
              : dailyConversation
              ? "日常陪伴"
              : composerSkills.find((item) => item.id === activeSkill)
                  ?.label,
            answerMode: effectiveAnswerMode,
            variationSeed: isRegeneration
              ? regenerationSeed
              : undefined,
            previousAnswer: isRegeneration
              ? previousAnswerForRegeneration || undefined
              : undefined,
            companionMode: chatModeEnabled,
            locale: responseLanguage,
            dialect: responseDialect,
            customDialectName: responseCustomDialectName,
            modelToolPlanning:
              plannedTools.length > 0 &&
              !conversationOnlyTurn &&
              !generalKnowledgeQuery &&
              !responseHerb,
            agentTrace,
            history: historyMessages
              .filter(
                (message) =>
                  message.role === "user" || message.role === "assistant"
              )
              .slice(-10)
              .map((message) => ({
                role: message.role,
                content: (
                  message.voiceTranscript || message.content
                ).slice(0, 1000)
              })),
            longTermMemory: getLongTermMemoryPromptLines(
              useAppStore.getState().preferences
                .assistantMemories ?? []
            )
          },
          {
            onDelta: (_delta, nextFullText) => {
              if (
                !speechPreloadStarted &&
                shouldPreloadSpeech
              ) {
                const preview = localizeAnswerFor(
                  cleanAnswerForChat(nextFullText, {
                    allowCompanionTone: dailyConversation
                  }),
                  responseLanguage,
                  responseDialect
                );
                if (
                  preview.length >= 12 &&
                  (preview.length >= 28 ||
                    /[，。！？；,.!?;]/.test(preview))
                ) {
                  speechPreloadStarted = true;
                  const latestPreferences =
                    useAppStore.getState().preferences;
                  void preloadSpeech(
                    preview,
                    latestPreferences.voiceMode,
                    latestPreferences.customVoiceId,
                    {
                      locale: responseLanguage,
                      dialect:
                        responseLanguage === "zh-CN"
                          ? responseDialect
                          : "mandarin",
                      customDialectName:
                        responseLanguage === "zh-CN"
                          ? responseCustomDialectName
                          : ""
                    }
                  ).catch(() => undefined);
                }
              }
            },
            onStage: (stage) => {
              const traceStage: AssistantStage = {
                id: `stream-${stage.id}`,
                label: stage.label,
                status: "done"
              };
              if (
                !streamTraceRef.current.some(
                  (item) => item.id === traceStage.id
                )
              ) {
                streamTraceRef.current.push(traceStage);
              }
              setStages((current) => [
                ...current.filter(
                  (item) => item.id !== traceStage.id
                ),
                traceStage
              ]);
            },
            signal: generationController.signal
          }
          ),
          interrupted
        ]), responseLanguage, responseDialect);
        if (generationRunRef.current !== runId) return;
        if (!streamed.trim()) throw new Error("模型没有返回内容");
        if (dailyConversation) {
          // 聊天模式只校验“像正常聊天、不跑题成模板/表格”，不套用安全问答的固定格式，
          // 否则自然的口语回答会被合规检查误判并回退成同一句兜底文案。
          if (!isDailyChatAnswerAcceptable(streamed)) {
            throw new Error("聊天模式的回答格式不合适，已切换本地聊天回应");
          }
        } else {
          if (
            !needsLocalizedTurn &&
            !isQuestionFocusedAnswer(streamed, localResponse.message)
          ) {
            throw new Error("模型回答偏离具体问题，已切换本地规则回答");
          }
          if (
            !needsLocalizedTurn &&
            !isResponseRelevantToQuestion(clean, streamed)
          ) {
            throw new Error("模型回答与当前问题类型不一致，已切换本地回答");
          }
          if (
            privateMedicationTermsForOther.some((term) =>
              streamed
                .toLowerCase()
                .includes(term.toLowerCase())
            )
          ) {
            throw new Error(
              "模型把老人本人的用药套用到另一位家人，已切换安全隔离回答"
            );
          }
          if (
            textMentionsInactiveMedication(
              streamed,
              blockedInactiveReferences
            )
          ) {
            throw new Error(
              "模型回答带入了已删除药物，已切换为当前用药清单回答"
            );
          }
          if (
            !needsLocalizedTurn &&
            !isSkillAnswerCompliant(
              activeSkill,
              streamed,
              [
                localResponse.message,
                ...(localResponse.riskCheck.reasons || [])
              ].join("\n")
            )
          ) {
            throw new Error("模型回答没有遵循所选技能，已切换技能对应回答");
          }
          if (!isAnswerModeCompliant(streamed, effectiveAnswerMode)) {
            throw new Error(
              "模型回答未满足所选回答方式，已切换本地自然回答"
            );
          }
        }
        const modelAlreadyChanged =
          isRegeneration &&
          Boolean(previousAnswerForRegeneration) &&
          hasMeaningfulAnswerVariation(
            previousAnswerForRegeneration,
            streamed
          );
        const variedStream =
          isRegeneration &&
          responseLanguage === "zh-CN" &&
          !modelAlreadyChanged
            ? varyRegeneratedAnswer(
                streamed,
                effectiveAnswerMode,
                clean,
                regenerationSeed,
                {
                  companionTone: dailyConversation,
                  previousAnswer:
                    previousAnswerForRegeneration || undefined
                }
              )
            : streamed;
        response = localizeResponseFor({
          ...localResponse,
          message: generalKnowledgeQuery
            ? formatGeneralKnowledgeAnswer(variedStream)
            : variedStream,
          mode: "llm"
        }, responseLanguage, responseDialect);
        replaceChatMessage(
          streamedAssistantMessageId,
          {
            ...streamedMessage,
            content: cleanAnswerForChat(response.message, {
              allowCompanionTone: dailyConversation
            }),
            pending: false,
            language: responseLanguage,
            riskCheck: response.riskCheck
          },
          targetConversationId
        );
      } catch (err) {
        if (generationRunRef.current !== runId) return;
        const aborted =
          (err instanceof DOMException && err.name === "AbortError") ||
          (err as Error | undefined)?.name === "AbortError";
        if (aborted) {
          const fallbackMessage = localizeAnswerFor(
            localResponse.message,
            responseLanguage,
            responseDialect
          );
          const formattedFallback =
            generalKnowledgeQuery
              ? formatGeneralKnowledgeAnswer(fallbackMessage)
              : fallbackMessage;
          const finalContent = timedOut
            ? formattedFallback
            : `${formattedFallback}\n\n_${translateStaticText(
                "（已停止生成，保留本地规则回答）",
                responseLanguage
              )}_`;
          const cleanedFinalContent = withContextLead(
            cleanAnswerForChat(finalContent, {
              allowCompanionTone: dailyConversation
            })
          );
          replaceChatMessage(
            streamedAssistantMessageId,
            {
              ...streamedMessage,
              content: cleanedFinalContent,
              pending: false,
              language: responseLanguage
            },
            targetConversationId
          );
          stopSpeaking();
          if (timedOut) {
            autoSpeakAnswer(
              streamedAssistantMessageId,
              cleanedFinalContent,
              responseLanguage,
              responseDialect,
              responseCustomDialectName,
              voiceOnly
            );
          }
          setStreamingMessageId("");
          streamingMessageIdRef.current = "";
          abortControllerRef.current = null;
          setSending(false);
          autoScrollRef.current = false;
          return;
        }
        // 非 abort 错误：response 此时已赋值
        replaceChatMessage(
          streamedAssistantMessageId,
          {
            ...streamedMessage,
            content: withContextLead(
              cleanAnswerForChat(
                generalKnowledgeQuery
                  ? formatGeneralKnowledgeAnswer(
                      needsLocalizedTurn
                        ? response.message
                        : toElderVoice(response.message)
                    )
                  : localizeAnswerFor(
                      response.message,
                      responseLanguage,
                      responseDialect
                    ),
                { allowCompanionTone: dailyConversation }
              )
            ),
            pending: false,
            language: responseLanguage,
            riskCheck: response.riskCheck
          },
          targetConversationId
        );
      } finally {
        window.clearTimeout(timeout);
        removeAbortListener();
        setStreamingMessageId("");
        streamingMessageIdRef.current = "";
        abortControllerRef.current = null;
      }
    }

    if (
      textMentionsInactiveMedication(
        response.message,
        blockedInactiveReferences
      )
    ) {
      response = {
        ...response,
        message: localResponse.message
      };
    }

    if (
      responseLanguage !== "zh-CN" &&
      /\p{Script=Han}/u.test(response.message)
    ) {
      const translatedAnswer = await translateContentOnce(
        response.message,
        responseLanguage,
        "content"
      );
      if (translatedAnswer) {
        response = {
          ...response,
          message: translatedAnswer
        };
      }
    }

    if (responseLanguage === "zh-CN") {
      // 模型已经读过完整健康资料；这里只补当前问题真正相关、且回答里尚未表达的提醒，
      // 并按语义去重，避免同一条吞咽或饮酒提醒被追加两遍。
      response = applyHealthProfileContext(response, safetyProfile, {
        query: contextualQuestion,
        dailyConversation: conversationOnlyTurn,
        generalKnowledge: generalKnowledgeQuery || Boolean(responseHerb),
        answerMode: effectiveAnswerMode
      });
    }
    if (
      isRegeneration &&
      responseLanguage === "zh-CN" &&
      !hasMeaningfulAnswerVariation(
        previousAnswerForRegeneration,
        response.message
      )
    ) {
      response = {
        ...response,
        message: varyRegeneratedAnswer(
          response.message,
          effectiveAnswerMode,
          clean,
          regenerationSeed,
          {
            companionTone: dailyConversation,
            previousAnswer:
              previousAnswerForRegeneration || undefined
          }
        )
      };
    }
    const finalMessageContent = withContextLead(
      cleanAnswerForChat(
        generalKnowledgeQuery
          ? formatGeneralKnowledgeAnswer(
              needsLocalizedTurn
                ? response.message
                : toElderVoice(response.message)
            )
          : localizeAnswerFor(
              response.message,
              responseLanguage,
              responseDialect
            ),
        { allowCompanionTone: dailyConversation }
      )
    );
    const assistantMessageId =
      streamedAssistantMessageId || createId("chat");
    if (!streamedAssistantMessageId) {
      const existingMessage = isRegeneration
        ? currentConversation?.messages.find(
            (message) => message.id === regenerateMessageId
          )
        : undefined;
      const finalMessage: ChatMessage = {
        id: isRegeneration ? regenerateMessageId! : assistantMessageId,
        role: "assistant",
        content: finalMessageContent,
        createdAt: existingMessage?.createdAt || nowIso(),
        language: responseLanguage,
        dialect: responseDialect,
        dialectName: responseCustomDialectName || undefined,
        answerMode: effectiveAnswerMode,
        riskCheck: response.riskCheck,
        contextQuestion: options?.contextQuestion,
        followUpContext: dailyConversation
          ? "daily"
          : standardConversation
            ? "standard"
            : "medicine"
      };
      if (isRegeneration) {
        replaceChatMessage(
          regenerateMessageId!,
          finalMessage,
          targetConversationId
        );
      } else {
        addChatMessage(finalMessage, targetConversationId);
      }
    } else {
      const latestConversation = useAppStore
        .getState()
        .conversations.find(
          (conversation) =>
            conversation.id === targetConversationId
        );
      const storedMessage = latestConversation?.messages.find(
        (message) => message.id === streamedAssistantMessageId
      );
      if (storedMessage) {
        replaceChatMessage(
          streamedAssistantMessageId,
          {
            ...storedMessage,
            content: finalMessageContent,
            language: responseLanguage,
            dialect: responseDialect,
            dialectName:
              responseCustomDialectName || undefined,
            pending: false,
            riskCheck: response.riskCheck
          },
          targetConversationId
        );
      }
    }
    if (regenerationTargetIsLatest) {
      setConversationTopicState(
        {
          subject: effectiveSubject.kind,
          ...(effectiveSubject.label
            ? { subjectLabel: effectiveSubject.label }
            : {}),
          medicineNames: dialogueState.activeMedicineNames,
          lastUserQuestion: clean,
          lastAssistantConclusion: finalMessageContent
            .replace(/\s+/g, " ")
            .trim()
            .slice(0, 1000),
          updatedAt: nowIso()
        },
        targetConversationId
      );
    }
    autoSpeakAnswer(
      assistantMessageId,
      finalMessageContent,
      responseLanguage,
      responseDialect,
      responseCustomDialectName,
      voiceOnly
    );
    setStages([
      ...response.stages.map((stage) => ({
        ...stage,
        status: "done" as const
      })),
      ...streamTraceRef.current
    ]);
    setSending(false);
    autoScrollRef.current = false;
  }

  async function scanMedicationImage(imageDataUrl: string) {
    if (!imageDataUrl || photoBusy) return;
    setView("conversation");
    setPhotoBusy(true);
    setPhotoProgress("正在读取药品或中药材图片和文字");
    setPhotoNotice("");
    autoScrollRef.current = true;
    const stateBeforePhoto = useAppStore.getState();
    const livePhotoConversation = stateBeforePhoto.conversations.find(
      (conversation) =>
        conversation.id === stateBeforePhoto.activeConversationId
    );
    const targetConversationId =
      livePhotoConversation?.id ||
      createConversation(currentCreationGroupId());
    addChatMessage({
      id: createId("chat"),
      role: "user",
      content: tr(
        "我拍了一张药品或中药材照片，请帮我识别名称、用途和安全注意事项。"
      ),
      createdAt: nowIso(),
      imageDataUrls: [imageDataUrl]
    }, targetConversationId);

    try {
      let draft;
      const visionPromise = requestVisionIdentification(
        imageDataUrl,
        "auto",
        50000
      ).catch(() => null);
      try {
        draft = await recognizeMedicineImage(imageDataUrl, (_value, label) => {
          setPhotoProgress(label || "正在识别药品或中药材");
        });
      } catch {
        draft = createManualDraft(imageDataUrl);
      }
      setPhotoProgress("正在核对名称、用途和当前用药风险");
      const vision = await visionPromise;
      setPhotoProgress("正在整理识别结果和风险提示");
      const activeMedications = medications.filter(
        (medication) => medication.status === "active"
      );
      const companionSlugs = currentCatalogCompanionSlugs(
        activeMedications.map(
          (medication) => medication.genericName || medication.name
        )
      );
      const healthContext = [
        ...(profile.age >= 65 ? (["older"] as const) : []),
        ...(profile.conditions.some((item) => /肾/.test(item))
          ? (["kidney"] as const)
          : []),
        ...(profile.conditions.some((item) => /肝/.test(item))
          ? (["liver"] as const)
          : [])
      ];
      const recognizedDrafts = buildDraftsFromVision(
        imageDataUrl,
        draft,
        vision
      );
      if (!recognizedDrafts.some((item) => item.name.trim())) {
        throw new Error("未识别到明确药物");
      }
      const labelEvidence = [
        ...(vision?.medicines || []).flatMap((item) => [
          item.labelText || "",
          item.name || ""
        ]),
        ...(vision?.candidates || []).map(
          (item) => item.name || ""
        ),
        ...recognizedDrafts.map(
          (item) => `${item.name} ${item.rawText}`
        )
      ];
      const photoLanguage = resolveVisualInputLanguage(
        {
          detectedLanguage: vision?.detectedLanguage,
          texts: labelEvidence
        },
        activeLocale
      );
      const photoDialect =
        photoLanguage === "zh-CN" ? activeDialect : "mandarin";
      const photoCustomDialectName =
        photoLanguage === "zh-CN" ? getCustomDialectName() : "";
      const photoNeedsLocalized = needsLocalizedAnswerFor(
        photoLanguage,
        photoDialect
      );
      const photoResults = recognizedDrafts.map((recognizedDraft) => {
        let nextDraft = recognizedDraft;
        const herb = findHerbsInText(nextDraft.name)[0];
        const compactText = `${nextDraft.name}${nextDraft.rawText}`.replace(
          /\s+/g,
          ""
        );
        const learned = medications.find((medication) =>
          [medication.name, medication.genericName, ...medication.ingredients]
            .filter(Boolean)
            .some((term) =>
              compactText.includes(term.replace(/\s+/g, ""))
            )
        );
        if (learned) {
          nextDraft = {
            ...nextDraft,
            name: nextDraft.name || learned.name,
            genericName: nextDraft.genericName || learned.genericName,
            ingredientsText:
              nextDraft.ingredientsText || learned.ingredients.join("、"),
            dosage: nextDraft.dosage || learned.dosage,
            strength: nextDraft.strength || learned.strength,
            packageSpec: nextDraft.packageSpec || learned.packageSpec,
            frequency: nextDraft.frequency || learned.frequency,
            times: nextDraft.times.length ? nextDraft.times : learned.times,
            relation: nextDraft.relation || learned.relation,
            instructions:
              nextDraft.instructions || learned.instructions,
            price: nextDraft.price || learned.price,
            confidence: Math.max(nextDraft.confidence, learned.confidence)
          };
        }
        const bestCatalogMatch = nextDraft.name
          ? findBestMedicine(nextDraft.name)
          : null;
        const catalogMatch =
          bestCatalogMatch && bestCatalogMatch.score >= 0.6
            ? bestCatalogMatch.medicine
            : undefined;
        if (catalogMatch) {
          nextDraft = {
            ...nextDraft,
            name: nextDraft.name || catalogMatch.displayName,
            genericName:
              nextDraft.genericName || catalogMatch.activeIngredient,
            ingredientsText:
              nextDraft.ingredientsText || catalogMatch.activeIngredient,
            frequency: nextDraft.frequency || "每日 1 次",
            relation:
              nextDraft.relation ||
              (/餐后|饭后|随餐/.test(catalogMatch.timing)
                ? "饭后"
                : "按说明书"),
            instructions:
              nextDraft.instructions ||
              `${catalogMatch.howToTake} ${catalogMatch.keyWarnings[0]}`,
            confidence: Math.max(nextDraft.confidence, 0.8)
          };
        }
        const createdAt = nowIso();
        const candidate = {
          id: createId("med"),
          name: nextDraft.name,
          genericName: nextDraft.genericName,
          ingredients: nextDraft.ingredientsText
            .split(/[、,，/\s]+/)
            .filter(Boolean),
          dosage: nextDraft.dosage,
          strength: nextDraft.strength,
          packageSpec: nextDraft.packageSpec,
          dosageSource: nextDraft.dosageSource,
          dosageBasis: nextDraft.dosageBasis,
          frequency: nextDraft.frequency,
          times: nextDraft.times,
          relation: nextDraft.relation,
          instructions: nextDraft.instructions,
          price: nextDraft.price,
          startDate: dateKey(),
          status: "pending" as const,
          reminderEnabled: true,
          source: {
            type: "medicine-label" as const,
            title: "问药页拍摄并识别的药品或中药材",
            capturedAt: createdAt,
            imageDataUrl,
            confirmed: false
          },
          confidence: nextDraft.confidence,
          createdAt,
          updatedAt: createdAt
        };
        const catalogResponse = catalogMatch
          ? answerFromDrugCatalog(
              `${catalogMatch.displayName} 请给出使用方法、危害、注意事项和当前同服风险`,
              profile,
              activeMedications.map((medication) => medication.name),
              companionSlugs,
              answerMode
            )
          : null;
        const catalogGuidance = catalogMatch
          ? buildLocalGuidance({
              medicineSlug: catalogMatch.slug,
              companionSlugs,
              healthContext
            })
          : null;
        const unknownCheck = checkNewMedication(
          candidate,
          medications,
          profile
        );
        const preliminaryCheck = checkNewMedication(
          {
            ...candidate,
            source: { ...candidate.source, confirmed: true }
          },
          medications,
          profile
        );
        const riskCheck =
          catalogResponse?.riskCheck ??
          (["high", "medium", "emergency"].includes(
            preliminaryCheck.level
          )
            ? {
                ...preliminaryCheck,
                title: `初步发现：${preliminaryCheck.title}`,
                summary: `${preliminaryCheck.summary} 目前基于图像提取的识别字段。`
              }
            : unknownCheck);
        const priceText =
          nextDraft.price ||
          "暂无可靠价格数据，请以药房价格或购买记录为准";
        const body =
          herb
            ? [
                `识别结果：${herb.name}`,
                `性味归经：${herb.nature}，${herb.flavor}，归${herb.meridians.join("、")}经`,
                `传统功用：${herb.functions.join("、")}`,
                `传统用途参考：${herb.traditionalUse}`,
                "安全提醒：",
                ...herb.safety.map((item) => `· ${item}`),
                "辨识要点：",
                ...herb.identification.map((item) => `· ${item}`),
                "识别边界：照片只能提供名称候选，不能代替中药师对品种、炮制方法和质量的实物鉴别；不提供自行剂量或配伍方案。"
              ].join("\n")
            : catalogMatch && catalogGuidance
            ? [
                buildAutomaticMedicineReport(
                  catalogMatch,
                  catalogGuidance
                ),
                `图片参考价格：${priceText}`
              ].join("\n\n")
            : [
                `识别可信度：${Math.round(nextDraft.confidence * 100)}%`,
                nextDraft.ingredientsText
                  ? `主要成分：${nextDraft.ingredientsText}`
                  : "",
                nextDraft.dosage ? `图片中剂量：${nextDraft.dosage}` : "",
                nextDraft.frequency
                  ? `图片中次数：${nextDraft.frequency}`
                  : "",
                nextDraft.relation
                  ? `图片中服用时间：${nextDraft.relation}`
                  : "",
                `参考价格：${priceText}`,
                riskCheck.summary,
                riskCheck.nextStep
              ]
                .filter(Boolean)
                .join("\n");
        return {
          draft: nextDraft,
          riskCheck,
          learned,
          body
        };
      });
      const severityRank: Record<RiskCheck["level"], number> = {
        low: 0,
        unknown: 1,
        medium: 2,
        high: 3,
        emergency: 4
      };
      const primaryResult = [...photoResults].sort(
        (left, right) =>
          severityRank[right.riskCheck.level] -
          severityRank[left.riskCheck.level]
      )[0];
      const riskCheck =
        photoResults.length > 1
          ? {
              ...primaryResult.riskCheck,
              title: `一次识别 ${photoResults.length} 种药物，最高风险：${primaryResult.riskCheck.title}`,
              summary: `本次共识别 ${photoResults.length} 种药物，下面分别给出每种药物的用法、注意事项、价格线索和风险提示。`
            }
          : primaryResult.riskCheck;
      saveIntakeDraft(photoResults[0].draft);
      setConversationMedicineContext(
        photoResults[0].draft,
        targetConversationId
      );
      const content = [
        photoResults.length > 1
          ? `## 识别到 ${photoResults.length} 种药物`
          : "",
        ...photoResults.flatMap((result, index) => [
          photoResults.length > 1
            ? `### ${index + 1}. ${result.draft.name}`
            : "",
          result.body,
          result.learned
            ? `已复用您上次确认的“${result.learned.name}”资料。`
            : ""
        ]),
        vision?.summary ? `### 图片整体说明\n${vision.summary}` : "",
        ...(vision?.cautions || []).map((item) => `> 注意：${item}`)
      ]
        .filter(Boolean)
        .join("\n\n");
      const photoContent = photoNeedsLocalized
        ? (await translateContentOnce(
            content,
            photoLanguage,
            "drug"
          )) ||
          translateStaticText(
            "照片已完成初步识别，请核对结果后再加入用药清单。",
            photoLanguage
          )
        : content;
      const displayedRiskCheck = photoNeedsLocalized
        ? localizeRiskCheckForScenario(
            riskCheck,
            activeMedications,
            {
              locale: photoLanguage,
              dialect: photoDialect,
              customDialectName: photoCustomDialectName
            }
          )
        : riskCheck;
      const photoAssistantMessageId = createId("chat");
      addChatMessage({
        id: photoAssistantMessageId,
        role: "assistant",
        content: photoContent,
        createdAt: nowIso(),
        language: photoLanguage,
        dialect: photoDialect,
        dialectName: photoCustomDialectName || undefined,
        answerMode: "detailed",
        riskCheck: displayedRiskCheck
      }, targetConversationId);
      autoSpeakAnswer(
        photoAssistantMessageId,
        cleanAnswerForChat(photoContent),
        photoLanguage,
        photoDialect,
        photoCustomDialectName
      );
      setStages(
        riskCheck.level === "unknown"
          ? [
              { id: "photo", label: "完成药品或中药材识别", status: "done" },
              { id: "check", label: "发现字段仍需确认", status: "active" }
            ]
          : [
              { id: "photo", label: "完成药品或中药材识别", status: "done" },
              { id: "profile", label: "匹配当前用药与已确认历史", status: "done" },
              { id: "risk", label: "完成安全分析", status: "done" }
            ]
      );
      const rawPhotoNotice =
        photoResults.length > 1
          ? translateStaticText(
              "智能识别已完成，共找到 {count} 种药物：{names}。每种药物的用法和风险已分别列出。",
              photoLanguage,
              {
                count: photoResults.length,
                names: photoResults
                  .map((result) =>
                    displayDrugName(
                      result.draft.name,
                      photoLanguage
                    )
                  )
                  .join(listSeparatorFor(photoLanguage))
              }
            )
          : translateStaticText(
              "已完成“{name}”的图像分析；名称不够确定时建议补拍说明书正面。",
              photoLanguage,
              {
                name: displayDrugName(
                  photoResults[0].draft.name,
                  photoLanguage
                )
              }
            );
      setPhotoNotice(rawPhotoNotice);
    } catch {
      const photoFailureMessage = tr(
        "这张照片暂时没有识别成功。请重新拍清楚药名、规格和用法，或改用“拍照加药”手动核对。"
      );
      const photoFailureId = createId("chat");
      addChatMessage({
        id: photoFailureId,
        role: "assistant",
        content: photoFailureMessage,
        createdAt: nowIso()
      }, targetConversationId);
      setPhotoNotice(tr("照片识别未完成，请重新拍摄。"));
      autoSpeakAnswer(
        photoFailureId,
        photoFailureMessage,
        activeLocale,
        activeLocale === "zh-CN"
          ? activeDialect
          : "mandarin"
      );
    } finally {
      setPhotoBusy(false);
      setPhotoProgress("");
      autoScrollRef.current = false;
    }

  }

  function startCameraScan() {
    speech.cancel();
    setView("conversation");
    setCameraOpen(true);
  }

  function expandConversationGroup(groupId: string) {
    setCollapsedGroupIds((current) =>
      current.includes(groupId)
        ? current.filter((id) => id !== groupId)
        : current
    );
  }

  function currentCreationGroupId(liveGroupId?: string) {
    const candidate = liveGroupId || selectedGroupId;
    if (!candidate || candidate === UNGROUPED) return UNGROUPED;
    return (
      resolveConversationGroupId(
        candidate,
        conversationGroups
      ) || UNGROUPED
    );
  }

  function beginGroupLongPress(
    event: ReactPointerEvent<HTMLElement>,
    groupId: string
  ) {
    if (event.button !== 0) return;
    const target = event.target;
    if (
      target instanceof Element &&
      target.closest(
        "input, select, textarea, [data-no-group-drag]"
      )
    ) {
      return;
    }
    dragCleanupRef.current?.();
    const pointerId = event.pointerId;
    const startX = event.clientX;
    const startY = event.clientY;
    let lastX = startX;
    let lastY = startY;
    let active = false;
    let pressTimer = 0;
    let suppressNextClick:
      | ((clickEvent: MouseEvent) => void)
      | null = null;

    const findDropTarget = (clientY: number) => {
      const sections = Array.from(
        document.querySelectorAll<HTMLElement>(
          "[data-chat-group-id]"
        )
      )
        .filter(
          (section) =>
            section.dataset.chatGroupId !== groupId
        )
        .map((section) => ({
          groupId: section.dataset.chatGroupId || "",
          rect: section
            .querySelector<HTMLElement>(
              ".ai-conversation-group-heading"
            )
            ?.getBoundingClientRect()
        }))
        .filter(
          (item) =>
            item.groupId &&
            item.rect &&
            item.rect.height > 0 &&
            item.rect.width > 0
        )
        .sort(
          (left, right) =>
            (left.rect?.top || 0) - (right.rect?.top || 0)
        )
        .map((item) => ({
          groupId: item.groupId,
          rect: item.rect as DOMRect
        }));
      if (!sections.length) return undefined;
      const next = sections.find(
        (item) =>
          clientY < item.rect.top + item.rect.height / 2
      );
      if (next) {
        return {
          groupId: next.groupId,
          placement: "before" as const
        };
      }
      return {
        groupId: sections[sections.length - 1].groupId,
        placement: "after" as const
      };
    };

    const removeClickSuppression = () => {
      if (!suppressNextClick) return;
      window.removeEventListener(
        "click",
        suppressNextClick,
        true
      );
      suppressNextClick = null;
    };

    const cleanup = (keepClickSuppression = false) => {
      window.clearTimeout(pressTimer);
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleCancel);
      if (!keepClickSuppression) removeClickSuppression();
      document.body.classList.remove("chat-group-dragging");
      dragCleanupRef.current = null;
    };

    const finish = (commit: boolean) => {
      const dropTarget = dragTargetRef.current;
      const keepClickSuppression = active && commit;
      cleanup(keepClickSuppression);
      if (keepClickSuppression && suppressNextClick) {
        window.setTimeout(removeClickSuppression, 0);
      }
      if (active && commit && dropTarget) {
        placeConversationGroup(
          groupId,
          dropTarget.groupId,
          dropTarget.placement
        );
      }
      dragTargetRef.current = undefined;
      setDraggingGroupId("");
      setDragTarget(undefined);
    };

    const handleMove = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId !== pointerId) return;
      if (!active) {
        lastX = moveEvent.clientX;
        lastY = moveEvent.clientY;
        return;
      }
      moveEvent.preventDefault();
      setDragPoint({
        x: moveEvent.clientX,
        y: moveEvent.clientY
      });
      const list = document.querySelector<HTMLElement>(
        ".ai-conversation-list"
      );
      if (list) {
        const listRect = list.getBoundingClientRect();
        if (moveEvent.clientY < listRect.top + 42) {
          list.scrollTop -= 14;
        } else if (moveEvent.clientY > listRect.bottom - 42) {
          list.scrollTop += 14;
        }
      }
      const nextTarget = findDropTarget(moveEvent.clientY);
      dragTargetRef.current = nextTarget;
      setDragTarget(nextTarget);
    };

    const handleUp = (upEvent: PointerEvent) => {
      if (upEvent.pointerId !== pointerId) return;
      finish(true);
    };

    const handleCancel = (cancelEvent: PointerEvent) => {
      if (cancelEvent.pointerId !== pointerId) return;
      finish(false);
    };

    dragCleanupRef.current = cleanup;
    window.addEventListener("pointermove", handleMove, {
      passive: false
    });
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleCancel);
    pressTimer = window.setTimeout(() => {
      active = true;
      document.body.classList.add("chat-group-dragging");
      suppressNextClick = (clickEvent: MouseEvent) => {
        clickEvent.preventDefault();
        clickEvent.stopPropagation();
        removeClickSuppression();
      };
      window.addEventListener(
        "click",
        suppressNextClick,
        true
      );
      setDraggingGroupId(groupId);
      setDragPoint({ x: lastX, y: lastY });
      setDragTarget(undefined);
      dragTargetRef.current = undefined;
    }, 280);
  }

  function toggleConversationGroup(groupId: string) {
    setSelectedGroupId(groupId);
    setCollapsedGroupIds((current) =>
      current.includes(groupId)
        ? current.filter((id) => id !== groupId)
        : [...current, groupId]
    );
  }

  function startNewConversation(groupId?: string) {
    speech.cancel();
    const explicitGroupId =
      groupId && groupId !== UNGROUPED
        ? ensureConversationGroup(groupId)
        : "";
    const targetGroupId = explicitGroupId || UNGROUPED;
    const createdId = createConversation(targetGroupId);
    const stateAfterCreate = useAppStore.getState();
    const createdConversation = stateAfterCreate.conversations.find(
      (conversation) => conversation.id === createdId
    );
    const createdGroupId =
      createdConversation?.groupId === UNGROUPED
        ? UNGROUPED
        : resolveConversationGroupId(
            createdConversation?.groupId,
            stateAfterCreate.conversationGroups
          );
    setSelectedGroupId(createdGroupId);
    if (createdGroupId && createdGroupId !== UNGROUPED) {
      expandConversationGroup(createdGroupId);
    }
    sessionStorage.removeItem("chat-open-conversation");
    setView("home");
    setInput("");
    setStages([]);
    setPhotoNotice("");
    setPendingGuidedOperation(null);
    setComposerSkill(undefined);
    setSkillMenuOpen(false);
    setShowScrollToBottom(false);
    window.setTimeout(() => composerInputRef.current?.focus(), 0);
  }

  function createGroupAndOpen() {
    const cleanName = newGroupName.trim();
    if (!cleanName) {
      setGroupError(tr("请输入分组名称"));
      return;
    }
    const groupId = createConversationGroup(cleanName);
    setSelectedGroupId(groupId);
    expandConversationGroup(groupId);
    ensureGroupConversation(groupId);
    setNewGroupName("");
    setNewGroupOpen(false);
    setGroupError("");
    setView("home");
    setInput("");
    setStages([]);
    setPhotoNotice("");
    setPendingGuidedOperation(null);
    setComposerSkill(undefined);
    setSkillMenuOpen(false);
    setShowScrollToBottom(false);
    window.setTimeout(() => composerInputRef.current?.focus(), 0);
  }

  function toggleReminders() {
    const next = !preferences.remindersEnabled;
    updatePreferences({ remindersEnabled: next });
    if (!next) {
      stopSpeaking();
      setReminderNotice(tr("已关闭吃药提醒"));
      return;
    }
    // 开启提醒时立即检查是否有即将到期的用药
    const state = useAppStore.getState();
    const nextDose = getNextDose(
      state.medications,
      state.doseEvents,
      new Date(),
      state.profile.timeZone
    );
    if (nextDose) {
      const reminderAt = doseReminderAt(
        nextDose.scheduledAt,
        nextDose.snoozedUntil
      );
      const minutesFromNow =
        (new Date(reminderAt).getTime() - Date.now()) / 60000;
      if (minutesFromNow <= 15 && minutesFromNow >= -90) {
        setReminderNotice(
          tr("已开启吃药提醒，下一次：{name}", {
            name: nextDose.medication.name
          })
        );
      } else if (minutesFromNow > 0) {
        const hours = Math.floor(minutesFromNow / 60);
        const mins = Math.round(minutesFromNow % 60);
        setReminderNotice(
          hours > 0
            ? tr("已开启吃药提醒，约 {hours} 小时 {minutes} 分钟后提醒", {
                hours,
                minutes: mins
              })
            : tr("已开启吃药提醒，约 {minutes} 分钟后提醒", {
                minutes: mins
              })
        );
      } else {
        setReminderNotice(tr("已开启吃药提醒"));
      }
    } else {
      setReminderNotice(
        tr("已开启吃药提醒，暂无待提醒的用药")
      );
    }
  }

  function removeConversation(
    id: string,
    title: string,
    groupId: string
  ) {
    setConversationToDelete({ id, title, groupId });
  }

  function confirmDeleteConversation() {
    if (!conversationToDelete) return;
    const { id, groupId } = conversationToDelete;
    const wasActive = id === activeConversationId;
    deleteConversation(id);
    setConversationToDelete(undefined);
    if (wasActive) {
      const state = useAppStore.getState();
      const nextSameGroup =
        groupId === UNGROUPED
          ? sortConversationGroup(
              limitRecentConversations(
                state.conversations.filter(
                  (conversation) =>
                    conversation.groupId === UNGROUPED
                )
              )
            )[0]
          : latestConversationForGroup(
              state.conversations,
              groupId,
              state.conversationGroups
            );
      setActiveConversation(nextSameGroup?.id || "");
      setSelectedGroupId(groupId);
      setView(
        nextSameGroup?.messages.some(
          (message) => message.role === "user"
        ) ||
          conversationHasValidMedicineContext(nextSameGroup)
          ? "conversation"
          : "home"
      );
      setInput("");
      setStages([]);
      setPhotoNotice("");
    }
  }

  function startGroupInlineRename(group: ConversationGroup) {
    setEditingConversationId("");
    setEditingConversationTitle("");
    setEditingGroupId(group.id);
    setEditingGroupName(group.name);
  }

  function commitGroupInlineRename(groupId: string) {
    const cleanName = editingGroupName
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 24);
    if (
      cleanName &&
      !conversationGroups.some(
        (group) =>
          group.id !== groupId && group.name === cleanName
      )
    ) {
      renameConversationGroup(groupId, cleanName);
    }
    setEditingGroupId("");
    setEditingGroupName("");
  }

  function startConversationInlineRename(
    conversation: (typeof conversations)[number]
  ) {
    setEditingGroupId("");
    setEditingGroupName("");
    setEditingConversationId(conversation.id);
    setEditingConversationTitle(conversation.title);
  }

  function commitConversationInlineRename(conversationId: string) {
    const cleanTitle = editingConversationTitle
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 40);
    if (cleanTitle) {
      renameConversation(conversationId, cleanTitle);
    }
    setEditingConversationId("");
    setEditingConversationTitle("");
  }

  function beginConversationLongPress(
    event: ReactPointerEvent<HTMLElement>,
    conversationId: string
  ) {
    if (event.button !== 0) return;
    const target = event.target;
    if (
      target instanceof Element &&
      target.closest(
        "input, select, textarea, [data-no-conversation-drag]"
      )
    ) {
      return;
    }
    event.stopPropagation();
    conversationDragCleanupRef.current?.();
    const pointerId = event.pointerId;
    const startX = event.clientX;
    const startY = event.clientY;
    let lastX = startX;
    let lastY = startY;
    let active = false;
    let pressTimer = 0;
    let suppressNextClick:
      | ((clickEvent: MouseEvent) => void)
      | null = null;

    const findDropTarget = (
      clientX: number,
      clientY: number
    ) => {
      const sections = Array.from(
        document.querySelectorAll<HTMLElement>(
          "[data-chat-group-id], [data-chat-ungrouped-id]"
        )
      )
        .map((section) => {
          const rect = section.getBoundingClientRect();
          const rows = Array.from(
            section.querySelectorAll<HTMLElement>(
              "[data-chat-conversation-id]"
            )
          )
            .filter(
              (row) =>
                row.dataset.chatConversationId !== conversationId
            )
            .map((row) => ({
              conversationId:
                row.dataset.chatConversationId || "",
              rect: row.getBoundingClientRect()
            }))
            .filter(
              (row) =>
                row.conversationId &&
                row.rect.height > 0 &&
                row.rect.width > 0
            )
            .sort((left, right) => left.rect.top - right.rect.top);
          return {
            groupId:
              section.dataset.chatGroupId ||
              (section.dataset.chatUngroupedId
                ? UNGROUPED
                : ""),
            rect,
            rows
          };
        })
        .filter(
          (section) =>
            section.groupId &&
            section.rect.height > 0 &&
            section.rect.width > 0
        )
        .sort((left, right) => left.rect.top - right.rect.top);
      if (!sections.length) {
        return {
          groupId: UNGROUPED,
          placement: "before" as const
        };
      }
      const resolveSectionTarget = (
        section: (typeof sections)[number]
      ) => {
        const nextRow = section.rows.find(
          (row) =>
            clientY < row.rect.top + row.rect.height / 2
        );
        if (nextRow) {
          return {
            groupId: section.groupId,
            conversationId: nextRow.conversationId,
            placement: "before" as const
          };
        }
        const lastRow = section.rows.at(-1);
        if (lastRow) {
          return {
            groupId: section.groupId,
            conversationId: lastRow.conversationId,
            placement: "after" as const
          };
        }
        return {
          groupId: section.groupId,
          placement: "before" as const
        };
      };
      const list = document.querySelector<HTMLElement>(
        ".ai-conversation-list"
      );
      if (list && list.getBoundingClientRect().width > 0) {
        const listRect = list.getBoundingClientRect();
        if (
          clientX < listRect.left - 12 ||
          clientX > listRect.right + 12
        ) {
          return {
            groupId: UNGROUPED,
            placement: "before" as const
          };
        }
      }
      const ungroupedSection = sections.find(
        (section) => section.groupId === UNGROUPED
      );
      if (
        ungroupedSection &&
        clientY >= ungroupedSection.rect.top &&
        clientY <= ungroupedSection.rect.bottom
      ) {
        return resolveSectionTarget(ungroupedSection);
      }
      const actualGroups = sections.filter(
        (section) => section.groupId !== UNGROUPED
      );
      const containingGroup = actualGroups.find(
        (section) =>
          clientY >= section.rect.top &&
          clientY <= section.rect.bottom
      );
      if (containingGroup) {
        return resolveSectionTarget(containingGroup);
      }
      const lastGroup = actualGroups.at(-1);
      if (!lastGroup || clientY > lastGroup.rect.bottom + 4) {
        return {
          groupId: UNGROUPED,
          placement: "before" as const
        };
      }
      const nearestGroup = [...actualGroups].sort(
        (left, right) => {
          const leftDistance = Math.min(
            Math.abs(clientY - left.rect.top),
            Math.abs(clientY - left.rect.bottom)
          );
          const rightDistance = Math.min(
            Math.abs(clientY - right.rect.top),
            Math.abs(clientY - right.rect.bottom)
          );
          return leftDistance - rightDistance;
        }
      )[0];
      return resolveSectionTarget(nearestGroup);
    };

    const removeClickSuppression = () => {
      if (!suppressNextClick) return;
      window.removeEventListener(
        "click",
        suppressNextClick,
        true
      );
      suppressNextClick = null;
    };

    const cleanup = (keepClickSuppression = false) => {
      window.clearTimeout(pressTimer);
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleCancel);
      if (!keepClickSuppression) removeClickSuppression();
      document.body.classList.remove(
        "chat-conversation-dragging"
      );
      conversationDragCleanupRef.current = null;
    };

    const finish = (commit: boolean) => {
      const dropTarget = conversationDragTargetRef.current;
      const keepClickSuppression = active && commit;
      cleanup(keepClickSuppression);
      if (keepClickSuppression && suppressNextClick) {
        window.setTimeout(removeClickSuppression, 0);
      }
      if (active && commit && dropTarget) {
        placeConversation(
          conversationId,
          dropTarget.groupId,
          dropTarget.conversationId,
          dropTarget.placement
        );
        if (dropTarget.groupId !== UNGROUPED) {
          setSelectedGroupId(dropTarget.groupId);
          expandConversationGroup(dropTarget.groupId);
        }
      }
      conversationDragTargetRef.current = undefined;
      setDraggingConversationId("");
      setConversationDragTarget(undefined);
    };

    const handleMove = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId !== pointerId) return;
      if (!active) {
        lastX = moveEvent.clientX;
        lastY = moveEvent.clientY;
        return;
      }
      moveEvent.preventDefault();
      setConversationDragPoint({
        x: moveEvent.clientX,
        y: moveEvent.clientY
      });
      const list = document.querySelector<HTMLElement>(
        ".ai-conversation-list"
      );
      if (list) {
        const listRect = list.getBoundingClientRect();
        if (moveEvent.clientY < listRect.top + 42) {
          list.scrollTop -= 14;
        } else if (moveEvent.clientY > listRect.bottom - 42) {
          list.scrollTop += 14;
        }
      }
      const nextTarget = findDropTarget(
        moveEvent.clientX,
        moveEvent.clientY
      );
      conversationDragTargetRef.current = nextTarget;
      setConversationDragTarget(nextTarget);
    };

    const handleUp = (upEvent: PointerEvent) => {
      if (upEvent.pointerId !== pointerId) return;
      finish(true);
    };

    const handleCancel = (cancelEvent: PointerEvent) => {
      if (cancelEvent.pointerId !== pointerId) return;
      finish(false);
    };

    conversationDragCleanupRef.current = cleanup;
    window.addEventListener("pointermove", handleMove, {
      passive: false
    });
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleCancel);
    pressTimer = window.setTimeout(() => {
      active = true;
      document.body.classList.add(
        "chat-conversation-dragging"
      );
      suppressNextClick = (clickEvent: MouseEvent) => {
        clickEvent.preventDefault();
        clickEvent.stopPropagation();
        removeClickSuppression();
      };
      window.addEventListener(
        "click",
        suppressNextClick,
        true
      );
      setDraggingConversationId(conversationId);
      setConversationDragPoint({ x: lastX, y: lastY });
      setConversationDragTarget(undefined);
      conversationDragTargetRef.current = undefined;
    }, 280);
  }

  function openGroupDelete(group: ConversationGroup) {
    setGroupDeleteDestinationId(UNGROUPED);
    setGroupToDelete(group);
  }

  function confirmDeleteGroup() {
    if (!groupToDelete) return;
    const deletedGroupId = groupToDelete.id;
    const remainingGroups = conversationGroups.filter(
      (group) => group.id !== deletedGroupId
    );
    const affectedIds = new Set(
      conversations
        .filter(
          (conversation) =>
            conversation.groupId !== UNGROUPED &&
            effectiveConversationGroupId(
              conversation.groupId,
              conversationGroups
            ) === deletedGroupId
        )
        .map((conversation) => conversation.id)
    );
    const activeWasAffected = affectedIds.has(activeConversationId);
    const destinationGroupId =
      groupDeleteDestinationId ||
      UNGROUPED;
    const deleteConversations =
      destinationGroupId === DELETE_GROUP_CONVERSATIONS;
    deleteConversationGroup(
      deletedGroupId,
      deleteConversations ? null : destinationGroupId
    );
    setCollapsedGroupIds((current) =>
      current.filter((id) => id !== deletedGroupId)
    );
    if (
      selectedGroupId === deletedGroupId ||
      activeGroupId === deletedGroupId ||
      activeWasAffected
    ) {
      if (deleteConversations) {
        const stateAfterDelete = useAppStore.getState();
        const nextActive = stateAfterDelete.conversations.find(
          (conversation) =>
            conversation.id ===
            stateAfterDelete.activeConversationId
        );
        if (nextActive) {
          const nextGroupId =
            effectiveConversationGroupId(
              nextActive.groupId,
              stateAfterDelete.conversationGroups
            );
          setSelectedGroupId(nextGroupId);
          setActiveConversation(nextActive.id);
          setView(
            nextActive.messages.some(
              (message) => message.role === "user"
            ) ||
              conversationHasValidMedicineContext(nextActive)
              ? "conversation"
              : "home"
          );
        } else {
          setSelectedGroupId(remainingGroups[0]?.id || "");
          setActiveConversation("");
          setView("home");
        }
      } else if (destinationGroupId === UNGROUPED) {
        setSelectedGroupId(UNGROUPED);
      } else {
        setSelectedGroupId(destinationGroupId);
        expandConversationGroup(destinationGroupId);
      }
    }
    setGroupToDelete(undefined);
    setGroupDeleteDestinationId("");
  }

  function openConversation(id: string) {
    const conversation = conversations.find((item) => item.id === id);
    if (conversation) {
      const targetGroupId =
        effectiveConversationGroupId(
          conversation.groupId,
          conversationGroups
        );
      setSelectedGroupId(targetGroupId);
      if (targetGroupId !== UNGROUPED) {
        expandConversationGroup(targetGroupId);
      }
    }
    const hasContent =
      Boolean(conversation?.messages.length) ||
      conversationHasValidMedicineContext(conversation);
    setActiveConversation(id);
    setView(hasContent ? "conversation" : "home");
    if (!hasContent) {
      sessionStorage.removeItem("chat-open-conversation");
    }
    setInput("");
    setPhotoNotice("");
    setPendingGuidedOperation(null);
    setComposerSkill(undefined);
    requestAnimationFrame(() => {
      if (messagesRef.current) {
        messagesRef.current.scrollTop = messagesRef.current.scrollHeight;
      }
      setShowScrollToBottom(false);
    });
    if (window.innerWidth < 900) setSidebarOpen(false);
  }

  function renderConversationItem(
    conversation: (typeof conversations)[number],
    groupId: string
  ) {
    return (
      <div
        className={`ai-conversation-item ${
          conversation.id === activeConversationId ? "active" : ""
        } ${
          draggingConversationId === conversation.id
            ? "is-dragging"
            : ""
        } ${
          conversationDragTarget?.conversationId ===
          conversation.id
            ? `drop-${conversationDragTarget.placement}`
            : ""
        }`}
        data-chat-conversation-id={conversation.id}
        data-chat-conversation-group-id={groupId}
        key={conversation.id}
        onPointerDown={(event) =>
          beginConversationLongPress(event, conversation.id)
        }
      >
        <div
          className="ai-conversation-open"
          role="button"
          tabIndex={0}
          onClick={() => openConversation(conversation.id)}
          onKeyDown={(event) => {
            if (
              editingConversationId === conversation.id
            ) {
              return;
            }
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              openConversation(conversation.id);
            }
          }}
        >
          <MessageSquareText size={17} aria-hidden="true" />
          <span>
            {editingConversationId === conversation.id ? (
              <input
                className="ai-inline-rename-input ai-conversation-title-input"
                value={editingConversationTitle}
                maxLength={40}
                autoFocus
                aria-label={tr("对话名称")}
                onFocus={(event) =>
                  event.currentTarget.select()
                }
                onPointerDown={(event) =>
                  event.stopPropagation()
                }
                onClick={(event) => event.stopPropagation()}
                onDoubleClick={(event) =>
                  event.stopPropagation()
                }
                onChange={(event) =>
                  setEditingConversationTitle(event.target.value)
                }
                onBlur={() =>
                  commitConversationInlineRename(conversation.id)
                }
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    event.currentTarget.blur();
                  } else if (event.key === "Escape") {
                    event.preventDefault();
                    setEditingConversationTitle(
                      conversation.title
                    );
                    setEditingConversationId("");
                  }
                }}
              />
            ) : (
              <strong
                className="ai-inline-rename-target"
                title={tr("双击修改名称")}
                onDoubleClick={(event) => {
                  event.stopPropagation();
                  startConversationInlineRename(conversation);
                }}
              >
                {displayConversationTitleText(conversation.title)}
              </strong>
            )}
            <small>
              {new Date(conversation.updatedAt).toLocaleString(
                getAppLocale(),
                {
                  month: "numeric",
                  day: "numeric",
                  hour: "2-digit",
                  minute: "2-digit"
                }
              )}
            </small>
          </span>
        </div>
        <div className="ai-conversation-actions">
          <button
            type="button"
            className="ai-conversation-delete"
            data-no-group-drag
            data-no-conversation-drag
            aria-label={tr("删除对话：{title}", {
              title: displayConversationTitleText(
                conversation.title
              )
            })}
            title={tr("删除对话")}
            onClick={() =>
              removeConversation(
                conversation.id,
                conversation.title,
                groupId
              )
            }
          >
            <Trash2 size={16} aria-hidden="true" />
          </button>
        </div>
      </div>
    );
  }

  function scrollToConversationBottom() {
    const container = messagesRef.current;
    if (!container) return;
    container.scrollTo({
      top: container.scrollHeight,
      behavior: "smooth"
    });
    setShowScrollToBottom(false);
  }

  const orderedConversations = limitRecentConversations(conversations);
  const groupedConversationSections = conversationGroups
    .map((group) => ({
      group,
      conversations: sortConversationGroup(
        orderedConversations.filter(
          (conversation) =>
            conversation.groupId !== UNGROUPED &&
            effectiveConversationGroupId(
              conversation.groupId,
              conversationGroups
            ) === group.id
        )
      )
    }))
    .filter(
      ({ group, conversations: groupConversations }) =>
        groupConversations.length > 0 ||
        group.id === activeGroupId ||
        group.system === false
    );
  const ungroupedConversations = sortConversationGroup(
    orderedConversations.filter(
      (conversation) => conversation.groupId === UNGROUPED
    )
  );
  const selectedSkill = composerSkills.find(
    (skill) => skill.id === composerSkill
  );
  const answerModeLabel = tr(
    answerMode === "quick"
      ? "快速回答"
      : answerMode === "detailed"
        ? "详细解释"
        : "安全问药"
  );

  function toggleVoiceTranscript(messageId: string) {
    setRevealedVoiceTranscriptIds((current) => {
      const next = new Set(current);
      if (next.has(messageId)) next.delete(messageId);
      else next.add(messageId);
      return next;
    });
  }

  function fillVoiceTranscript(transcript: string) {
    setInput(transcript);
    void announceControlPrompt(
      tr("文字已填入输入框。")
    );
    window.setTimeout(() => {
      composerInputRef.current?.focus();
      composerInputRef.current?.setSelectionRange(
        transcript.length,
        transcript.length
      );
    }, 0);
  }

  async function copyMessage(text: string, messageId: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMessageId(messageId);
      setTimeout(() => setCopiedMessageId(""), 1500);
    } catch {
      // fallback
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      setCopiedMessageId(messageId);
      setTimeout(() => setCopiedMessageId(""), 1500);
    }
  }

  async function toggleSpeakMessage(
    messageId: string,
    text: string,
    language: AppLocale = activeLocale,
    dialectOverride?: ChineseDialect,
    dialectNameOverride?: string
  ) {
    const speechRunId = speechRunRef.current + 1;
    speechRunRef.current = speechRunId;
    if (speakingMessageId === messageId) {
      stopSpeaking();
      setSpeakingMessageId("");
      setSpeechNotice("");
      return;
    }
    stopSpeaking();
    setSpeechNotice("");
    const speechDialect =
      language === "zh-CN"
        ? dialectOverride ?? activeDialect
        : "mandarin";
    const playback = speakText(
      text,
      true,
      preferences.voiceMode,
      preferences.customVoiceId,
      {
        locale: language,
        dialect: speechDialect,
        customDialectName:
          language === "zh-CN"
            ? dialectNameOverride || getCustomDialectName()
            : ""
      }
    );
    setSpeakingMessageId(messageId);
    const started = await playback;
    if (speechRunRef.current !== speechRunId) return;
    const fallbackNotice = consumeSpeechFallbackNotice();
    const resetVoice = consumeSpeechFallbackVoiceReset();
    if (fallbackNotice) {
      if (resetVoice) updatePreferences({ voiceMode: "warm" });
      setSpeechNotice(fallbackNotice);
    }
    if (!started) {
      setSpeakingMessageId("");
      setSpeechNotice("朗读暂未开始，请稍后重试或切换其他音色。");
    }
  }

  function autoSpeakAnswer(
    messageId: string,
    text: string,
    language: AppLocale = activeLocale,
    dialectOverride?: ChineseDialect,
    dialectNameOverride?: string,
    forceSpeak = false
  ) {
    const latestState = useAppStore.getState();
    if (
      !forceSpeak &&
      (!latestState.profile.voiceEnabled ||
        !latestState.preferences.soundEnabled)
    ) {
      return;
    }
    const storedReply = latestState.conversations
      .flatMap((conversation) => conversation.messages)
      .find(
        (message) =>
          message.id === messageId &&
          message.role === "assistant"
      );
    const speechText =
      storedReply?.content?.trim() || text;
    const speechRunId = speechRunRef.current + 1;
    speechRunRef.current = speechRunId;
    const speechDialect =
      language === "zh-CN"
        ? dialectOverride ?? activeDialect
        : "mandarin";
    const autoPlayback = speakText(
      speechText,
      true,
      latestState.preferences.voiceMode,
      latestState.preferences.customVoiceId,
      {
        locale: language,
        dialect: speechDialect,
        customDialectName:
          language === "zh-CN"
            ? dialectNameOverride || getCustomDialectName()
            : ""
      }
    );
    setSpeakingMessageId(messageId);
    void autoPlayback.then((started) => {
      if (speechRunRef.current !== speechRunId) return;
      const fallbackNotice = consumeSpeechFallbackNotice();
      const resetVoice = consumeSpeechFallbackVoiceReset();
      if (fallbackNotice) {
        if (resetVoice) updatePreferences({ voiceMode: "warm" });
        setSpeechNotice(fallbackNotice);
      }
      if (!started) {
        setSpeakingMessageId("");
        setSpeechNotice("自动朗读暂未开始，可点击回答下方的朗读按钮重试。");
      }
    });
  }

  function stopGeneration() {
    generationRunRef.current += 1;
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    const pendingId =
      streamingMessageIdRef.current ||
      streamingMessageId ||
      regenerationTargetIdRef.current;
    if (pendingId) {
      const state = useAppStore.getState();
      const conversation = state.conversations.find(
        (item) =>
          item.id === state.activeConversationId ||
          item.messages.some(
            (message) => message.id === pendingId
          )
      );
      const pendingMessage = conversation?.messages.find(
        (message) => message.id === pendingId
      );
      if (pendingMessage && conversation) {
        const stopNotice = translateStaticText(
          "已停止生成。",
          activeLocale
        );
        const wasPending = pendingMessage.pending === true;
        const partial = pendingMessage.content.trim();
        replaceChatMessage(
          pendingId,
          {
            ...pendingMessage,
            content: wasPending
              ? partial || stopNotice
              : pendingMessage.content,
            pending: false,
            followUpContext: wasPending
              ? "none"
              : pendingMessage.followUpContext
          },
          conversation.id
        );
      }
    }
    setStreamingMessageId("");
    streamingMessageIdRef.current = "";
    setStages([]);
    setSending(false);
    autoScrollRef.current = false;
    speechRunRef.current += 1;
    setSpeakingMessageId("");
    setSpeechNotice("");
    stopSpeaking();
  }

  function regenerateMessage(messageId: string) {
    const context = resolveChatRegeneration(messages, messageId);
    if (context) {
      void submitQuestion(context.question, false, {
        regenerateMessageId: messageId,
        previousAnswer: context.previousAnswer,
        voiceOnly: context.voiceOnly,
        dialectOverride: context.dialect,
        dialectNameOverride: context.dialectName
      });
    }
  }

  function deleteSingleMessage(messageId: string) {
    const state = useAppStore.getState();
    const conversation = state.conversations.find(
      (item) => item.id === state.activeConversationId
    );
    const isLastMessage =
      conversation?.messages.length === 1 &&
      conversation.messages[0]?.id === messageId;
    if (speakingMessageId === messageId) {
      speechRunRef.current += 1;
      stopSpeaking();
      setSpeakingMessageId("");
    }
    deleteChatMessage(messageId, state.activeConversationId);
    if (isLastMessage) {
      setView("home");
      setStages([]);
      setInput("");
      setSpeechNotice("");
      autoScrollRef.current = false;
    }
  }

  function renderMessage(message: ChatMessage) {
    const ts = formatMessageTime(message.createdAt);
    const messageIndex = messages.findIndex((item) => item.id === message.id);
    const previousUserMessage = [...messages.slice(0, messageIndex)]
      .reverse()
      .find((item) => item.role === "user");
    const isStreaming = Boolean(message.pending);
    const hasVoiceAudioPlayer =
      message.role === "user" &&
      message.voiceOnly === true &&
      Boolean(
        message.audioDataUrl ||
          typeof message.audioDurationMs === "number"
      );
    const needsContentTranslation =
      activeLocale !== "zh-CN" &&
      message.id !== "welcome-message" &&
      !message.pending &&
      !message.language &&
      /\p{Script=Han}/u.test(message.content);
    const messageLanguage =
      message.id === "welcome-message" || needsContentTranslation
        ? activeLocale
        : message.language ??
          detectTextLanguage(message.content) ??
          activeLocale;
    const messageDialect =
      messageLanguage === "zh-CN"
        ? message.dialect ?? activeDialect
        : "mandarin";
    const messageDialectName =
      messageLanguage === "zh-CN"
        ? message.dialectName ||
          (messageDialect === "custom"
            ? getCustomDialectName()
            : "")
        : "";
    const rawDisplayMessageContent =
      message.id === "welcome-message"
        ? tr(message.content)
        : needsContentTranslation
          ? localizedMessageContentMap.get(message.content) || ""
          : message.content;
    const displayMessageContent =
      message.role === "assistant"
        ? cleanAnswerForChat(rawDisplayMessageContent, {
            allowCompanionTone:
              message.followUpContext === "daily"
          })
        : rawDisplayMessageContent;
    const responseMode = message.answerMode ?? "safety";
    const showRiskDetails =
      message.role === "assistant" &&
      responseMode === "safety" &&
      Boolean(
        message.riskCheck &&
          ["medium", "high", "emergency"].includes(message.riskCheck.level)
      );
    const canRegenerate =
      message.role === "assistant" &&
      !isStreaming &&
      !previousUserMessage?.emptyAudio &&
      !(
        previousUserMessage?.voiceOnly &&
        isTooShortVoiceCapture(previousUserMessage?.audioDurationMs)
      ) &&
      !(sending && streamingMessageId === message.id);
    const showSpeakAction =
      (message.role === "assistant" ||
        (message.role === "user" && !message.voiceOnly)) &&
      Boolean(message.content) &&
      !isStreaming;
    const canSpeak = showSpeakAction && automaticSpeechEnabled;
    const isSpeaking =
      automaticSpeechEnabled && speakingMessageId === message.id;
    const isCopied = copiedMessageId === message.id;
    const voiceTranscript =
      message.voiceOnly && !message.emptyAudio
        ? message.voiceTranscript?.trim() || ""
        : "";
    const voiceTranscriptRevealed =
      revealedVoiceTranscriptIds.has(message.id);
    const voiceTranscriptButton = voiceTranscript ? (
      <button
        type="button"
        className="msg-action-btn voice-transcript-toggle"
        aria-expanded={voiceTranscriptRevealed}
        onClick={() => toggleVoiceTranscript(message.id)}
      >
        <FileText size={14} aria-hidden="true" />
        {voiceTranscriptRevealed
          ? tr("收起文字")
          : tr("转文字")}
      </button>
    ) : null;
    const voiceTranscriptExpanded =
      voiceTranscript && voiceTranscriptRevealed ? (
        <div className="voice-transcript-panel">
          <p>{voiceTranscript}</p>
          <button
            type="button"
            className="msg-action-btn voice-transcript-fill"
            onClick={() => fillVoiceTranscript(voiceTranscript)}
          >
            <FileText size={14} aria-hidden="true" />
            {tr("填入输入框")}
          </button>
        </div>
      ) : null;
    const followUpQuestions =
      message.role === "assistant" && message.content && !isStreaming
        ? buildFollowUpQuestions({
            query:
              message.contextQuestion ||
              previousUserMessage?.voiceTranscript ||
              previousUserMessage?.content ||
              "",
            answer: message.content,
            history: messages.slice(0, messageIndex),
            medicineName:
              usableConversationMedicineContextName ||
              undefined,
            currentMedicationNames: medications
              .filter(
                (medication) =>
                  medication.status === "active"
              )
              .map((medication) => medication.name),
            hasCurrentMedications: medications.some(
              (medication) => medication.status === "active"
            ),
            currentVoiceMode: preferences.voiceMode,
            followUpContext: message.followUpContext,
            locale: messageLanguage
          })
        : [];

    return (
      <article
        className={`message ${message.role} ${isStreaming ? "streaming" : ""}`}
        key={message.id}
      >
        <div className="message-header">
          <div className="message-role">
            {message.role === "assistant" ? tr("智药有方") : tr("您")}
          </div>
        </div>
        <div
          className={`message-bubble ${
            hasVoiceAudioPlayer ? "voice-message-bubble" : ""
          }`}
        >
          {message.role === "assistant" ? (
            <>
              {message.content ? (
                needsContentTranslation && !displayMessageContent ? (
                  <span className="streaming-placeholder">
                    {localizedMessageTexts.loading
                      ? tr("正在转换内容…")
                      : tr("内容翻译暂不可用")}
                  </span>
                ) : (
                  <AssistantMarkdown content={displayMessageContent} />
                )
              ) : isStreaming ? (
                <span className="streaming-placeholder">
                  正在完整思考并核对回答，请稍候…
                </span>
              ) : null}
              {isStreaming && message.content ? (
                <span className="streaming-caret" aria-hidden="true" />
              ) : null}
            </>
          ) : message.voiceOnly ? (
            hasVoiceAudioPlayer ? (
              <div className="voice-only-audio-message">
                {message.dialectName ? (
                  <small>{message.dialectName}</small>
                ) : null}
                <VoiceMessagePlayer
                  src={message.audioDataUrl}
                  durationMs={message.audioDurationMs}
                />
              </div>
            ) : (
              <div className="voice-only-message-fallback">
                <span className="voice-only-message">
                  <Mic size={17} aria-hidden="true" />
                  <span>{tr("语音输入（不转文字）")}</span>
                  {message.dialectName ? (
                    <small>{message.dialectName}</small>
                  ) : null}
                </span>
              </div>
            )
          ) : (
            needsContentTranslation ? (
              displayMessageContent ? (
                displayMessageContent
              ) : (
                <span className="streaming-placeholder">
                  {localizedMessageTexts.loading
                    ? tr("正在转换内容…")
                    : tr("内容翻译暂不可用")}
                </span>
              )
            ) : (
              message.content
            )
          )}
        </div>
        {voiceTranscriptExpanded}
        {message.imageDataUrls?.length ? (
          <div className="message-image-grid">
            {message.imageDataUrls.map((image, index) => (
              <img
                key={`${message.id}-${index}`}
                src={image}
                alt={tr("用户上传的药品照片 {index}", {
                  index: index + 1
                })}
              />
            ))}
          </div>
        ) : null}
        {showRiskDetails && message.riskCheck ? (
          <MessageRisk
            riskCheck={message.riskCheck}
            language={messageLanguage}
          />
        ) : null}
        {followUpQuestions.length ? (
          <div className="answer-followups">
            {followUpQuestions.map((question) => {
              const rawMedicineName =
                usableConversationMedicineContextName ||
                undefined;
              const translatedQuestion = translateStaticText(
                question,
                messageLanguage
              );
              const displayQuestion =
                messageLanguage !== "zh-CN" && rawMedicineName
                  ? translatedQuestion.replaceAll(
                      rawMedicineName,
                      displayDrugName(
                        rawMedicineName,
                        messageLanguage
                      )
                    )
                  : translatedQuestion;
              return (
              <button
                type="button"
                key={question}
                onClick={() => void submitQuestion(displayQuestion)}
              >
                {displayQuestion}
                <ChevronRight size={15} aria-hidden="true" />
              </button>
              );
            })}
          </div>
        ) : null}
        {!isStreaming ? (
          <div className="message-actions">
            {voiceTranscriptButton}
            {message.content ? (
              <button
                type="button"
                className="msg-action-btn"
                title={isCopied ? tr("已复制") : tr("复制内容")}
                onClick={() =>
                  void copyMessage(
                    displayMessageContent || message.content,
                    message.id
                  )
                }
              >
                <Copy size={14} aria-hidden="true" />
                {isCopied ? tr("已复制") : tr("复制")}
              </button>
            ) : null}
            {showSpeakAction ? (
              <button
                type="button"
                className={`msg-action-btn ${isSpeaking ? "active" : ""}`}
                title={
                  !automaticSpeechEnabled
                    ? tr("自动朗读已关闭")
                    : isSpeaking
                      ? tr("停止朗读")
                      : tr("朗读内容")
                }
                disabled={!canSpeak}
                onClick={() =>
                  void toggleSpeakMessage(
                    message.id,
                    displayMessageContent || message.content,
                    messageLanguage,
                    messageDialect,
                    messageDialectName
                  )
                }
              >
                {!automaticSpeechEnabled ? (
                  <>
                    <VolumeX size={14} aria-hidden="true" />
                    {tr("朗读已关闭")}
                  </>
                ) : isSpeaking ? (
                  <>
                    <Square size={14} aria-hidden="true" />
                    {tr("停止")}
                  </>
                ) : (
                  <>
                    <Volume2 size={14} aria-hidden="true" />
                    {tr("朗读")}
                  </>
                )}
              </button>
            ) : null}
            {canRegenerate ? (
              <button
                type="button"
                className="msg-action-btn"
                title={tr("重新生成回答")}
                onClick={() => regenerateMessage(message.id)}
              >
                <RotateCcw size={14} aria-hidden="true" />
                {tr("重新生成")}
              </button>
            ) : null}
            <button
              type="button"
              className="msg-action-btn danger"
              title={tr("删除此条消息")}
              onClick={() =>
                deleteSingleMessage(message.id)
              }
            >
              <Trash2 size={14} aria-hidden="true" />
              {tr("删除")}
            </button>
          </div>
        ) : null}
        {ts ? (
          <div className={`message-footer ${message.role}`}>
            <div className="message-timestamp">{ts}</div>
          </div>
        ) : null}
      </article>
    );
  }

  const activeMedicationsForWelcome = medications.filter(
    (medication) => medication.status === "active"
  );
  const activeMedicationNamesForWelcome =
    activeMedicationsForWelcome.map(
      (medication) =>
        displayDrugName(medication.name) || medication.name
    );
  const lowSupplyMedicationForWelcome =
    activeMedicationsForWelcome.find(
      (medication) =>
        getMedicationSupplyStatus(medication).level === "urgent"
    ) ||
    activeMedicationsForWelcome.find(
      (medication) =>
        getMedicationSupplyStatus(medication).level === "soon"
    );
  const nowForWelcome = new Date();
  const unconfirmedDoseForWelcome = getTodayDoses(
    medications,
    doseEvents,
    nowForWelcome,
    profile.timeZone
  ).find(
    (dose) =>
      dose.status === "pending" &&
      Date.parse(dose.scheduledAt) <=
        nowForWelcome.getTime() + 15 * 60 * 1000
  );
  const welcomeRecommendations = buildWelcomeRecommendations({
    activeMedicationNames: activeMedicationNamesForWelcome,
    lowSupplyMedicationName: lowSupplyMedicationForWelcome
      ? displayDrugName(lowSupplyMedicationForWelcome.name) ||
        lowSupplyMedicationForWelcome.name
      : undefined,
    unconfirmedMedicationName: unconfirmedDoseForWelcome
      ? displayDrugName(unconfirmedDoseForWelcome.medication.name) ||
        unconfirmedDoseForWelcome.medication.name
      : undefined,
    conditions: profile.conditions[0]
      ? [translateDynamicText(profile.conditions[0])]
      : [],
    allergies: profile.allergies[0]
      ? [translateDynamicText(profile.allergies[0])]
      : [],
    history: messages,
    locale: activeLocale
  });
  const groupToDeleteConversationCount = groupToDelete
    ? conversations.filter(
        (conversation) =>
          conversation.groupId !== UNGROUPED &&
          effectiveConversationGroupId(
            conversation.groupId,
            conversationGroups
          ) === groupToDelete.id
      ).length
    : 0;
  const groupDeleteRemainingGroups = groupToDelete
    ? conversationGroups.filter(
        (group) => group.id !== groupToDelete.id
      )
    : [];
  const draggingGroup = draggingGroupId
    ? conversationGroups.find((group) => group.id === draggingGroupId)
    : undefined;
  const draggingGroupConversationCount = draggingGroupId
    ? conversations.filter(
        (conversation) =>
          conversation.groupId !== UNGROUPED &&
          effectiveConversationGroupId(
            conversation.groupId,
            conversationGroups
          ) === draggingGroupId
      ).length
    : 0;
  const draggingConversation = draggingConversationId
    ? conversations.find(
        (conversation) =>
          conversation.id === draggingConversationId
      )
    : undefined;
  const draggingConversationGroupName = draggingConversation
    ? (() => {
        const groupId = effectiveConversationGroupId(
          draggingConversation.groupId,
          conversationGroups
        );
        if (groupId === UNGROUPED) return "";
        return tr(
          conversationGroups.find(
            (group) => group.id === groupId
          )?.name || ""
        );
      })()
    : "";

  return (
    <div className="page chat-page">
      <section className="chat-unified-shell">
        <header className="ai-chat-header">
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <button
              type="button"
              className="icon-btn ai-sidebar-toggle"
              aria-label={
                sidebarOpen
                  ? tr("收起对话记录")
                  : tr("展开对话记录")
              }
              aria-expanded={sidebarOpen}
              onClick={() => setSidebarOpen((value) => !value)}
            >
              {sidebarOpen ? <PanelLeftClose size={20} /> : <PanelLeftOpen size={20} />}
            </button>
            <div className="ai-chat-brand">
              <span className="ai-chat-mark">
                <Sparkles size={21} aria-hidden="true" />
              </span>
              <span>
                <strong>{tr("智药有方")}</strong>
                <small>{tr("识药问药 · 家庭用药助手")}</small>
              </span>
            </div>
          </div>
          <div className="ai-chat-header-actions">
            <button
              className="btn btn-ghost ai-return-today"
              type="button"
              onClick={() => navigate("/today")}
            >
              <ArrowLeft size={18} aria-hidden="true" />
              {tr("今日")}
            </button>
            <span className="chip">
              <ShieldCheck size={15} aria-hidden="true" />
              {tr("已核对 {count} 种当前药物", {
                count: medications.filter(
                  (item) => item.status === "active"
                ).length
              })}
            </span>
            <label
              className="ai-header-dialect"
              title={tr(
                "当前方言会用于中文语音输入、中文回答和朗读。"
              )}
            >
              <MessageSquareText
                size={16}
                aria-hidden="true"
              />
              <span className="sr-only">
                {tr("当前方言")}
              </span>
              <select
                className="ai-dialect-select ai-header-dialect-select"
                aria-label={`${tr("当前方言")}: ${selectedDialectLabel}`}
                value={selectedDialectValue}
                onChange={(event) =>
                  selectComposerDialect(
                    event.target.value
                  )
                }
              >
                <optgroup label={tr("已收录方言")}>
                  {SELECTABLE_CHINESE_DIALECTS.map((dialect) => (
                    <option
                      value={dialect.id}
                      key={dialect.id}
                    >
                      {dialectDisplayLabel(dialect)}
                    </option>
                  ))}
                </optgroup>
                {learnedDialects.length ? (
                  <optgroup label={tr("我的方言")}>
                    {learnedDialects.map((entry) => (
                      <option
                        value={entry.id}
                        key={entry.id}
                      >
                        {entry.name}
                      </option>
                    ))}
                  </optgroup>
                ) : null}
              </select>
            </label>
            <button
              className="icon-btn"
              type="button"
              aria-label={
                automaticSpeechEnabled
                  ? tr("关闭自动朗读")
                  : tr("开启自动朗读")
              }
              title={
                automaticSpeechEnabled
                  ? tr("关闭自动朗读")
                  : tr("开启自动朗读")
              }
              onClick={() => {
                const next = !automaticSpeechEnabled;
                setAutomaticSpeechEnabled(next);
                if (!next) {
                  speechRunRef.current += 1;
                  setSpeakingMessageId("");
                  setSpeechNotice("");
                  stopSpeaking();
                } else {
                  void announceControlPrompt(
                    tr("自动朗读已开启。")
                  );
                }
              }}
            >
              {automaticSpeechEnabled ? (
                <Volume2 size={20} aria-hidden="true" />
              ) : (
                <VolumeX size={20} aria-hidden="true" />
              )}
            </button>
            <button
              className="icon-btn"
              type="button"
              aria-label={
                preferences.remindersEnabled
                  ? tr("关闭吃药提醒")
                  : tr("开启吃药提醒")
              }
              title={
                preferences.remindersEnabled
                  ? tr("关闭吃药提醒")
                  : tr("开启吃药提醒")
              }
              onClick={toggleReminders}
            >
              {preferences.remindersEnabled ? (
                <BellRing size={20} aria-hidden="true" />
              ) : (
                <BellOff size={20} aria-hidden="true" />
              )}
            </button>
          </div>
        </header>

        {reminderNotice ? (
          <div
            className="notice chat-unified-notice"
            role="status"
            style={{ margin: "8px 16px 0" }}
          >
            <BellRing size={16} aria-hidden="true" />
            {reminderNotice}
          </div>
        ) : null}

        <div
          className={`ai-chat-content ${sidebarOpen ? "sidebar-open" : ""} ${isResizing ? "is-resizing" : ""}`}
          style={{
            "--sidebar-width": `${sidebarWidth}px`
          } as React.CSSProperties}
        >
          {sidebarOpen ? (
            <button
              type="button"
              className="ai-sidebar-backdrop"
              aria-label={tr("关闭对话记录")}
              onClick={() => setSidebarOpen(false)}
            />
          ) : null}
          <aside className="ai-conversation-sidebar" aria-label={tr("历史对话记录")}>
            <div className="ai-sidebar-heading">
              <div>
                <strong>{tr("对话记录")}</strong>
                <small
                  title={tr("对话记录最多保留最近 {max} 条", {
                    max: MAX_RECENT_CONVERSATIONS
                  })}
                >
                  {tr("{count} 个对话", {
                    count: conversations.length
                  })}
                </small>
              </div>
              <div className="ai-sidebar-heading-actions">
                <button
                  className="icon-btn"
                  type="button"
                  aria-label={tr("新建分组")}
                  title={tr("新建分组")}
                  onClick={() => {
                    setNewGroupOpen((value) => !value);
                    setGroupError("");
                  }}
                >
                  <FolderPlus size={19} />
                </button>
                <button
                  className="icon-btn"
                  type="button"
                  aria-label={tr("新建对话")}
                  title={tr("新建对话")}
                  onClick={() => startNewConversation()}
                >
                  <Plus size={20} />
                </button>
              </div>
            </div>
            {newGroupOpen ? (
              <form
                className="ai-group-create"
                onSubmit={(event) => {
                  event.preventDefault();
                  createGroupAndOpen();
                }}
              >
                <label className="sr-only" htmlFor="chat-new-group-name">
                  {tr("分组名称")}
                </label>
                <input
                  id="chat-new-group-name"
                  className="input ai-group-create-input"
                  value={newGroupName}
                  maxLength={24}
                  placeholder={tr("例如：高血压用药")}
                  autoFocus
                  onChange={(event) => {
                    setNewGroupName(event.target.value);
                    setGroupError("");
                  }}
                />
                <div className="ai-group-create-actions">
                  <button
                    className="btn btn-primary"
                    type="submit"
                  >
                    {tr("创建")}
                  </button>
                  <button
                    className="btn btn-ghost"
                    type="button"
                    onClick={() => {
                      setNewGroupOpen(false);
                      setNewGroupName("");
                      setGroupError("");
                    }}
                  >
                    {tr("取消")}
                  </button>
                </div>
                {groupError ? (
                  <p className="ai-group-create-error" role="alert">
                    {groupError}
                  </p>
                ) : null}
              </form>
            ) : null}
            <div className="ai-conversation-list">
              {groupedConversationSections.map(
                ({ group, conversations: groupConversations }) => {
                  const isCollapsed = collapsedGroupIds.includes(
                    group.id
                  );
                  const isDragging =
                    draggingGroupId === group.id;
                  const dropPlacement =
                    dragTarget?.groupId === group.id
                      ? dragTarget.placement
                      : conversationDragTarget?.groupId ===
                            group.id &&
                          !conversationDragTarget.conversationId
                        ? "before"
                        : "";
                  return (
                    <section
                      className={`ai-conversation-group ${
                        isCollapsed ? "is-collapsed" : ""
                      } ${isDragging ? "is-dragging" : ""} ${
                        dropPlacement
                          ? `drop-${dropPlacement}`
                          : ""
                      }`}
                      data-chat-group-id={group.id}
                      key={group.id}
                      onPointerDown={(event) =>
                        beginGroupLongPress(event, group.id)
                      }
                    >
                      <div className="ai-conversation-group-heading">
                        <button
                          type="button"
                          className="ai-conversation-group-toggle"
                          data-no-group-drag
                          aria-expanded={!isCollapsed}
                          aria-label={tr(
                            isCollapsed
                              ? "展开“{group}”分组"
                              : "收起“{group}”分组",
                            { group: tr(group.name) }
                          )}
                          title={tr(
                            isCollapsed ? "展开分组" : "收起分组"
                          )}
                          onClick={() =>
                            toggleConversationGroup(group.id)
                          }
                        >
                          {isCollapsed ? (
                            <ChevronRight
                              size={15}
                              aria-hidden="true"
                            />
                          ) : (
                            <ChevronDown
                              size={15}
                              aria-hidden="true"
                            />
                          )}
                        </button>
                        <span>
                          {editingGroupId === group.id ? (
                            <input
                              className="ai-inline-rename-input ai-group-title-input"
                              value={editingGroupName}
                              maxLength={24}
                              autoFocus
                              aria-label={tr("分组名称")}
                              onFocus={(event) =>
                                event.currentTarget.select()
                              }
                              onPointerDown={(event) =>
                                event.stopPropagation()
                              }
                              onClick={(event) =>
                                event.stopPropagation()
                              }
                              onDoubleClick={(event) =>
                                event.stopPropagation()
                              }
                              onChange={(event) =>
                                setEditingGroupName(
                                  event.target.value
                                )
                              }
                              onBlur={() =>
                                commitGroupInlineRename(group.id)
                              }
                              onKeyDown={(event) => {
                                if (event.key === "Enter") {
                                  event.preventDefault();
                                  event.currentTarget.blur();
                                } else if (
                                  event.key === "Escape"
                                ) {
                                  event.preventDefault();
                                  setEditingGroupName(group.name);
                                  setEditingGroupId("");
                                }
                              }}
                            />
                          ) : (
                            <strong
                              className="ai-inline-rename-target"
                              title={tr("双击修改名称")}
                              onDoubleClick={(event) => {
                                event.stopPropagation();
                                startGroupInlineRename(group);
                              }}
                            >
                              {tr(group.name)}
                            </strong>
                          )}
                          <small>
                            {tr("{count} 个对话", {
                              count: groupConversations.length
                            })}
                          </small>
                        </span>
                        <div className="ai-conversation-group-actions">
                          <button
                            type="button"
                            className="ai-conversation-group-add"
                            data-no-group-drag
                            aria-label={tr("在“{group}”中新建对话", {
                              group: tr(group.name)
                            })}
                            title={tr("在此分组新建对话")}
                            onClick={() =>
                              startNewConversation(group.id)
                            }
                          >
                            <Plus size={15} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className="ai-conversation-group-delete"
                            data-no-group-drag
                            aria-label={tr("删除分组：{group}", {
                              group: tr(group.name)
                            })}
                            title={tr("删除分组")}
                            onClick={() => openGroupDelete(group)}
                          >
                            <Trash2
                              size={14}
                              aria-hidden="true"
                            />
                          </button>
                        </div>
                      </div>
                      {isCollapsed ? null : groupConversations.length ? (
                        groupConversations.map((conversation) => (
                          <div
                            className={`ai-conversation-item ${
                              conversation.id === activeConversationId
                                ? "active"
                                : ""
                            } ${
                              draggingConversationId === conversation.id
                                ? "is-dragging"
                                : ""
                            } ${
                              conversationDragTarget?.conversationId ===
                              conversation.id
                                ? `drop-${conversationDragTarget.placement}`
                                : ""
                            }`}
                            data-chat-conversation-id={conversation.id}
                            data-chat-conversation-group-id={group.id}
                            key={conversation.id}
                            onPointerDown={(event) =>
                              beginConversationLongPress(
                                event,
                                conversation.id
                              )
                            }
                          >
                            <div
                              className="ai-conversation-open"
                              role="button"
                              tabIndex={0}
                              onClick={() =>
                                openConversation(conversation.id)
                              }
                              onKeyDown={(event) => {
                                if (
                                  editingConversationId ===
                                  conversation.id
                                ) {
                                  return;
                                }
                                if (
                                  event.key === "Enter" ||
                                  event.key === " "
                                ) {
                                  event.preventDefault();
                                  openConversation(conversation.id);
                                }
                              }}
                            >
                              <MessageSquareText
                                size={17}
                                aria-hidden="true"
                              />
                              <span>
                                {editingConversationId ===
                                conversation.id ? (
                                  <input
                                    className="ai-inline-rename-input ai-conversation-title-input"
                                    value={
                                      editingConversationTitle
                                    }
                                    maxLength={40}
                                    autoFocus
                                    aria-label={tr("对话名称")}
                                    onFocus={(event) =>
                                      event.currentTarget.select()
                                    }
                                    onPointerDown={(event) =>
                                      event.stopPropagation()
                                    }
                                    onClick={(event) =>
                                      event.stopPropagation()
                                    }
                                    onDoubleClick={(event) =>
                                      event.stopPropagation()
                                    }
                                    onChange={(event) =>
                                      setEditingConversationTitle(
                                        event.target.value
                                      )
                                    }
                                    onBlur={() =>
                                      commitConversationInlineRename(
                                        conversation.id
                                      )
                                    }
                                    onKeyDown={(event) => {
                                      if (
                                        event.key === "Enter"
                                      ) {
                                        event.preventDefault();
                                        event.currentTarget.blur();
                                      } else if (
                                        event.key === "Escape"
                                      ) {
                                        event.preventDefault();
                                        setEditingConversationTitle(
                                          conversation.title
                                        );
                                        setEditingConversationId("");
                                      }
                                    }}
                                  />
                                ) : (
                                  <strong
                                    className="ai-inline-rename-target"
                                    title={tr("双击修改名称")}
                                    onDoubleClick={(event) => {
                                      event.stopPropagation();
                                      startConversationInlineRename(
                                        conversation
                                      );
                                    }}
                                  >
                                    {displayConversationTitleText(
                                      conversation.title
                                    )}
                                  </strong>
                                )}
                                <small>
                                  {new Date(
                                    conversation.updatedAt
                                  ).toLocaleString(getAppLocale(), {
                                    month: "numeric",
                                    day: "numeric",
                                    hour: "2-digit",
                                    minute: "2-digit"
                                  })}
                                </small>
                              </span>
                            </div>
                            <div className="ai-conversation-actions">
                              <button
                                type="button"
                                className="ai-conversation-delete"
                                data-no-group-drag
                                data-no-conversation-drag
                                aria-label={tr("删除对话：{title}", {
                                  title: displayConversationTitleText(
                                    conversation.title
                                  )
                                })}
                                title={tr("删除对话")}
                                onClick={() =>
                                  removeConversation(
                                    conversation.id,
                                    conversation.title,
                                    group.id
                                  )
                                }
                              >
                                <Trash2
                                  size={16}
                                  aria-hidden="true"
                                />
                              </button>
                            </div>
                          </div>
                        ))
                      ) : (
                        <p className="ai-group-empty">
                          {tr("这个分组还没有对话")}
                        </p>
                      )}
                    </section>
                  );
                }
              )}
              {!conversationGroups.length &&
              !conversations.length ? (
                <div className="ai-conversations-empty">
                  <span className="ai-conversations-empty-icon">
                    <Sparkles size={23} aria-hidden="true" />
                  </span>
                  <strong>{tr("还没有对话")}</strong>
                  <p>
                    {tr(
                      "可以直接开始问药，或使用下面功能。"
                    )}
                  </p>
                  <div className="ai-conversations-empty-actions">
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => startNewConversation()}
                    >
                      <MessageCircleHeart
                        size={17}
                        aria-hidden="true"
                      />
                      {tr("开始问药")}
                    </button>
                    <button
                      type="button"
                      className="btn"
                      onClick={startCameraScan}
                    >
                      <Camera size={17} aria-hidden="true" />
                      {tr("拍照识药")}
                    </button>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => navigate("/catalog")}
                    >
                      <BookOpenText
                        size={17}
                        aria-hidden="true"
                      />
                      {tr("药品百科")}
                    </button>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => navigate("/herbs")}
                    >
                      <Leaf size={17} aria-hidden="true" />
                      {tr("识中药材")}
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => setNewGroupOpen(true)}
                    >
                      <FolderPlus
                        size={17}
                        aria-hidden="true"
                      />
                      {tr("新建分组")}
                    </button>
                  </div>
                </div>
              ) : null}
              {ungroupedConversations.length ? (
                <div
                  className={`ai-standalone-conversations ${
                    groupedConversationSections.length
                      ? "has-group-separator"
                      : ""
                  }`}
                  data-chat-ungrouped-id={UNGROUPED}
                >
                  {ungroupedConversations.map((conversation) =>
                    renderConversationItem(
                      conversation,
                      UNGROUPED
                    )
                  )}
                </div>
              ) : null}
            </div>
          </aside>

          <div
            className={`ai-sidebar-resizer ${isResizing ? "active" : ""}`}
            role="separator"
            aria-orientation="vertical"
            aria-label={tr("拖拽调整对话记录宽度")}
            onMouseDown={(event) => {
              event.preventDefault();
              resizeStartRef.current = {
                mouseX: event.clientX,
                width: latestSidebarWidth.current
              };
              setIsResizing(true);
            }}
          />

          <div className="ai-chat-main">
        {searchParams.get("concern") === "1" ? (
          <div className="notice warm chat-unified-notice">
            <ShieldCheck size={20} aria-hidden="true" />
            已记录您不舒服，并尝试把求助摘要发送给已授权家属。如果症状紧急，请直接拨打 120。
          </div>
        ) : null}

        <div className={`ai-chat-stage ${view === "home" ? "is-home" : "is-conversation"}`}>
          {view === "home" ? (
            <>
              <section className="ai-chat-welcome">
                <span className="ai-chat-welcome-icon">
                  <Sparkles size={30} aria-hidden="true" />
                </span>
                <h1>{tr("有什么用药问题，直接问我")}</h1>
              </section>
              <section className="ai-recommendations" aria-label={tr("为你推荐")}>
                <p>{tr("为你推荐")}</p>
                {messages.length > 1 ? (
                  <button
                    type="button"
                    className="ai-recommendation"
                    onClick={() => setView("conversation")}
                  >
                    <MessageCircleHeart size={20} aria-hidden="true" />
                    继续上一次用药对话
                  </button>
                ) : null}
                {welcomeRecommendations.slice(0, 2).map((question) => (
                  <button
                    type="button"
                    className="ai-recommendation"
                    key={question}
                    onClick={() => void submitQuestion(question)}
                  >
                    <MessageCircleHeart size={20} aria-hidden="true" />
                    {tr(question)}
                  </button>
                ))}
              </section>
            </>
          ) : (
            <>
              {photoNotice ? (
                <div className="notice chat-unified-notice">
                  <Camera size={20} aria-hidden="true" />
                  <span>
                    {photoNotice}{" "}
                    <button
                      type="button"
                      className="notice-action"
                      onClick={() =>
                        navigate("/add-medication?from=chat&review=1")
                      }
                    >
                      去核对并加入用药
                    </button>
                  </span>
                </div>
              ) : null}
              <div
                className="chat-messages"
                aria-live="polite"
                ref={messagesRef}
                onScroll={updateScrollAvailability}
              >
                {messages.map(renderMessage)}
                {photoBusy ? (
                  <article className="message assistant">
                    <div className="message-role">智药有方</div>
                    <div className="message-bubble">
                      <span
                        style={{
                          display: "flex",
                          alignItems: "flex-start",
                          gap: 10,
                          lineHeight: 1.6
                        }}
                      >
                        <LoaderCircle
                          size={20}
                          className="spin"
                          aria-hidden="true"
                        />
                        <span>
                          <strong>正在核对这张药品或中药材照片</strong>
                          <br />
                          {tr(photoProgress || "正在准备识别")}
                        </span>
                      </span>
                    </div>
                  </article>
                ) : null}
                {sending && !streamingMessageId ? (
                  <article className="message assistant">
                    <div className="message-role">智药有方</div>
                    <div className="message-bubble">
                      <span style={{ display: "flex", alignItems: "center", gap: 9 }}>
                        <LoaderCircle size={20} className="spin" aria-hidden="true" />
                        {tr(thinkingLabel)}
                      </span>
                    </div>
                  </article>
                ) : null}
              </div>
              {showScrollToBottom ? (
                <button
                  type="button"
                  className="chat-scroll-bottom"
                  aria-label={tr("直达回答底部")}
                  title={tr("直达底部")}
                  onClick={scrollToConversationBottom}
                >
                  <ArrowDown size={22} aria-hidden="true" />
                </button>
              ) : null}
            </>
          )}
        </div>

        <div className="ai-composer-wrap">
          <div className="ai-composer">
            <div className="ai-search-field">
              <span className="sr-only">{tr("输入您想问的用药问题")}</span>
              <textarea
                ref={composerInputRef}
                rows={1}
                value={input}
                placeholder={
                  chatModeEnabled
                    ? tr("随便聊聊吧，我在听…")
                    : composerSkill
                    ? tr(
                        composerSkills.find(
                          (item) => item.id === composerSkill
                        )?.placeholder || ""
                      )
                        : tr("有什么用药问题，直接问我…")
                }
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    void submitQuestion();
                  }
                }}
              />
            <div className="ai-composer-actions">
              <div className="ai-composer-leading">
                <button
                  className="ai-round-tool"
                  type="button"
                  aria-label={tr("开始新对话")}
                  title={tr("新建对话")}
                  onClick={() => startNewConversation("assistant")}
                >
                  <Plus size={21} aria-hidden="true" />
                </button>
                <button
                  className="ai-round-tool"
                  type="button"
                  aria-label={tr("拍照识药")}
                  title={tr("拍照识药")}
                  onClick={startCameraScan}
                >
                  <Camera size={21} aria-hidden="true" />
                </button>
                <div
                  className={`ai-voice-input-group ${
                    speech.listening || speech.processing
                      ? "is-voice-active"
                      : ""
                  }`}
                  role="group"
                  aria-label={tr("语音输入设置")}
                >
                  <button
                    type="button"
                    className={`ai-mic-button ${
                      speech.listening
                        ? "listening"
                        : ""
                    }`}
                    aria-label={tr(
                      voiceInputMode === "voiceOnly"
                        ? "按住说方言，不转文字"
                        : "按住说话，松开后转文字"
                    )}
                    title={tr(
                      voiceInputMode === "voiceOnly"
                        ? "不转文字，按输入方言回答和朗读"
                        : "语音转成文字后发送"
                    )}
                    disabled={
                      !speech.supported ||
                      speech.processing ||
                      continuousVoiceEnabled
                    }
                    onContextMenu={(event) =>
                      event.preventDefault()
                    }
                    onPointerDown={(event) => {
                      if (
                        event.button !== 0 ||
                        speech.listening ||
                        continuousVoiceEnabled
                      ) {
                        return;
                      }
                      event.preventDefault();
                      event.currentTarget.setPointerCapture(
                        event.pointerId
                      );
                      setSpeechNotice("");
                      stopSpeaking();
                      speech.start();
                    }}
                    onPointerUp={speech.stop}
                    onPointerCancel={speech.stop}
                  >
                    {speech.processing ? (
                      <LoaderCircle
                        size={20}
                        className="spin"
                        aria-hidden="true"
                      />
                    ) : (
                      <Mic
                        size={21}
                        aria-hidden="true"
                      />
                    )}
                  </button>
                  <button
                    type="button"
                    className={`ai-voice-mode-toggle ${
                      voiceInputMode === "voiceOnly"
                        ? "is-voice-only"
                        : "is-transcribe"
                    }`}
                    aria-pressed={
                      voiceInputMode === "voiceOnly"
                    }
                    aria-label={tr(
                      voiceInputMode === "voiceOnly"
                        ? "当前不转文字，点击切换为转文字"
                        : "当前转文字，点击切换为不转文字"
                    )}
                    title={tr(
                      voiceInputMode === "voiceOnly"
                        ? "当前不转文字，点击切换为转文字"
                        : "当前转文字，点击切换为不转文字"
                    )}
                    onClick={toggleVoiceInputMode}
                  >
                    {voiceInputMode === "voiceOnly" ? (
                      <Volume2
                        size={16}
                        aria-hidden="true"
                      />
                    ) : (
                      <FileText
                        size={16}
                        aria-hidden="true"
                      />
                    )}
                    <span>
                      {tr(
                        voiceInputMode === "voiceOnly"
                          ? "不转文字"
                          : "转文字"
                      )}
                    </span>
                  </button>
                  <span className="sr-only ai-voice-mode-hint">
                    {tr(
                      voiceInputMode === "voiceOnly"
                        ? "不显示文字；自动识别方言并按该方言回答和朗读"
                        : "识别后把文字填入输入框"
                    )}
                  </span>
                </div>
              </div>

              <div
                className="ai-composer-mode-dock"
                role="group"
                aria-label={tr("连续语音与聊天模式")}
              >
                <button
                  type="button"
                  className={`ai-mode-dock-button continuous ${
                    continuousVoiceEnabled
                      ? "active"
                      : ""
                  }`}
                  aria-pressed={
                    continuousVoiceEnabled
                  }
                  onClick={toggleContinuousVoice}
                >
                  {continuousVoiceEnabled ? (
                    <Square
                      size={16}
                      aria-hidden="true"
                    />
                  ) : (
                    <MessageCircleHeart
                      size={17}
                      aria-hidden="true"
                    />
                  )}
                  {continuousVoiceEnabled
                    ? tr("结束连续对话")
                    : tr("连续语音对话")}
                </button>
                <button
                  type="button"
                  className={`ai-mode-dock-button chat ${
                    chatModeEnabled ? "active" : ""
                  }`}
                  aria-pressed={chatModeEnabled}
                  onClick={() =>
                    setCompanionChatMode(
                      !chatModeEnabled
                    )
                  }
                >
                  <MessageCircleHeart
                    size={17}
                    aria-hidden="true"
                  />
                  {chatModeEnabled
                    ? tr("退出聊天")
                    : tr("聊天模式")}
                </button>
              </div>

              <div className="ai-send-group">
                <div className="ai-skill-picker">
                  <button
                    className="ai-skill-trigger"
                    type="button"
                    aria-expanded={skillMenuOpen}
                    aria-haspopup="menu"
                    onClick={() => setSkillMenuOpen((value) => !value)}
                  >
                    <span>
                      <strong>{selectedSkill?.label || "智能问药"}</strong>
                      <small>{answerModeLabel}</small>
                    </span>
                    <ChevronDown size={17} aria-hidden="true" />
                  </button>
                  {skillMenuOpen ? (
                    <div className="ai-skill-menu" role="menu">
                      <p>技能</p>
                      <button
                        type="button"
                        className={!composerSkill ? "active" : ""}
                        onClick={() => {
                          setComposerSkill(undefined);
                          setSkillMenuOpen(false);
                        }}
                      >
                        <Sparkles size={18} aria-hidden="true" />
                        {tr("智能问药")}
                      </button>
                      {composerSkills.map((skill) => {
                        const Icon = skill.icon;
                        return (
                          <button
                            type="button"
                            className={
                              composerSkill === skill.id ? "active" : ""
                            }
                            key={skill.id}
                            onClick={() => {
                              setComposerSkill(skill.id);
                              setSkillMenuOpen(false);
                              if (skill.id === "photo") startCameraScan();
                            }}
                          >
                            <Icon size={18} aria-hidden="true" />
                            {tr(skill.label)}
                          </button>
                        );
                      })}
                      <span className="ai-skill-divider" />
                      <p>{tr("回答方式")}</p>
                      {(
                        [
                          [
                            "safety",
                            "安全问药",
                            "风险边界与立即行动",
                            ShieldCheck
                          ],
                          [
                            "quick",
                            "快速回答",
                            "一句结论，重点最短",
                            Zap
                          ],
                          [
                            "detailed",
                            "详细解释",
                            "原因、管理与求助条件",
                            FileText
                          ]
                        ] as Array<
                          [AnswerMode, string, string, typeof ShieldCheck]
                        >
                      ).map(([value, label, description, Icon]) => (
                        <button
                          type="button"
                          className={answerMode === value ? "active" : ""}
                          aria-pressed={answerMode === value}
                          key={value}
                          onClick={() => {
                            setAnswerMode(value);
                            setSkillMenuOpen(false);
                          }}
                        >
                          <Icon size={18} aria-hidden="true" />
                          <span className="ai-answer-mode-copy">
                            <strong>{tr(label)}</strong>
                            <small>{tr(description)}</small>
                          </span>
                        </button>
                      ))}
                      <span className="ai-skill-divider" />
                      <button
                        type="button"
                        className="research"
                        onClick={() => {
                          setSkillMenuOpen(false);
                          navigate(selectedSkill?.researchPath || "/catalog");
                        }}
                      >
                        <ExternalLink size={18} aria-hidden="true" />
                        {tr(
                          selectedSkill?.researchLabel ||
                            "深入研究药品"
                        )}
                      </button>
                    </div>
                  ) : null}
                </div>
                {speech.listening ? (
                  <button
                    className="ai-send-button stop"
                    type="button"
                    aria-label={tr("结束语音")}
                    onClick={speech.stop}
                  >
                    <Square size={18} aria-hidden="true" />
                  </button>
                ) : sending ? (
                  <button
                    className="ai-send-button stop"
                    type="button"
                    aria-label={tr("停止生成")}
                    title={tr("停止生成")}
                    onClick={stopGeneration}
                  >
                    <Square size={18} aria-hidden="true" />
                  </button>
                ) : (
                  <button
                    className="ai-send-button"
                    type="button"
                    aria-label={tr("发送")}
                    disabled={!input.trim()}
                    onClick={() => void submitQuestion()}
                  >
                    <Send size={20} aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
            </div>
            <div className={`ai-voice-status ${!speechNotice && (speech.error || wake.error) ? "error" : ""}`} aria-live="polite">
              {continuousVoiceEnabled
                ? speech.error
                  ? speech.error
                  : speechNotice
                    ? speechNotice
                    : speech.processing
                      ? "正在识别刚才的话，请稍候…"
                      : speech.listening
                        ? "正在聆听，说完停顿约 3 秒会自动发送。"
                        : tr(
                            continuousVoiceSource === "wake"
                              ? "我在，连续语音对话已开启。您可以直接问药，或者告诉我想做什么。"
                              : "连续语音对话已开启。"
                          )
                : speechNotice
                ? speechNotice
                : speech.error
                ? speech.error
                : wake.error
                  ? wake.error
                  : speech.processing
                    ? tr("正在识别刚才的话，请稍候…")
                    : speech.listening
                      ? tr(
                          voiceInputMode === "voiceOnly"
                            ? "正在聆听，不转文字，松开后会直接回答并朗读。"
                            : "正在聆听，松开后会先转成文字。"
                        )
                      : speech.interim
                        ? `正在听：${speech.interim}`
                        : ""}
            </div>
          </div>
        </div>
          </div>
        </div>
      </section>
      <CameraCaptureModal
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCapture={(imageDataUrl) => {
          setCameraOpen(false);
          void scanMedicationImage(imageDataUrl);
        }}
      />
      {conversationToDelete ? (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={() => setConversationToDelete(undefined)}
        >
          <section
            ref={conversationDialogRef}
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-conversation-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <h2 id="delete-conversation-title">{tr("删除这段对话？")}</h2>
            <p>
              {tr(
                "“{title}”删除后不能恢复，其他对话和用药档案不会受影响。",
                {
                  title: displayConversationTitleText(
                    conversationToDelete.title
                  )
                }
              )}
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-danger"
                onClick={confirmDeleteConversation}
              >
                <Trash2 size={18} aria-hidden="true" />
                {tr("确认删除")}
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => setConversationToDelete(undefined)}
              >
                取消
              </button>
            </div>
          </section>
        </div>
      ) : null}
      {groupToDelete ? (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={() => {
            setGroupToDelete(undefined);
            setGroupDeleteDestinationId("");
          }}
        >
          <section
            ref={groupDialogRef}
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-group-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <h2 id="delete-group-title">{tr("删除这个分组？")}</h2>
            <p>
              {tr(
                groupToDeleteConversationCount > 0
                  ? "确定删除分组“{group}”吗？请选择其中对话的处理方式。"
                  : "确定删除空分组“{group}”吗？",
                { group: tr(groupToDelete.name) }
              )}
            </p>
            {groupToDeleteConversationCount > 0 ? (
              <label className="field" style={{ marginTop: 14 }}>
                <span className="field-label">
                  {tr("其中 {count} 个对话移动到", {
                    count: groupToDeleteConversationCount
                  })}
                </span>
                <select
                  className="select"
                  value={groupDeleteDestinationId}
                  onChange={(event) =>
                    setGroupDeleteDestinationId(event.target.value)
                  }
                >
                  {groupDeleteRemainingGroups.map((group) => (
                    <option value={group.id} key={group.id}>
                      {tr(group.name)}
                    </option>
                  ))}
                  <option value={UNGROUPED}>
                    {tr("移出分组（未分组）")}
                  </option>
                  <option value={DELETE_GROUP_CONVERSATIONS}>
                    {tr("一并删除这些对话")}
                  </option>
                </select>
              </label>
            ) : null}
            {!groupDeleteRemainingGroups.length &&
            groupToDeleteConversationCount > 0 ? (
              <div className="notice" style={{ marginTop: 14 }}>
                {tr(
                  "这是最后一个分组；可把对话移到“未分组”，或一并删除。"
                )}
              </div>
            ) : null}
            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-danger"
                disabled={
                  groupToDeleteConversationCount > 0 &&
                  !groupDeleteDestinationId
                }
                onClick={confirmDeleteGroup}
              >
                <Trash2 size={18} aria-hidden="true" />
                {tr("确认删除分组")}
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setGroupToDelete(undefined);
                  setGroupDeleteDestinationId("");
                }}
              >
                {tr("取消")}
              </button>
            </div>
          </section>
        </div>
      ) : null}
      {draggingGroup ? (
        <div
          className="ai-group-drag-preview"
          style={{
            left: dragPoint.x,
            top: dragPoint.y
          }}
          aria-hidden="true"
        >
          <span>
            <strong>{tr(draggingGroup.name)}</strong>
            <small>
              {tr("{count} 个对话", {
                count: draggingGroupConversationCount
              })}
            </small>
          </span>
        </div>
      ) : null}
      {draggingConversation ? (
        <div
          className="ai-conversation-drag-preview"
          style={{
            left: conversationDragPoint.x,
            top: conversationDragPoint.y
          }}
          aria-hidden="true"
        >
          <MessageSquareText size={16} />
          <span>
            <strong>
              {displayConversationTitleText(
                draggingConversation.title
              )}
            </strong>
            {draggingConversationGroupName ? (
              <small>{draggingConversationGroupName}</small>
            ) : null}
          </span>
        </div>
      ) : null}
    </div>
  );
}

function MessageRisk({
  riskCheck,
  language = getAppLocale()
}: {
  riskCheck: RiskCheck;
  language?: AppLocale;
}) {
  const localizedSnapshot = useLocalizedDrugNames(
    riskCheck.medicationSnapshot,
    language
  );
  return (
    <div className="message-risk">
      <div className="message-risk-top">
        <h4>{riskCheck.title}</h4>
        <RiskBadge level={riskCheck.level} />
      </div>
      <p>{riskCheck.nextStep}</p>
      <details style={{ marginTop: 10 }}>
        <summary style={{ color: "var(--primary)", fontWeight: 700 }}>
          <ChevronDown size={16} style={{ verticalAlign: "middle" }} aria-hidden="true" />
          {tr("查看依据与核查范围")}
        </summary>
        <p style={{ marginTop: 8 }}>
          {tr("本次核对：")}
          {localizedSnapshot.values
            .filter(Boolean)
            .join(listSeparatorFor(language)) ||
            tr("没有当前药物")}
        </p>
        <SourcesBlock sourceIds={riskCheck.sourceIds} />
      </details>
    </div>
  );
}
