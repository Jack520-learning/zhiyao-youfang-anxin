/**
 * 语音识别和连续对话常会把开头词重复转写，例如“现在现在能喝酒吗”。
 * 只合并紧挨着的完整重复短语和少量常见单字，不处理正常的叠词。
 */
export function normalizeDialogueInput(value: string): string {
  let text = String(value || "")
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+/g, " ")
    .trim();
  if (!text) return "";

  for (let round = 0; round < 4; round += 1) {
    const next = text
      .replace(
        /([\u4e00-\u9fa5A-Za-z]{2,8})(?:[\s，,、]*)\1+/gu,
        "$1"
      )
      .replace(
        /([我你他她它这那能可要去来吃喝是在有就还的])(?:[\s，,、]*)\1+/gu,
        "$1"
      );
    if (next === text) break;
    text = next;
  }

  return text
    .replace(/\s+/g, " ")
    .replace(/\s+([，。！？；：,.!?;:])/g, "$1")
    .replace(/([，。！？；：,.!?;:])\1+/g, "$1")
    .trim();
}
