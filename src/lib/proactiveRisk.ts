import type {
  DoseEvent,
  ElderProfile,
  FamilyAlert,
  Medication,
  RiskCheck
} from "../types";
import { trackableRiskChecks } from "./riskTracking";
import { getAppLocale, listSeparator, tr } from "./i18n";
import { localizeDrugNameFromDictionary } from "./nameDictionaries";
import {
  localizeFamilyAlertForScenario,
  localizeRiskCheckForScenario
} from "./localizedFallback";

export interface ProactiveRiskInsight {
  id: string;
  level: "high" | "medium" | "low";
  title: string;
  detail: string;
  action: string;
  metric?: string;
}

interface ProactiveRiskInput {
  medications: Medication[];
  doseEvents: DoseEvent[];
  riskChecks: RiskCheck[];
  familyAlerts: FamilyAlert[];
  profile?: Partial<ElderProfile>;
  now?: Date;
}

function normalize(value: string): string {
  return value.replace(/\s+/g, "").toLowerCase();
}

function withinDays(value: string, days: number, now: Date): boolean {
  const time = new Date(value).getTime();
  return Number.isFinite(time) && now.getTime() - time <= days * 86_400_000;
}

export function buildProactiveRiskInsights({
  medications,
  doseEvents,
  riskChecks,
  familyAlerts,
  profile,
  now = new Date()
}: ProactiveRiskInput): ProactiveRiskInsight[] {
  const activeMedications = medications.filter(
    (medication) => medication.status === "active"
  );
  const localizeMedicationName = (name: string) =>
    localizeDrugNameFromDictionary(name, getAppLocale()) ||
    name;
  const insights: ProactiveRiskInsight[] = [];
  const recentDoseEvents = doseEvents.filter((event) =>
    withinDays(event.scheduledAt, 7, now)
  );
  const taken = recentDoseEvents.filter(
    (event) => event.status === "taken"
  ).length;
  const missed = recentDoseEvents.filter(
    (event) => event.status === "skipped" || event.status === "unsure"
  ).length;
  const actionable = taken + missed;
  const adherenceRate = actionable
    ? Math.round((taken / actionable) * 100)
    : null;

  const kidney = profile?.kidneyFunction;
  if (
    activeMedications.length &&
    (kidney === "mild" ||
      kidney === "moderate" ||
      kidney === "severe" ||
      kidney === "dialysis")
  ) {
    const severe =
      kidney === "severe" || kidney === "dialysis";
    insights.push({
      id: `profile-kidney-${kidney}`,
      level: severe ? "high" : "medium",
      title: tr("肾功能异常：当前用药需要重新核对"),
      detail: tr(
        "最新健康资料显示肾功能{status}，部分药物可能需要减量或避免使用。",
        {
          status: tr(
            kidney === "mild"
              ? "轻度异常"
              : kidney === "moderate"
                ? "中度异常"
                : kidney === "dialysis"
                  ? "透析中"
                  : "重度异常"
          )
        }
      ),
      action: tr(
        "请携当前全部药物让医生或药师结合最新检查结果核对，不要自行改量、停药或加药。"
      )
    });
  }

  if (
    activeMedications.length &&
    profile?.liverFunction === "impaired"
  ) {
    insights.push({
      id: "profile-liver-impaired",
      level: "medium",
      title: tr("肝功能异常：部分药物代谢会受影响"),
      detail: tr(
        "最新健康资料显示肝功能异常，当前用药需要重新核对代谢和剂量风险。"
      ),
      action: tr(
        "请让医生或药师核对当前药物和肝功能结果，先不要自行加量或停药。"
      )
    });
  }

  const solidMedication = activeMedications.find((medication) =>
    /片|胶囊|颗粒|丸|散/.test(
      `${medication.name}${medication.dosage}`
    )
  );
  if (profile?.swallowingDifficulty === true && solidMedication) {
    insights.push({
      id: "profile-swallowing-difficulty",
      level: "medium",
      title: tr("有吞咽困难：口服药剂型需要核对"),
      detail: tr(
        "当前正在使用片剂、胶囊或颗粒剂，吞咽困难时可能需要调整剂型。"
      ),
      action: tr(
        "不要自行掰开、压碎或嚼碎缓释片、控释片和肠溶片，请先让医生或药师确认合适剂型。"
      )
    });
  }

  if (
    activeMedications.length &&
    (profile?.alcoholUse === "occasional" ||
      profile?.alcoholUse === "regular")
  ) {
    const regular = profile.alcoholUse === "regular";
    insights.push({
      id: "profile-alcohol-use",
      level: regular ? "high" : "medium",
      title: tr("有饮酒习惯：需要核对药物与酒精风险"),
      detail: tr(
        "最新健康资料显示{alcohol}，当前正在使用{count}种药物。",
        {
          alcohol: tr(
            regular ? "经常饮酒" : "偶尔饮酒"
          ),
          count: activeMedications.length
        }
      ),
      action: tr(
        "服药期间尽量不饮酒，尤其使用头孢、镇静催眠药、降糖药或抗凝药时，请先让医生或药师核对。"
      )
    });
  }

  if (missed >= 2) {
    insights.push({
      id: "repeated-missed-doses",
      level: missed >= 3 ? "high" : "medium",
      title: tr("近 7 天多次未确认或未服药"),
      detail: tr(
        "过去 7 天记录了 {count} 次“没有服用”或“还不确定”。",
        { count: missed }
      ),
      action:
        tr(
          "先联系老人确认原因；不要直接补服或加倍，涉及抗凝药、胰岛素等药物时联系医生或药师。"
        ),
      metric: tr("{count} 次", { count: missed })
    });
  }

  const duplicateGroups = new Map<string, Medication[]>();
  for (const medication of activeMedications) {
    for (const ingredient of medication.ingredients) {
      const key = normalize(ingredient);
      if (!key) continue;
      duplicateGroups.set(key, [
        ...(duplicateGroups.get(key) || []),
        medication
      ]);
    }
  }
  const duplicate = [...duplicateGroups.entries()].find(
    ([, group]) => new Set(group.map((item) => item.id)).size > 1
  );
  if (duplicate) {
    insights.push({
      id: "duplicate-active-ingredient",
      level: "high",
      title: tr("当前清单可能出现重复成分：{ingredient}", {
        ingredient: localizeMedicationName(duplicate[0])
      }),
      detail: duplicate[1]
        .map((item) => localizeMedicationName(item.name))
        .join(listSeparator()),
      action:
        tr(
          "不要自行叠加服用。请让医生或药师核对总剂量，并确认是否需要停用其中一种。"
        )
    });
  }

  const highRiskReminderOff = activeMedications.find(
    (medication) =>
      medication.reminderEnabled === false &&
      /华法林|阿司匹林|胰岛素|抗凝|氯吡格雷|替格瑞洛|利伐沙班|地高辛|胺碘酮/.test(
        `${medication.name}${medication.ingredients.join("")}`
      )
  );
  if (highRiskReminderOff) {
    insights.push({
      id: "high-risk-reminder-off",
      level: "high",
      title: tr("{name}的提醒处于关闭状态", {
        name: localizeMedicationName(highRiskReminderOff.name)
      }),
      detail: tr("这类药物漏服后通常不能自行加倍补服。"),
      action:
        tr(
          "打开提醒，并让开药医生或药师确认漏服处理方式；不要自行停药或补双倍。"
        )
    });
  }

  if (activeMedications.length >= 5) {
    insights.push({
      id: "polypharmacy",
      level: "medium",
      title: tr("当前同时使用 5 种或更多药物"),
      detail: tr("当前清单共有 {count} 种在用药物。", {
        count: activeMedications.length
      }),
      action:
        tr(
          "复诊时携带完整药盒或用药清单，请医生或药师集中核对相互作用和重复成分。"
        ),
      metric: tr("{count} 种", {
        count: activeMedications.length
      })
    });
  }

  const recentHighRisk = trackableRiskChecks(riskChecks).find(
    (riskCheck) =>
      (riskCheck.level === "high" || riskCheck.level === "emergency") &&
      withinDays(riskCheck.createdAt, 14, now)
  );
  if (recentHighRisk) {
    const displayRisk = localizeRiskCheckForScenario(
      recentHighRisk,
      activeMedications
    );
    insights.push({
      id: "recent-high-risk",
      level: "high",
      title: tr("最近仍有未解决的高风险用药提示"),
      detail: displayRisk.title,
      action:
        displayRisk.nextStep ||
        tr("请让医生或药师核对此项风险，不要自行调整药物。")
    });
  }

  const unhandledAlerts = familyAlerts.filter(
    (alert) =>
      !alert.handledAt &&
      withinDays(alert.createdAt, 15, now)
  );
  if (unhandledAlerts.length) {
    const alertCopy = localizeFamilyAlertForScenario(
      unhandledAlerts[0]
    );
    insights.push({
      id: "unhandled-family-alert",
      level: "high",
      title: tr("有尚未处理的身体不适或求助"),
      detail: alertCopy.message,
      action:
        tr(
          "尽快联系老人确认当前状态；胸痛、呼吸困难、意识异常或明显出血时立即拨打 120。"
        ),
      metric: tr("{count} 条", {
        count: unhandledAlerts.length
      })
    });
  }

  if (adherenceRate !== null && adherenceRate < 70 && missed < 2) {
    insights.push({
      id: "low-adherence",
      level: "medium",
      title: tr("近 7 天服药确认率偏低"),
      detail: tr("已记录操作中，确认服用的比例为 {rate}%。", {
        rate: adherenceRate
      }),
      action:
        tr(
          "先确认是否只是忘记点击记录，再询问是否存在吞咽、取药或记忆困难。"
        ),
      metric: `${adherenceRate}%`
    });
  }

  if (!insights.length) {
    insights.push(
      activeMedications.length
        ? {
            id: "stable-trend",
            level: "low",
            title: tr("近 7 天暂未发现明显用药异常趋势"),
            detail: adherenceRate === null
              ? tr("当前没有足够的服药操作记录。")
              : tr("已记录操作中的确认服用比例为 {rate}%。", {
                  rate: adherenceRate
                }),
            action:
              tr(
                "继续保持按时确认和记录；新增药物或出现身体不适时及时重新核查。"
              )
          }
        : {
            id: "start-profile",
            level: "low",
            title: tr("还没有当前用药数据"),
            detail: tr(
              "建立用药清单后，系统才能分析趋势和主动风险。"
            ),
            action: tr(
              "根据实际处方添加药物，不要为了体验功能填写不存在的药。"
            )
          }
    );
  }

  const rank: Record<ProactiveRiskInsight["level"], number> = {
    high: 0,
    medium: 1,
    low: 2
  };
  return insights.sort((left, right) => rank[left.level] - rank[right.level]);
}
