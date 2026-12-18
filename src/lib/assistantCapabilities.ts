function normalize(value: string): string {
  return value
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/[\s，。,.!?！？、：:；;"'“”‘’（）()]/g, "");
}

function greeting(profileName: string): string {
  const name = profileName.trim();
  return name ? `${name}，` : "";
}

/**
 * 功能说明和页面操作都采用本地确定回答，避免“这个页面”被当成
 * 普通问药或通用身份介绍，也避免给老人输出冗长说明。
 */
export function buildAssistantHelpReply(
  query: string,
  profileName = ""
): string | undefined {
  const normalized = normalize(query);
  if (!normalized || normalized.length > 80) return undefined;
  const name = greeting(profileName);

  const asksCurrentPage =
    /(这个页面|当前页面|本页面|这页|这里|问药识药页面|问药识药).*(有什么功能|有哪些功能|能做什么|能干什么|怎么用|怎么操作|功能)/.test(
      normalized
    );
  if (asksCurrentPage) {
    return `${name}这是“问药识药”页面。您可以打字、按住说话，或切换“转文字/不转文字”；也能点相机识药，查药品百科、中药材和多药对账。上方可开连续语音对话和聊天模式，左侧可整理对话；直接说“拍照加药”或“打开求助页面”，我也会帮您操作。`;
  }

  const asksAllCapabilities =
    /(现在)?你.*(能干什么|能做什么|会做什么|能帮我做什么|能帮我干什么|会哪些功能|有什么功能|哪些功能)|(所有|全部)功能.*(说|讲|介绍|是哪些)/.test(
      normalized
    );
  if (asksAllCapabilities) {
    return `${name}我能帮您拍照识药、拍照加药，查药品用法、副作用和能否一起用，查看今日用药和余量提醒；也能调字体、开点读、设提醒、打开健康资料、复诊摘要、急救卡或求助页面。还能陪您聊天，并记住您明确让我记的称呼、习惯和喜好。`;
  }

  if (
    /(语音输入|按住说话|转文字|不转文字|连续语音).*(怎么|如何|区别|不同|什么|在哪|怎么开|怎么关)/.test(
      normalized
    )
  ) {
    return "点“转文字”说话，会把话变成文字放进输入框；点“不转文字”，会按您说的方言回答并朗读。点“连续语音对话”后可以一直说，停顿约 3 秒会自动发送；点“结束连续对话”就停止。";
  }

  if (
    /(拍照识药|拍照|相机|拍药盒).*(怎么|如何|能做什么|做什么|有什么用|在哪)/.test(
      normalized
    )
  ) {
    return "点输入框旁的相机就能拍照识药。想加药时直接说“拍照加药”，我会先问您是否确认，再打开拍照加药页面；看不清药盒时，可以在核对页补拍说明书。";
  }

  if (
    /(聊天模式).*(什么|什么意思|有什么用|在哪|怎么用|区别)/.test(
      normalized
    )
  ) {
    return "“聊天模式”在输入框上方、“连续语音对话”旁边。开启后会像陪您说话一样回答；关闭后仍然可以正常问药和查用药安全。";
  }

  if (
    /(左侧|左边|历史|对话记录|分组).*(怎么|如何|什么|能做什么|怎么用)/.test(
      normalized
    )
  ) {
    return "左侧的对话可以单击打开、双击名称修改名称、长按拖动位置；点加号新建对话，垃圾桶删除，也可以新建、收起或删除分组。";
  }

  if (
    /(怎么操作页面|能帮我操作什么|可以操作什么|有哪些操作).*(吗)?/.test(
      normalized
    )
  ) {
    return "您可以直接说“把字体调大”“开启高对比”“打开用药清单”“拍照加药”或“打开求助页面”。会改用药记录的操作，我会先再确认一次；没做到的事也不会说已经完成。";
  }

  return undefined;
}
