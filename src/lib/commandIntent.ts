function compact(value: string): string {
  return value
    .toLowerCase()
    .replace(/[\s，。,.!?！？、：:；;"'“”‘’（）()]/g, "");
}

/**
 * 用户在问“怎么做、为什么、在哪里”时，只应得到操作说明，
 * 不能把句子里的“打开、关闭、拍照、删除”等目标词误当成立即执行命令。
 */
export function isInstructionalQuestion(input: string): boolean {
  const text = compact(input);
  if (!text) return false;
  return /(?:怎么|怎样|如何|步骤|怎么操作|如何操作|在哪里|在哪儿|从哪里|是什么|什么意思|有什么区别|有什么作用|为什么|怎么会|能不能教我|教我)/.test(
    text
  ) || /(?:howto|howdo|howcan|whereis|wherecan|whatis|whatdoes|whydoes|pleasetellmehow|tellmehow|showmehow|teachmehow|explainhow)/.test(
    text
  ) || /(?:어떻게|어디|무엇|왜|방법)/.test(text);
}
