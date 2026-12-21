const SELF_REFERENTIAL_ADDRESSING =
  /不喊您|不叫您.*就叫您|像老邻居|像邻居.*亲/;
const NORMAL_MODE_ONLY_DISALLOWED =
  /拉家常|唠家常|我陪着您慢慢来|我陪您慢慢来|用药小帮手/;
const LEGACY_STOPPED_MARKER =
  /_{0,2}\s*\(?Generation stopped(?:; local safety answer retained)?\.?\)?_{0,2}/i;
const LEGACY_STOPPED_MARKER_GLOBAL =
  /_{0,2}\s*\(?Generation stopped(?:; local safety answer retained)?\.?\)?_{0,2}/gi;
const DEFAULT_INTERRUPTED_NOTICE =
  "回答已停止，可点击“重新生成”继续。";

export function normalizeLegacyInterruptedAnswer(
  content: string,
  replacement = DEFAULT_INTERRUPTED_NOTICE
): string {
  return content
    .replace(LEGACY_STOPPED_MARKER_GLOBAL, replacement)
    .replaceAll(DEFAULT_INTERRUPTED_NOTICE, replacement)
    .replaceAll(
      "응답이 중지되었습니다. 계속하려면 ‘다시 생성’을 누르세요.",
      replacement
    )
    .replace(/\n{3,}/g, "\n\n");
}

export function isLegacyInterruptedAnswerOnly(
  content: string
): boolean {
  if (!LEGACY_STOPPED_MARKER.test(content)) return false;
  return !content
    .replace(LEGACY_STOPPED_MARKER_GLOBAL, "")
    .replace(/[\s_()[\]（）【】]/g, "");
}

function removeDisallowedPersonaSentences(
  content: string,
  allowCompanionTone: boolean
): string {
  const disallowed = allowCompanionTone
    ? SELF_REFERENTIAL_ADDRESSING
    : new RegExp(
        `${SELF_REFERENTIAL_ADDRESSING.source}|${NORMAL_MODE_ONLY_DISALLOWED.source}`
      );
  return content
    .split("\n")
    .map((line) => {
      if (!disallowed.test(line)) return line;
      const prefix =
        line.match(
          /^(\s*(?:#{1,6}\s+|[-*]\s+|\d+\.\s+|>\s*)?)/
        )?.[1] || "";
      const body = line.slice(prefix.length);
      const sentences =
        body.match(/[^。！？.!?～~]+[。！？.!?～~]?/g) || [body];
      const kept = sentences
        .map((sentence) =>
          allowCompanionTone
            ? sentence
            : sentence
                .replace(
                  /您家的用药小帮手/g,
                  "您的家庭用药助手"
                )
                .replace(/用药小帮手/g, "用药助手")
        )
        .filter(
          (sentence) =>
            !disallowed.test(sentence)
        );
      return kept.length ? `${prefix}${kept.join("")}` : "";
    })
    .join("\n");
}

function removeExactDuplicateParagraphs(content: string): string {
  const seen = new Set<string>();
  return content
    .split(/\n\s*\n/)
    .filter((paragraph) => {
      const key = paragraph
        .replace(/[*_`#>\-]/g, "")
        .replace(/[\s，。！？.!?；;：:、]/g, "")
        .toLowerCase();
      if (!key) return true;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .join("\n\n");
}

export function cleanAnswerForChat(
  content: string,
  options: {
    allowCompanionTone?: boolean;
    interruptedNotice?: string;
  } = {}
): string {
  const cleaned = normalizeLegacyInterruptedAnswer(
    content,
    options.interruptedNotice
  )
    .replace(/^#{1,6}\s+[^\n]+(?:\r?\n)+/, "")
    .replace(/^\*\*[^*\n]+\*\*\s*(?:\r?\n)+/, "")
    .replace(
      /^#{1,6}\s*(?:结论|当前回答|回答边界|完整解释|判断依据|下一步|当前问题的详细说明|本次答复的详细说明|详细说明)\s*$/gmu,
      ""
    )
    .replace(/^\*\*风险等级[：:][^\n*]+\*\*\s*$/gmu, "")
    // 统一移除机械的元话语开场，包括模型自行生成的同义表达。
    .replace(
      /^[ \t]*(?:我(?:就)?(?:来)?|咱们)?(?:直接说重点|直接讲重点|直说重点|直接说结论|直接回答|简短说明|先说结论|先给结论|可以这样理解|简单直接地说|从目前情况看|从目前来看|最要紧的是|简单来说|一句话说)[：:，,、\s]*/gmu,
      ""
    );
  return removeExactDuplicateParagraphs(
    removeDisallowedPersonaSentences(
      cleaned,
      options.allowCompanionTone === true
    )
  )
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
