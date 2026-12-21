from pathlib import Path
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont


source_dir = Path(sys.argv[1])
output_dir = Path(sys.argv[2])
output_dir.mkdir(parents=True, exist_ok=True)

FONT_REGULAR = r"C:\Windows\Fonts\msyh.ttc"
FONT_BOLD = r"C:\Windows\Fonts\msyhbd.ttc"

GREEN = "#0f5b43"
GREEN_SOFT = "#e6f2ec"
INK = "#17362b"
MUTED = "#536b61"
LINE = "#bfd6cc"
BACKGROUND = "#f5f8f5"
WHITE = "#ffffff"
AMBER = "#f2c36b"
RED = "#b14b3b"


def font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(
        FONT_BOLD if bold else FONT_REGULAR,
        size,
    )


def rounded_paste(
    canvas: Image.Image,
    image: Image.Image,
    position: tuple[int, int],
    radius: int = 24,
    shadow: bool = True,
) -> None:
    if shadow:
        shadow_layer = Image.new("RGBA", image.size, (0, 0, 0, 0))
        shadow_draw = ImageDraw.Draw(shadow_layer)
        shadow_draw.rounded_rectangle(
            (0, 0, image.width - 1, image.height - 1),
            radius=radius,
            fill=(15, 50, 38, 55),
        )
        shadow_layer = shadow_layer.filter(
            ImageFilter.GaussianBlur(18)
        )
        canvas.paste(
            shadow_layer,
            (position[0] + 10, position[1] + 18),
            shadow_layer,
        )
    mask = Image.new("L", image.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle(
        (0, 0, image.width - 1, image.height - 1),
        radius=radius,
        fill=255,
    )
    canvas.paste(image, position, mask)


def fit_inside(
    image: Image.Image,
    size: tuple[int, int],
) -> Image.Image:
    copy = image.copy()
    copy.thumbnail(size, Image.Resampling.LANCZOS)
    return copy


def resize_exact(path: Path, size: tuple[int, int], target: Path) -> None:
    image = Image.open(path).convert("RGB")
    image.resize(size, Image.Resampling.LANCZOS).save(target)


def draw_centered_text(
    draw: ImageDraw.ImageDraw,
    box: tuple[int, int, int, int],
    text: str,
    text_font: ImageFont.FreeTypeFont,
    fill: str = INK,
) -> None:
    left, top, right, bottom = box
    bounds = draw.multiline_textbbox(
        (0, 0), text, font=text_font, spacing=8, align="center"
    )
    width = bounds[2] - bounds[0]
    height = bounds[3] - bounds[1]
    draw.multiline_text(
        (
            left + (right - left - width) / 2,
            top + (bottom - top - height) / 2 - bounds[1],
        ),
        text,
        font=text_font,
        fill=fill,
        spacing=8,
        align="center",
    )


def arrow(
    draw: ImageDraw.ImageDraw,
    start: tuple[int, int],
    end: tuple[int, int],
    color: str = GREEN,
    width: int = 8,
) -> None:
    draw.line((start, end), fill=color, width=width)
    x1, y1 = start
    x2, y2 = end
    if abs(x2 - x1) >= abs(y2 - y1):
        direction = 1 if x2 >= x1 else -1
        points = [
            (x2, y2),
            (x2 - direction * 24, y2 - 15),
            (x2 - direction * 24, y2 + 15),
        ]
    else:
        direction = 1 if y2 >= y1 else -1
        points = [
            (x2, y2),
            (x2 - 15, y2 - direction * 24),
            (x2 + 15, y2 - direction * 24),
        ]
    draw.polygon(points, fill=color)


def build_project_hero() -> None:
    desktop = Image.open(
        source_dir / "elder-today.png"
    ).convert("RGB")
    mobile = Image.open(
        source_dir / "elder-today-mobile.png"
    ).convert("RGB")
    canvas = Image.new("RGB", (2200, 1120), BACKGROUND)
    draw = ImageDraw.Draw(canvas)

    draw.text(
        (72, 48),
        "桌面端 · 今日用药",
        font=font(34, True),
        fill=GREEN,
    )
    draw.text(
        (1750, 48),
        "移动端 · 今日用药",
        font=font(34, True),
        fill=GREEN,
    )

    desktop_fit = fit_inside(desktop, (1600, 900))
    mobile_fit = fit_inside(mobile, (370, 900))
    rounded_paste(canvas, desktop_fit, (60, 120), radius=26)
    rounded_paste(canvas, mobile_fit, (1755, 120), radius=32)
    canvas.save(output_dir / "project-intro-hero.png")


def build_task_chain() -> None:
    canvas = Image.new("RGB", (2200, 720), BACKGROUND)
    draw = ImageDraw.Draw(canvas)
    draw.text(
        (60, 34),
        "典型安全用药任务链",
        font=font(42, True),
        fill=GREEN,
    )
    draw.text(
        (60, 96),
        "拍照、语音或文字输入 → 字段核对 → 确定性核查 → 风险边界 → 任务输出",
        font=font(25),
        fill=MUTED,
    )

    boxes = [
        (
            "多模态录入",
            "拍照 / 语音 / 文字\n药盒 / 说明书 / 处方",
        ),
        (
            "字段核对",
            "药名 / 成分 / 剂型\n剂量 / 频次 / 时间",
        ),
        (
            "确定性核查",
            "相互作用 / 重复成分\n过敏 / 剂型 / 漏服",
        ),
        (
            "风险分级",
            "低 / 中 / 高 / 紧急\n资料不足单独处理",
        ),
        (
            "任务输出",
            "今日服药 / 分级解释\n家庭协同 / SOS",
        ),
    ]
    box_width = 370
    gap = 62
    top = 190
    height = 270
    positions = []
    for index, (title, detail) in enumerate(boxes):
        left = 60 + index * (box_width + gap)
        right = left + box_width
        bottom = top + height
        positions.append((left, top, right, bottom))
        draw.rounded_rectangle(
            (left, top, right, bottom),
            radius=28,
            fill=WHITE,
            outline=LINE,
            width=4,
        )
        draw.rounded_rectangle(
            (left + 22, top + 22, right - 22, top + 92),
            radius=18,
            fill=GREEN_SOFT,
        )
        draw_centered_text(
            draw,
            (left + 22, top + 22, right - 22, top + 92),
            title,
            font(28, True),
            GREEN,
        )
        draw_centered_text(
            draw,
            (left + 20, top + 104, right - 20, bottom - 18),
            detail,
            font(24),
            INK,
        )

    for index in range(len(positions) - 1):
        arrow(
            draw,
            (positions[index][2] + 10, top + 135),
            (positions[index + 1][0] - 10, top + 135),
        )

    draw.rounded_rectangle(
        (530, 540, 1040, 650),
        radius=24,
        fill="#fff9e9",
        outline="#e8c97d",
        width=4,
    )
    draw_centered_text(
        draw,
        (530, 540, 1040, 650),
        "资料不足：停止确定结论\n明确缺少字段并补充材料",
        font(25, True),
        "#7b5b16",
    )
    draw.rounded_rectangle(
        (1270, 540, 2040, 650),
        radius=24,
        fill="#fff0ec",
        outline="#dba093",
        width=4,
    )
    draw_centered_text(
        draw,
        (1270, 540, 2040, 650),
        "高风险 / 紧急：不生成危险用药动作\n保留安全边界、医生药师与急救路径",
        font(25, True),
        RED,
    )
    arrow(draw, (1110, 460), (790, 540), "#d0a03d", 6)
    arrow(draw, (1510, 460), (1655, 540), "#c26a57", 6)
    canvas.save(output_dir / "project-task-chain.png")


def build_architecture() -> None:
    canvas = Image.new("RGB", (2200, 1380), BACKGROUND)
    draw = ImageDraw.Draw(canvas)
    draw.text(
        (70, 42),
        "系统总体架构",
        font=font(46, True),
        fill=GREEN,
    )
    draw.text(
        (70, 106),
        "React 前端、结构化检索、模型服务与家庭同步共用同一套安全边界",
        font=font(26),
        fill=MUTED,
    )

    layers = [
        (
            "交互层",
            160,
            [
                "老人端\n今日 / 用药 / 问药识药 / 我的",
                "家属端\n概览 / 风险 / 用药 / 授权",
                "后台管理端\n概览 / 质量 / 效果",
            ],
        ),
        (
            "前端能力层",
            470,
            [
                "适老化与 PWA\n大字体 / 高对比 / 离线外壳",
                "语音交互\n唤醒 / 方言 / 专属音色",
                "多模态输入\nOCR / 视觉 / 手写",
            ],
        ),
        (
            "Agent 与 AI 层",
            780,
            [
                "确定性规划\n只读工具注册表",
                "模型工具选择\n白名单 + 超时回退",
                "受控生成\nRAG / SSE / 输出校验",
            ],
        ),
        (
            "服务与数据层",
            1090,
            [
                "Node.js API\n账号 / 同步 / SSE / 限流",
                "安全知识库\n150 药品 / 28 规则 / 130 场景",
                "持久化与家庭协作\n原子备份 / Web Push",
            ],
        ),
    ]

    for label, top, cards in layers:
        draw.rounded_rectangle(
            (70, top, 2130, top + 250),
            radius=30,
            fill=WHITE,
            outline=LINE,
            width=4,
        )
        draw.rounded_rectangle(
            (70, top, 320, top + 250),
            radius=30,
            fill=GREEN,
        )
        draw_centered_text(
            draw,
            (70, top, 320, top + 250),
            label,
            font(31, True),
            WHITE,
        )
        inner_gap = 32
        inner_left = 360
        inner_width = (
            2130 - inner_left - 38 - inner_gap * 2
        ) // 3
        for index, text in enumerate(cards):
            left = inner_left + index * (
                inner_width + inner_gap
            )
            draw.rounded_rectangle(
                (
                    left,
                    top + 38,
                    left + inner_width,
                    top + 212,
                ),
                radius=22,
                fill=GREEN_SOFT,
                outline="#c7ddd3",
                width=3,
            )
            draw_centered_text(
                draw,
                (
                    left + 16,
                    top + 38,
                    left + inner_width - 16,
                    top + 212,
                ),
                text,
                font(25),
                INK,
            )
    for start_y in (410, 720, 1030):
        for x in (610, 1100, 1590):
            arrow(draw, (x, start_y), (x, start_y + 58), "#78a894", 7)
    canvas.save(output_dir / "technical-architecture.png")


def build_agent_workflow() -> None:
    canvas = Image.new("RGB", (2200, 1080), BACKGROUND)
    draw = ImageDraw.Draw(canvas)
    draw.text(
        (70, 42),
        "AI 问答与 Agent 工具工作流",
        font=font(46, True),
        fill=GREEN,
    )
    draw.text(
        (70, 106),
        "模型可自主规划只读工具，但风险等级与用药边界始终由确定性规则控制",
        font=font(26),
        fill=MUTED,
    )

    nodes = [
        ("用户问题", "文字 / 语音 / 拍照\n语言与方言识别"),
        ("本地安全规划", "档案 / 当前用药\n确定性工具计划"),
        ("模型工具选择", "允许 4 个只读工具\n最多 2 轮，4 至 6 秒超时"),
        ("只读工具执行", "当前药物 / 风险证据\n日程 / 个人档案"),
        ("受控流式生成", "证据范围表达\n快速 / 安全 / 详细"),
        ("输出校验", "相关性 / 安全边界\n失败回退本地规则"),
    ]

    width = 310
    height = 220
    gap = 62
    top = 235
    positions = []
    for index, (title, detail) in enumerate(nodes):
        left = 60 + index * (width + gap)
        right = left + width
        bottom = top + height
        positions.append((left, right))
        draw.rounded_rectangle(
            (left, top, right, bottom),
            radius=26,
            fill=WHITE,
            outline=LINE,
            width=4,
        )
        draw.rounded_rectangle(
            (left + 18, top + 18, right - 18, top + 82),
            radius=16,
            fill=GREEN_SOFT,
        )
        draw_centered_text(
            draw,
            (left + 18, top + 18, right - 18, top + 82),
            title,
            font(26, True),
            GREEN,
        )
        draw_centered_text(
            draw,
            (left + 16, top + 92, right - 16, bottom - 12),
            detail,
            font(22),
            INK,
        )
    for index in range(len(positions) - 1):
        arrow(
            draw,
            (positions[index][1] + 8, top + 110),
            (positions[index + 1][0] - 8, top + 110),
        )

    draw.rounded_rectangle(
        (420, 620, 1780, 790),
        radius=28,
        fill="#fff9e9",
        outline="#e5c06a",
        width=4,
    )
    draw_centered_text(
        draw,
        (420, 620, 1780, 790),
        "安全回退：规划超时、未知工具、模型不合规或服务不可用时\n"
        "立即回到本地确定性规则，保留风险等级、来源与求助路径",
        font(28, True),
        "#715617",
    )
    arrow(draw, (860, 460), (860, 612), "#caa341", 7)
    arrow(draw, (1350, 460), (1350, 612), "#caa341", 7)

    draw.rounded_rectangle(
        (420, 860, 1780, 980),
        radius=24,
        fill=GREEN,
    )
    draw_centered_text(
        draw,
        (420, 860, 1780, 980),
        "审计与可解释：展示工具阶段、检索证据、风险等级、来源编号和回退原因",
        font(27, True),
        WHITE,
    )
    canvas.save(output_dir / "technical-agent-workflow.png")


def main() -> None:
    resize_exact(
        source_dir / "elder-today.png",
        (2160, 1080),
        output_dir / "word-today.png",
    )
    resize_exact(
        source_dir / "evaluation-center.png",
        (2160, 1050),
        output_dir / "word-evaluation.png",
    )
    resize_exact(
        source_dir / "admin-overview.png",
        (1440, 925),
        output_dir / "word-admin.png",
    )
    build_project_hero()
    build_task_chain()
    build_architecture()
    build_agent_workflow()
    print(output_dir)


if __name__ == "__main__":
    main()
