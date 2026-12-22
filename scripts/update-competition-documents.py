from pathlib import Path
import sys
import zipfile

from docx import Document
from docx.enum.table import WD_CELL_VERTICAL_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor
from docx.text.paragraph import Paragraph


screenshot_dir = Path(sys.argv[1])
visual_dir = Path(sys.argv[2])
intro_path = Path(
    r"C:\Users\15933\Desktop\传智杯\智药有方-安心药伴项目介绍.docx"
)
tech_path = Path(
    r"C:\Users\15933\Desktop\传智杯\智药有方-安心药伴\docs\智药有方-安心药伴-项目详细说明.docx"
)
intro_copy_path = tech_path.with_name(
    "智药有方-安心药伴-项目介绍.docx"
)


def replace_in_runs(paragraph: Paragraph, old: str, new: str) -> None:
    if old not in paragraph.text:
        return
    if paragraph.runs:
        replaced = False
        for run in paragraph.runs:
            if old in run.text:
                run.text = run.text.replace(old, new)
                replaced = True
        if replaced:
            return
        paragraph.runs[0].text = paragraph.text.replace(old, new)
        for run in paragraph.runs[1:]:
            run.text = ""
    else:
        paragraph.text = paragraph.text.replace(old, new)


def replace_document_text(document: Document, old: str, new: str) -> int:
    count = 0
    for paragraph in document.paragraphs:
        if old in paragraph.text:
            replace_in_runs(paragraph, old, new)
            count += 1
    for table in document.tables:
        for row in table.rows:
            for cell in row.cells:
                for paragraph in cell.paragraphs:
                    if old in paragraph.text:
                        replace_in_runs(paragraph, old, new)
                        count += 1
    return count


def set_paragraph_text(paragraph: Paragraph, text: str) -> None:
    if paragraph.runs:
        paragraph.runs[0].text = text
        for run in paragraph.runs[1:]:
            run.text = ""
    else:
        paragraph.add_run(text)


def insert_paragraph_after(
    anchor: Paragraph,
    text: str = "",
    style: str | None = None,
) -> Paragraph:
    new_element = OxmlElement("w:p")
    anchor._p.addnext(new_element)
    paragraph = Paragraph(new_element, anchor._parent)
    if style:
        paragraph.style = style
    if text:
        paragraph.add_run(text)
    return paragraph


def format_body(paragraph: Paragraph, size: float = 10.5) -> None:
    paragraph.paragraph_format.space_after = Pt(6)
    paragraph.paragraph_format.line_spacing = 1.45
    for run in paragraph.runs:
        run.font.name = "Microsoft YaHei"
        run._element.rPr.rFonts.set(qn("w:eastAsia"), "微软雅黑")
        run.font.size = Pt(size)
        run.font.color.rgb = RGBColor(40, 46, 43)


def insert_body_after(
    anchor: Paragraph,
    text: str,
    size: float = 10.5,
) -> Paragraph:
    paragraph = insert_paragraph_after(anchor, text)
    format_body(paragraph, size)
    return paragraph


def insert_picture_after(
    anchor: Paragraph,
    image_path: Path,
    caption: str,
    width_inches: float = 6.35,
) -> Paragraph:
    picture_paragraph = insert_paragraph_after(anchor)
    picture_paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
    picture_paragraph.paragraph_format.space_before = Pt(6)
    picture_paragraph.paragraph_format.space_after = Pt(3)
    picture_paragraph.add_run().add_picture(
        str(image_path),
        width=Inches(width_inches),
    )
    caption_paragraph = insert_paragraph_after(
        picture_paragraph,
        caption,
    )
    caption_paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
    caption_paragraph.paragraph_format.space_after = Pt(9)
    for run in caption_paragraph.runs:
        run.font.name = "Microsoft YaHei"
        run._element.rPr.rFonts.set(qn("w:eastAsia"), "微软雅黑")
        run.font.size = Pt(8.5)
        run.font.color.rgb = RGBColor(92, 98, 95)
    return caption_paragraph


def find_paragraph(
    document: Document,
    exact: str,
) -> Paragraph:
    for paragraph in document.paragraphs:
        if paragraph.text.strip() == exact:
            return paragraph
    raise ValueError(f"未找到段落：{exact}")


def find_paragraph_starting(
    document: Document,
    prefix: str,
) -> Paragraph:
    for paragraph in document.paragraphs:
        if paragraph.text.strip().startswith(prefix):
            return paragraph
    raise ValueError(f"未找到段落前缀：{prefix}")


def shade_cell(cell, fill: str) -> None:
    tc_pr = cell._tc.get_or_add_tcPr()
    shading = tc_pr.find(qn("w:shd"))
    if shading is None:
        shading = OxmlElement("w:shd")
        tc_pr.append(shading)
    shading.set(qn("w:fill"), fill)


def style_table(table, header_fill: str = "0F5B43") -> None:
    table.style = "Table Grid"
    table.autofit = False
    widths = [Inches(1.0), Inches(1.65), Inches(2.05), Inches(1.65)]
    for row_index, row in enumerate(table.rows):
        for column_index, cell in enumerate(row.cells):
            cell.width = widths[column_index]
            cell.vertical_alignment = (
                WD_CELL_VERTICAL_ALIGNMENT.CENTER
            )
            if row_index == 0:
                shade_cell(cell, header_fill)
            elif row_index % 2 == 0:
                shade_cell(cell, "F1F6F3")
            for paragraph in cell.paragraphs:
                paragraph.alignment = WD_ALIGN_PARAGRAPH.LEFT
                for run in paragraph.runs:
                    run.font.name = "Microsoft YaHei"
                    run._element.rPr.rFonts.set(
                        qn("w:eastAsia"), "微软雅黑"
                    )
                    run.font.size = Pt(9)
                    if row_index == 0:
                        run.font.bold = True
                        run.font.color.rgb = RGBColor(255, 255, 255)


def replace_zip_media(
    docx_path: Path,
    replacements: dict[str, Path],
) -> None:
    temp_path = docx_path.with_suffix(".visual-tmp.docx")
    with zipfile.ZipFile(docx_path, "r") as source:
        with zipfile.ZipFile(
            temp_path,
            "w",
            compression=zipfile.ZIP_DEFLATED,
        ) as target:
            for info in source.infolist():
                data = source.read(info.filename)
                replacement = replacements.get(info.filename)
                if replacement:
                    data = replacement.read_bytes()
                target.writestr(info, data)
    temp_path.replace(docx_path)


def update_project_intro() -> None:
    document = Document(intro_path)
    replace_document_text(
        document,
        "2026 年 12 月 21 日",
        "2026 年 12 月 22 日",
    )
    replace_document_text(document, "610", "673")
    replace_document_text(document, "99 个测试文件", "112 个测试文件")
    for paragraph in document.paragraphs:
        if paragraph.text.strip() == "图 5-2　后台管理端概览与账号状态（演示数据）":
            set_paragraph_text(
                paragraph,
                "图 5-2　后台管理端概览与账号状态（真实运行数据）",
            )
        elif paragraph.text.strip() == "图 1-1　老人端桌面与移动端界面":
            set_paragraph_text(
                paragraph,
                "图 1-1　老人端今日用药：桌面端与移动端真实界面",
            )
        elif paragraph.text.strip() == "图 3-1　质量评估与安全场景回归":
            set_paragraph_text(
                paragraph,
                "图 3-1　质量评估与安全场景回归真实界面",
            )
        elif paragraph.text.strip() == "图 5-1　今日用药与下一次服药提醒":
            set_paragraph_text(
                paragraph,
                "图 5-1　今日用药与下一次服药提醒真实界面",
            )
        elif paragraph.text.strip() == "图 A-1　典型安全用药任务链":
            set_paragraph_text(
                paragraph,
                "图 A-1　当前版本安全用药任务链",
            )
    document.core_properties.title = "智药有方 安心药伴作品介绍"
    document.core_properties.subject = (
        "第九届传智杯 AIWEB 端网页开发挑战赛国赛作品介绍"
    )
    document.core_properties.comments = (
        "面向老人安全用药与家庭协同的 AI Web 参赛作品介绍"
    )
    document.save(intro_path)

    replace_zip_media(
        intro_path,
        {
            "word/media/image1.png": visual_dir / "project-intro-hero.png",
            "word/media/image2.png": visual_dir / "word-evaluation.png",
            "word/media/image3.png": visual_dir / "word-today.png",
            "word/media/image4.png": visual_dir / "word-admin.png",
            "word/media/image5.png": visual_dir / "project-task-chain.png",
        },
    )
    intro_copy_path.write_bytes(intro_path.read_bytes())


def update_technical_document() -> None:
    document = Document(tech_path)
    replace_document_text(
        document,
        "2026年12月21日",
        "2026年12月22日",
    )
    replace_document_text(document, "610", "673")
    replace_document_text(document, "99 个测试文件", "112 个测试文件")

    # 更新 AI 能力表中的主链路描述。
    for table in document.tables:
        for row in table.rows:
            cells = row.cells
            if (
                len(cells) >= 3
                and cells[0].text.strip() == "AI 技术深度"
            ):
                set_paragraph_text(
                    cells[2].paragraphs[0],
                    "已实现流式回答、安全回退、MCP 只读工具和同一本地或局域网服务下的真实三端同步；主问答支持模型从 4 个只读工具中自主规划，最多 2 轮、单轮超时 4 至 6 秒，未知工具或异常自动回退确定性规划",
                )

    # 重写 5.1 工作流，准确说明模型自主规划与确定性安全兜底。
    step_texts = [
        "1. 老人提出问题后，前端先识别语言、人物主体和安全意图，并准备个人档案、当前药物、风险和日程上下文。",
        "2. 对需要用药数据的问答，服务端允许模型从 4 个只读工具中自主规划所需数据；最多 2 轮、单轮超时 4 至 6 秒，未知工具或规划失败时自动回退。",
        "3. 只读工具返回当前药物、个人档案、本地安全证据和服药日程，不执行加药、改剂量、停药或家庭写操作。",
        "4. 模型只能在安全证据范围内组织表达，风险等级、剂量边界、禁忌和下一步动作由本地规则锁定。",
        "5. 输出经过相关性、安全边界与格式校验，通过 SSE 分块返回；不合规或服务不可用时回退本地规则。",
    ]
    existing_steps = [
        "1. 老人提出问题后，前端规划器根据问题、药品上下文和会话状态选择只读工具。",
        "2. 工具读取个人档案、当前药物、安全规则和服药日程，生成结构化安全证据。",
        "3. 服务端发送“读取个人风险档案、读取当前用药、读取本地安全证据”等阶段事件。",
        "4. 大模型只根据安全证据组织表达，风险等级、剂量边界、禁忌和下一步不得被改写。",
        "5. 结果通过 SSE 分块返回，前端保留风险卡、来源和朗读入口。",
    ]
    for old, new in zip(existing_steps, step_texts):
        set_paragraph_text(find_paragraph(document, old), new)

    architecture_anchor = find_paragraph_starting(
        document,
        "系统采用“本地确定性安全规则 + 千问生成式表达",
    )
    architecture_caption = insert_picture_after(
        architecture_anchor,
        visual_dir / "technical-architecture.png",
        "图 5-1　系统总体架构与安全边界",
        width_inches=6.25,
    )
    # 图为 5:3 左右，宽度 6.25 英寸后保持清晰；在进入 5.1 前插入。
    _ = architecture_caption

    agent_anchor = find_paragraph(
        document,
        step_texts[-1],
    )
    workflow_caption = insert_picture_after(
        agent_anchor,
        visual_dir / "technical-agent-workflow.png",
        "图 5-2　AI 问答、模型自主工具规划与安全回退",
        width_inches=6.25,
    )
    chat_caption = insert_picture_after(
        workflow_caption,
        screenshot_dir / "elder-chat-answer.png",
        "图 5-3　老人端真实问答、追问提示与本地/模型协同结果",
        width_inches=6.25,
    )

    quality_anchor = find_paragraph_starting(
        document,
        "项目建立 130 个可重复安全场景",
    )
    insert_picture_after(
        quality_anchor,
        screenshot_dir / "evaluation-center.png",
        "图 8-1　质量评估与 130 个安全场景真实回归界面",
        width_inches=6.35,
    )

    privacy_anchor = find_paragraph_starting(
        document,
        "账号、密码摘要、会话和家庭关联存储在服务端",
    )
    insert_picture_after(
        privacy_anchor,
        screenshot_dir / "family-overview.png",
        "图 10-1　家属端真实同步摘要与健康资料界面",
        width_inches=6.35,
    )

    # 在第十五章结束处加入创新对比表。
    appendix_heading = find_paragraph_starting(
        document,
        "附录 核心目录与资料",
    )
    comparison_table = document.add_table(rows=1, cols=4)
    comparison_table.rows[0].cells[0].text = "对比维度"
    comparison_table.rows[0].cells[1].text = "传统方式"
    comparison_table.rows[0].cells[2].text = "本作品"
    comparison_table.rows[0].cells[3].text = "可验证实现"
    comparison_rows = [
        (
            "用药入口",
            "纸质说明书、普通闹钟提醒",
            "拍照核对、语音唤醒、方言自动学习、今日唯一任务",
            "OCR、ASR、TTS、今日页、673 项测试",
        ),
        (
            "决策可控性",
            "固定模板或纯大模型自由回答",
            "确定性规则先行，模型自主规划只读工具，危险动作由规则锁定",
            "4 个只读工具、安全回退、130/130 场景",
        ),
        (
            "家庭协同",
            "电话询问，异常事后才发现",
            "授权摘要、真实药盒原图、消息、求助和回电跨端同步",
            "SSE、轮询、Web Push、三端浏览器验收",
        ),
        (
            "适老与包容",
            "标准普通话小字界面",
            "大字高对比、连续语音、方言、专属音色和移动端适配",
            "标准/大字/特大、语音与移动端测试",
        ),
    ]
    for row_values in comparison_rows:
        cells = comparison_table.add_row().cells
        for index, value in enumerate(row_values):
            cells[index].text = value
    style_table(comparison_table)
    appendix_heading._p.addprevious(comparison_table._tbl)
    comparison_caption = OxmlElement("w:p")
    comparison_table._tbl.addprevious(comparison_caption)
    caption_paragraph = Paragraph(
        comparison_caption,
        appendix_heading._parent,
    )
    caption_paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = caption_paragraph.add_run("表 15-1　创新点与传统方式对比")
    run.font.name = "Microsoft YaHei"
    run._element.rPr.rFonts.set(qn("w:eastAsia"), "微软雅黑")
    run.font.size = Pt(8.5)
    run.font.color.rgb = RGBColor(92, 98, 95)

    # 在附录之前新增量化验证与可持续性章节。
    section_heading_element = OxmlElement("w:p")
    appendix_heading._p.addprevious(section_heading_element)
    section_heading = Paragraph(
        section_heading_element,
        appendix_heading._parent,
    )
    section_heading.style = "Heading 1"
    section_heading.add_run(
        "十六、量化验证、工程保障与可持续性"
    )

    current = section_heading
    current = insert_paragraph_after(current, "16.1 量化验证结果")
    current.style = "Heading 2"
    quantitative_lines = [
        "自动化测试：112 个测试文件、673 项测试全部通过。",
        "代码覆盖率：语句 65.49%、分支 59.23%、函数 68.63%、行 66.98%。",
        "结构化药品检索：30 个通用名、商品名、别名与剂型案例中，Top-1 30/30、Top-3 30/30。",
        "安全场景回归：130 个固定场景全部通过，风险等级与安全关键词同时比对。",
        "浏览器验收：老人端、家属端和后台管理端执行 110 条流程记录，覆盖权限、同步、语音、图片、提醒和失败回退。",
        "工程质量：TypeScript 类型检查、Vite 生产构建和 Biome 代码检查均通过，当前 lint 0 条问题。",
    ]
    for line in quantitative_lines:
        current = insert_body_after(current, f"• {line}")

    current = insert_paragraph_after(
        current,
        "16.2 三端角色任务验证",
    )
    current.style = "Heading 2"
    for text in [
        "测试使用真实 Node.js 服务、独立浏览器账号和真实持久化同步，分别以老人、家属和后台管理员视角执行核心任务。",
        "老人任务覆盖注册、健康资料、加药、拍照原图、服药确认与撤销、漏服、问药、语音、方言、提醒和 SOS；家属任务覆盖授权摘要、风险处理、真实药盒原图、消息回复与提醒；管理任务覆盖聚合统计、账号治理、质量评估、模型对照和知识复核。",
        "上述结果属于工程任务测试，不替代真实老人临床有效性验证。正式推广前仍需补充小样本老人、家属与药师可用性测试和专业资料审核。",
    ]:
        current = insert_body_after(current, text)

    current = insert_paragraph_after(
        current,
        "16.3 社会价值与商业潜力",
    )
    current.style = "Heading 2"
    for text in [
        "社会价值：通过大字、高对比、语音唤醒、方言识别和家庭协同降低数字使用门槛，让不识专业术语、打字困难或使用方言的老人也能完成用药核对与求助。",
        "家庭订阅模式：基础用药记录、提醒和安全规则可免费提供，专业语音、多位家属协同、长期档案导出与高级报告采用家庭订阅。",
        "社区与养老机构模式：为社区养老站、护理机构提供多老人管理、风险汇总、质量评估和账号治理能力，按服务家庭数或机构席位收费。",
        "药房与基层医疗协同模式：在合规前提下由药师审核知识库和复核队列，提供用药清单打印、复诊摘要和面对面核对入口，不向老人推送商业药品广告。",
        "成本控制：本地确定性规则先于模型执行，模型只负责受控表达和只读工具规划；TTS 缓存、接口限流、PWA 缓存和按需知识分包降低持续运行成本。",
        "当前项目尚未开展公网运营和收费试点，以上收入模式属于后续验证假设，不代表已经取得市场规模、收入或商业合作。",
    ]:
        current = insert_body_after(current, text)

    document.core_properties.title = "智药有方 安心药伴 技术文档"
    document.core_properties.subject = (
        "AI Web 老人用药安全与家庭协同平台技术方案"
    )
    document.core_properties.comments = (
        "面向比赛评审、项目验收与开发交接的技术文档"
    )
    document.save(tech_path)


def main() -> None:
    update_project_intro()
    update_technical_document()
    print("文档与图片已更新")


if __name__ == "__main__":
    main()
