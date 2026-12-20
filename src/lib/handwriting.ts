import { recognizeMedicineImage } from "./ocr";
import { tr } from "./i18n";
import { sessionAuthHeaders } from "./apiSession";

export function normalizeHandwritingText(text: string): string {
  const lines = text
    .split(/\r?\n/)
    .map((line) => {
      const trimmed = line
        .trim()
        .replace(
          /^[“”"'‘’「」『』《》]+|[“”"'‘’「」『』《》]+$/g,
          ""
        )
        .trim();
      if (!trimmed) return "";
      return /[\uac00-\ud7afA-Za-z]/u.test(trimmed)
        ? trimmed.replace(/[ \t]+/g, " ")
        : trimmed.replace(/\s+/g, "");
    })
    .filter((line) =>
      /[\u3400-\u9fff\uac00-\ud7afA-Za-z0-9]/u.test(line)
    );
  return Array.from(new Set(lines))
    .sort((left, right) => right.length - left.length)[0]
    ?.slice(0, 200) || "";
}

export function prepareHandwritingCanvas(
  canvas: HTMLCanvasElement
): string | null {
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  const { width, height } = canvas;
  const pixels = context.getImageData(0, 0, width, height).data;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const offset = (y * width + x) * 4;
      const alpha = pixels[offset + 3];
      const red = pixels[offset];
      const green = pixels[offset + 1];
      const blue = pixels[offset + 2];
      if (alpha > 0 && red < 205 && green < 205 && blue < 205) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) return null;

  const padding = Math.round(Math.min(width, height) * 0.08);
  const cropX = Math.max(0, minX - padding);
  const cropY = Math.max(0, minY - padding);
  const cropRight = Math.min(width, maxX + padding + 1);
  const cropBottom = Math.min(height, maxY + padding + 1);
  const cropWidth = Math.max(1, cropRight - cropX);
  const cropHeight = Math.max(1, cropBottom - cropY);
  const scale = Math.min(
    4,
    Math.max(1, 768 / Math.max(cropWidth, cropHeight))
  );
  const output = document.createElement("canvas");
  output.width = Math.max(1, Math.round(cropWidth * scale));
  output.height = Math.max(1, Math.round(cropHeight * scale));
  const outputContext = output.getContext("2d");
  if (!outputContext) return null;
  outputContext.fillStyle = "#ffffff";
  outputContext.fillRect(0, 0, output.width, output.height);
  outputContext.imageSmoothingEnabled = true;
  outputContext.imageSmoothingQuality = "high";
  outputContext.drawImage(
    canvas,
    cropX,
    cropY,
    cropWidth,
    cropHeight,
    0,
    0,
    output.width,
    output.height
  );
  return output.toDataURL("image/png");
}

export async function recognizeHandwritingImage(
  imageDataUrl: string,
  onProgress?: (label: string) => void
): Promise<string> {
  onProgress?.(tr("正在识别手写内容…"));
  try {
    const response = await fetch("/api/handwriting-identify", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...sessionAuthHeaders()
      },
      body: JSON.stringify({ imageDataUrl })
    });
    const payload = (await response.json()) as {
      text?: string;
      error?: string;
    };
    if (response.ok && payload.text?.trim()) {
      return normalizeHandwritingText(payload.text);
    }
  } catch {
    // Local OCR remains available when the model endpoint is offline.
  }

  onProgress?.(tr("智能识别暂不可用，正在使用本地文字识别…"));
  const draft = await recognizeMedicineImage(imageDataUrl);
  return normalizeHandwritingText(draft.rawText);
}
