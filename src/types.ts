import type { AppLocale, ChineseDialect } from "./lib/i18n";

export type UserRole = "elder" | "family" | "admin";

export type RiskLevel = "low" | "medium" | "high" | "unknown" | "emergency";

export type MedicationStatus = "active" | "stopped" | "pending";

export type DoseStatus = "taken" | "later" | "skipped" | "unsure" | "pending";

export type MissedDoseReason =
  | "forgot"
  | "ran_out"
  | "side_effect"
  | "clinician_paused"
  | "refused"
  | "other";

export type SourceType =
  | "prescription"
  | "medicine-label"
  | "risk-rule"
  | "safety-policy"
  | "professional-note";

export interface KnowledgeSource {
  id: string;
  title: string;
  type: SourceType;
  excerpt: string;
  reviewed: boolean;
}

export interface MedicationSource {
  type: SourceType;
  title: string;
  capturedAt: string;
  imageDataUrl?: string;
  confirmed: boolean;
}

export interface Medication {
  id: string;
  name: string;
  genericName: string;
  ingredients: string[];
  dosage: string;
  strength?: string;
  packageSpec?: string;
  dosageSource?: "label" | "catalog" | "ai";
  dosageBasis?: string;
  frequency: string;
  times: string[];
  relation: string;
  instructions: string;
  price?: string;
  startDate: string;
  endDate?: string;
  status: MedicationStatus;
  reminderEnabled: boolean;
  reminderScheduleUpdatedAt?: string;
  remainingDoses?: number;
  refillReminderDays?: number;
  stockUpdatedAt?: string;
  source: MedicationSource;
  confidence: number;
  createdAt: string;
  updatedAt: string;
}

export interface DoseEvent {
  id: string;
  medicationId: string;
  scheduledAt: string;
  status: DoseStatus;
  updatedAt: string;
  snoozedUntil?: string;
  snoozeCount?: number;
  note?: string;
  reason?: MissedDoseReason;
  reasonNote?: string;
}

export interface FamilyRiskReview {
  reviewedAt: string;
  reviewedBy: string;
}

export interface RiskCheck {
  id: string;
  level: RiskLevel;
  title: string;
  summary: string;
  nextStep: string;
  reasons: string[];
  sourceIds: string[];
  involvedMedicationIds: string[];
  medicationSnapshot: string[];
  createdAt: string;
  trackInRiskSummary?: boolean;
  familyReview?: FamilyRiskReview;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
  language?: "zh-CN" | "en-US" | "ko-KR";
  dialect?: ChineseDialect;
  dialectName?: string;
  voiceOnly?: boolean;
  voiceTranscript?: string;
  emptyAudio?: boolean;
  audioDataUrl?: string;
  audioDurationMs?: number;
  answerMode?: "quick" | "safety" | "detailed";
  imageDataUrls?: string[];
  riskCheck?: RiskCheck;
  pending?: boolean;
  contextQuestion?: string;
  followUpContext?:
    | "daily"
    | "standard"
    | "none"
    | "guided-operation"
    | "page-command"
    | "confirmation"
    | "medicine";
}

export interface Conversation {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: ChatMessage[];
  medicineContext?: IntakeDraft;
  topicState?: ConversationTopicState;
  healthProfileSignature?: string;
  groupId?: string;
  position?: number;
}

export interface ConversationTopicState {
  subject: "self" | "other" | "mixed" | "unknown";
  subjectLabel?: string;
  medicineNames: string[];
  lastUserQuestion: string;
  lastAssistantConclusion: string;
  updatedAt: string;
}

export interface ConversationGroup {
  id: string;
  name: string;
  system?: boolean;
  createdAt: string;
}

export interface LocalAccount {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  householdCode?: string;
  familyCode: string;
  linkedFamilyCodes: string[];
  serverAccountId?: string;
  sessionToken?: string;
  passwordHash: string;
  passwordSalt: string;
  encryptedPassword?: string;
  createdAt: string;
  disabled?: boolean;
}

export type ElderSex = "unknown" | "male" | "female";
export type KidneyFunctionStatus =
  | "unknown"
  | "normal"
  | "mild"
  | "moderate"
  | "severe"
  | "dialysis";
export type LiverFunctionStatus = "unknown" | "normal" | "impaired";
export type AlcoholUseStatus =
  | "unknown"
  | "none"
  | "occasional"
  | "regular";

export interface ElderProfile {
  name: string;
  age: number;
  conditions: string[];
  allergies: string[];
  timeZone: string;
  healthProfileCompleted: boolean;
  healthProfilePromptSeen: boolean;
  visionPreference: "standard" | "large" | "extra-large";
  voiceEnabled: boolean;
  sex?: ElderSex;
  heightCm?: number;
  weightKg?: number;
  kidneyFunction?: KidneyFunctionStatus;
  liverFunction?: LiverFunctionStatus;
  swallowingDifficulty?: boolean;
  alcoholUse?: AlcoholUseStatus;
  medicalRecordSummary?: string;
  updatedAt?: string;
}

export interface EmergencyContact {
  id: string;
  name: string;
  relation: string;
  phone: string;
  kind: "family" | "caregiver" | "emergency";
  linkedAccountId?: string;
}

export interface ConsentSettings {
  shareMedicationSummary: boolean;
  shareMissedDose: boolean;
  shareHighRisk: boolean;
  shareEmergency: boolean;
  allowSosContact: boolean;
}

export interface AuditEvent {
  id: string;
  type:
    | "medication-added"
    | "medication-updated"
    | "dose-updated"
    | "risk-checked"
    | "settings-updated"
    | "data-exported"
    | "data-deleted"
    | "sos-opened"
    | "sos-notified"
    | "emergency-call"
    | "contact-call";
  summary: string;
  createdAt: string;
  metadata?: Record<string, string | number | boolean>;
}

export interface IntakeDraft {
  imageDataUrl?: string;
  rawText: string;
  name: string;
  genericName: string;
  ingredientsText: string;
  dosage: string;
  strength?: string;
  packageSpec?: string;
  dosageSource?: "label" | "catalog" | "ai";
  dosageBasis?: string;
  frequency: string;
  times: string[];
  relation: string;
  instructions: string;
  price?: string;
  remainingDoses?: number;
  refillReminderDays?: number;
  confidence: number;
  lowConfidenceFields: string[];
  createdAt: string;
}

export interface AppPreferences {
  notificationsEnabled: boolean;
  remindersEnabled: boolean;
  soundEnabled: boolean;
  speechUpdatedAt?: string;
  voiceMode: "warm" | "clear" | "male" | "calm" | "custom";
  customVoiceId?: string;
  customVoiceName?: string;
  customVoices: Array<{
    id: string;
    name: string;
    createdAt: string;
  }>;
  highContrast: boolean;
  fontScale: "standard" | "large" | "extra-large";
  locale?: AppLocale;
  chineseDialect?: ChineseDialect;
  customDialectName?: string;
  learnedDialects?: LearnedDialect[];
  activeLearnedDialectId?: string;
  assistantMemories?: AssistantMemoryItem[];
  assistantMemoryUpdatedAt?: string;
  assistantMemoryTombstones?: Record<string, string>;
}

export type AssistantMemoryKind =
  | "identity"
  | "preference"
  | "routine"
  | "family"
  | "note";

export interface AssistantMemoryItem {
  id: string;
  kind: AssistantMemoryKind;
  content: string;
  language?: AppLocale;
  createdAt: string;
  updatedAt: string;
}

export interface LearnedDialect {
  id: string;
  name: string;
  baseDialect: ChineseDialect;
  createdAt: string;
}

export type DiscomfortSymptomCode =
  | "dizziness"
  | "chest_tightness"
  | "stomach"
  | "bleeding"
  | "other";

export interface DiscomfortRecord {
  id: string;
  symptoms: DiscomfortSymptomCode[];
  note?: string;
  medicationNames: string[];
  createdAt: string;
}

export type MedicationChangeAction =
  | "added"
  | "updated"
  | "stopped"
  | "deleted";

export interface MedicationChange {
  id: string;
  medicationId: string;
  medicationName: string;
  action: MedicationChangeAction;
  changedFields?: string[];
  changedBy: string;
  createdAt: string;
}

export type FamilyAlertAcknowledgement =
  | "seen"
  | "contacting"
  | "contacted"
  | "refill_arranged"
  | "sent_to_care"
  | "unable_to_reach";

export interface FamilyAlert {
  id: string;
  type:
    | "concern"
    | "sos"
    | "refill"
    | "discomfort"
    | "contact"
    | "request";
  title: string;
  message: string;
  createdAt: string;
  handledAt?: string;
  handledBy?: string;
  referenceId?: string;
  medicationName?: string;
  remainingDoses?: number;
  daysRemaining?: number | null;
  urgent?: boolean;
  symptomCodes?: DiscomfortSymptomCode[];
  note?: string;
  medicationNames?: string[];
  acknowledgement?: FamilyAlertAcknowledgement;
  handlingNote?: string;
  assignedTo?: string;
  updatedAt?: string;
}

export interface FamilyReply {
  id: string;
  alertId?: string;
  source?: "message-center";
  message: string;
  createdAt: string;
  sentBy: string;
  direction?: "family-to-elder" | "elder-to-family";
  recipientName?: string;
  recipientAccountId?: string;
  recipientAccountName?: string;
  kind?: "message" | "callback" | "refill-request";
  replyToId?: string;
  deliveryStatus?: "local" | "sending" | "sent" | "failed";
  readAt?: string;
}

export interface AccountWorkspace {
  familyCode: string;
  profile: ElderProfile;
  emergencyContacts: EmergencyContact[];
  consent: ConsentSettings;
  medications: Medication[];
  doseEvents: DoseEvent[];
  riskChecks: RiskCheck[];
  conversations: Conversation[];
  conversationGroups?: ConversationGroup[];
  activeConversationId: string;
  intakeDraft?: IntakeDraft;
  auditEvents: AuditEvent[];
  familyAlerts: FamilyAlert[];
  discomfortRecords?: DiscomfortRecord[];
  medicationChanges?: MedicationChange[];
  familyReplies?: FamilyReply[];
  preferences: AppPreferences;
  lastLocalSaveAt?: string;
  conversationDeletedAt?: string;
  lastSyncedAt?: string;
  cloudRevision?: number;
}

export interface AppState {
  schemaVersion: number;
  role: UserRole;
  accounts: LocalAccount[];
  workspaces: Record<string, AccountWorkspace>;
  sessionAccountId?: string;
  familyCode: string;
  profile: ElderProfile;
  emergencyContacts: EmergencyContact[];
  consent: ConsentSettings;
  medications: Medication[];
  doseEvents: DoseEvent[];
  riskChecks: RiskCheck[];
  conversations: Conversation[];
  conversationGroups: ConversationGroup[];
  activeConversationId: string;
  intakeDraft?: IntakeDraft;
  auditEvents: AuditEvent[];
  familyAlerts: FamilyAlert[];
  discomfortRecords?: DiscomfortRecord[];
  medicationChanges?: MedicationChange[];
  familyReplies?: FamilyReply[];
  preferences: AppPreferences;
  lastLocalSaveAt?: string;
  conversationDeletedAt?: string;
  lastSyncedAt?: string;
  cloudRevision?: number;
}

export interface CloudSnapshot {
  version: 1;
  familyCode: string;
  updatedAt: string;
  elderName: string;
  profile: Pick<
    ElderProfile,
    | "age"
    | "conditions"
    | "allergies"
    | "timeZone"
    | "visionPreference"
    | "healthProfileCompleted"
    | "healthProfilePromptSeen"
    | "voiceEnabled"
    | "sex"
    | "heightCm"
    | "weightKg"
    | "kidneyFunction"
    | "liverFunction"
    | "swallowingDifficulty"
    | "alcoholUse"
    | "medicalRecordSummary"
    | "updatedAt"
  >;
  consent: ConsentSettings;
  medications: Medication[];
  doseEvents: DoseEvent[];
  riskChecks: RiskCheck[];
  emergencyContacts: EmergencyContact[];
  familyAlerts?: FamilyAlert[];
  discomfortRecords?: DiscomfortRecord[];
  medicationChanges?: MedicationChange[];
  familyReplies?: FamilyReply[];
  conversations?: Conversation[];
  conversationGroups?: ConversationGroup[];
  conversationDeletedAt?: string;
  preferences?: AppPreferences;
  intakeDraft?: IntakeDraft;
}

export interface SharedKnowledgeBase {
  version: string;
  reviewStatus: string;
  sources: KnowledgeSource[];
  articles: Array<{
    id: string;
    terms: string[];
    title: string;
    plainText: string;
    riskLevel: RiskLevel;
    sourceIds: string[];
  }>;
  interactionRules: Array<{
    id: string;
    terms: string[];
    riskLevel: RiskLevel;
    title: string;
    summary: string;
    nextStep: string;
    sourceIds: string[];
  }>;
  highRiskMedications: Array<{
    name: string;
    aliases: string[];
    sourceIds: string[];
  }>;
  emergencyKeywords: string[];
}

export interface AssistantStage {
  id: string;
  label: string;
  status: "pending" | "active" | "done";
}

export interface AssistantResponse {
  message: string;
  riskCheck: RiskCheck;
  stages: AssistantStage[];
  mode: "rules" | "llm";
  groundingOnly?: boolean;
  conversationOnly?: boolean;
}
