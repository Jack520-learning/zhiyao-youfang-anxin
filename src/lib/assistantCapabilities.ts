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

function asksForFeatures(normalized: string): boolean {
  return /(有什么功能|有哪些功能|能做什么|能干什么|会做什么|怎么用|怎么操作|有什么用|有什么用途|有什么区别|什么意思|是什么|在哪|功能)/.test(
    normalized
  );
}

function buildWholeWebsiteFeatures(profileName: string): string {
  return `${greeting(profileName)}整个“智药有方·安心药伴”网页包括：
1. 今日：查看下一次用药，确认已吃、稍后提醒或未服用，记录漏服原因和服药后不适，查看全天安排、按时比例、余药提醒、风险提示与家属回复，还能听今日用药。
2. 用药：拍照或手动加药，修改药名、剂量、时间和提醒，更新余量，查看拍照原图、药品详情和服药记录。
3. 问药识药：文字、语音、方言、连续对话、聊天模式、拍照识药、药品百科、中药材、多药对账、页面语音操作和长期记忆。
4. 药品与风险：查用法、副作用、禁忌、相互作用、重复成分以及中西药合用风险。
5. 健康与求助：健康资料、病例拍照识别、复诊摘要、个人急救卡、紧急联系人、紧急求助和拨号。
6. 我的：字号、高对比、点读、朗读音色、吃药提醒、家人共享、家庭连接码和健康资料。
7. 家属端与后台：家属查看用药动态、风险、提醒、回复和授权；后台管理账号、问题反馈、操作审计、安全质量与效果评估。`;
}

function buildNamedPageFeatures(
  normalized: string,
  profileName: string
): string | undefined {
  const name = greeting(profileName);
  if (/(今日页面|今天页面|首页页面|首页功能)/.test(normalized)) {
    return `${name}今日页面用来处理当天的吃药安排：查看下一次该吃什么，点“已经吃啦”“等会儿提醒”或“没有服用”，查看全天时间表、按时比例和漏服原因；还能记录哪里不舒服、查看余药不足提醒和风险、接收家属回复，并听今日用药。`;
  }
  if (
    /(用药页面|用药清单页面|用药清单功能|药品详情页面|用药详情页面|添加用药页面|加药页面)/.test(
      normalized
    )
  ) {
    return `${name}用药页面可以拍照或手动加药，管理正在吃、已停用和待核对的药。进入药品详情后可以修改剂量和时间、开关提醒、更新余量、查看拍照原图与服药记录，并重新做安全核查。`;
  }
  if (
    /(问药识药页面|问药识药功能|问药页面|聊天页面|小智页面|问药识药这页)/.test(
      normalized
    )
  ) {
    return `${name}问药识药页面可以打字、按住说话，切换“转文字/不转文字”和方言；能拍照识药，使用药品百科、中药材、多药对账，问用法、副作用和能否一起用；上方有连续语音对话和聊天模式；左侧能新建、改名、移动、分组和删除对话。还能让我调设置、打开页面、拍照加药、打开求助并使用长期记忆。`;
  }
  if (/(药品百科页面|药品目录页面|查药页面)/.test(normalized)) {
    return `${name}药品百科页面可以按药名或通用名查询药品，了解用法用量、适用情况、副作用、禁忌、注意事项、储存要求以及和食物、酒精、其他药物的相互作用。`;
  }
  if (/(中药材页面|识中药材页面|中药页面)/.test(normalized)) {
    return `${name}中药材页面可以按名称查看中药材的性味、传统功用、用法和安全注意，并提示与当前西药、其他中药或保健品合用的风险。`;
  }
  if (/(多药对账页面|多药对账功能|用药对账页面)/.test(normalized)) {
    return `${name}多药对账页面把处方药、非处方药、中药材和保健品放在一起核对，重点发现相同成分、同类药重复、已知相互作用和需要错开服用的药；可以输入、从清单选择或拍照添加药物。`;
  }
  if (/(复诊摘要页面|复诊摘要功能)/.test(normalized)) {
    return `${name}复诊摘要页面汇总健康资料、当前用药、近七天按时率、漏服原因、近期换药记录和服药后不适，可以打印或保存为 PDF 给医生看。`;
  }
  if (/(急救卡页面|个人用药急救卡|急救卡功能)/.test(normalized)) {
    return `${name}个人用药急救卡汇总正在使用的药物、过敏史、主要慢性病、紧急联系人和需要特别注意的药，可以打印后放进钱包或贴在家里。`;
  }
  if (
    /(我的页面|个人中心页面|设置页面|健康资料页面|健康档案页面)/.test(
      normalized
    )
  ) {
    return `${name}“我的”页面可以调整字号、高对比、点读、自动朗读、音色和吃药提醒；查看或修改健康资料、家庭连接码、共享授权和紧急联系人。健康资料中还支持拍照识别病例并核对保存。`;
  }
  if (/(家属端页面|家属端功能|家属页面)/.test(normalized)) {
    return `${name}家属端可以查看老人今日服药动态、漏服和高风险提醒、身体不适与求助，接收复诊摘要，填写回复和处理结果，并管理用药、共享范围、紧急联系人和家属授权。`;
  }
  if (/(后台页面|管理端页面|后台管理页面)/.test(normalized)) {
    return `${name}后台管理端可以查看网站内容与运行状态、安全提醒、管理员审计和问题反馈，管理后台账号，并进入质量评估与效果评估页面。`;
  }
  return undefined;
}

/**
 * 功能说明和页面操作都采用本地确定回答，避免“这个页面”被当成
 * 普通问药或通用身份介绍，也避免遗漏网页中的真实功能。
 */
export function buildAssistantHelpReply(
  query: string,
  profileName = ""
): string | undefined {
  const normalized = normalize(query);
  if (!normalized || normalized.length > 90) return undefined;
  if (!asksForFeatures(normalized)) return undefined;

  if (
    /(整个网站|整个网页|全站|这个页面|当前页面|本页面|这网页|网站功能|网页功能)/.test(
      normalized
    ) ||
    /(现在)?你.*(能干什么|能做什么|会做什么|能帮我做什么|能帮我干什么|会哪些功能|有什么功能|哪些功能)/.test(
      normalized
    ) ||
    /(所有|全部)功能.*(说|讲|介绍|是哪些)/.test(normalized)
  ) {
    return buildWholeWebsiteFeatures(profileName);
  }

  const namedPage = buildNamedPageFeatures(
    normalized,
    profileName
  );
  if (namedPage) return namedPage;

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
    /(怎么操作页面|能帮我操作什么|可以操作什么|有哪些操作)/.test(
      normalized
    )
  ) {
    return "您可以直接说“把字体调大”“开启高对比”“打开用药清单”“拍照加药”或“打开求助页面”。会改用药记录的操作，我会先再确认一次；没做到的事也不会说已经完成。";
  }

  return undefined;
}
