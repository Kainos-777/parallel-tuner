import { formatCurrentClock, type Locale, type WeatherContext } from "./location-weather";
import type { BroadcastTransmission, TimelineChannel } from "./timelines";

export interface InterceptCardOptions {
  channel: TimelineChannel;
  broadcast: BroadcastTransmission;
  weather: WeatherContext;
  locale: Locale;
  discoveredCount: number;
  totalCount: number;
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const lines: string[] = [];
  let current = "";

  // Character-aware wrapping so Korean & English both wrap cleanly
  const tokens = text.split(/(\s+)/);
  for (const token of tokens) {
    if (!token) continue;
    const test = current + token;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else if (ctx.measureText(token).width > maxWidth) {
      // Break long Korean/unspaced token char-by-char
      for (const ch of token) {
        if (ctx.measureText(current + ch).width <= maxWidth) {
          current += ch;
        } else {
          if (current.trim()) lines.push(current.trim());
          current = ch;
          if (lines.length >= maxLines) break;
        }
      }
    } else {
      if (current.trim()) lines.push(current.trim());
      current = token.trimStart();
    }
    if (lines.length >= maxLines) break;
  }

  if (current.trim() && lines.length < maxLines) {
    lines.push(current.trim());
  }

  if (lines.length === maxLines && text.length > lines.join(" ").length + 6) {
    lines[maxLines - 1] = lines[maxLines - 1].replace(/[.,\s]*$/, "") + "…";
  }

  return lines;
}

/**
 * Generates a high-resolution retro shortwave intercept report PNG card
 * and triggers a 1-click browser download.
 */
export function downloadInterceptCard(opts: InterceptCardOptions): void {
  const { channel, broadcast, weather, locale, discoveredCount, totalCount } = opts;

  const width = 1200;
  const height = 840;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  // 1. Background gunmetal / obsidian card
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, "#0b0d10");
  bg.addColorStop(0.5, "#12161c");
  bg.addColorStop(1, "#090b0e");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle ambient glow from channel accent
  const glow = ctx.createRadialGradient(260, 210, 10, 260, 210, 520);
  glow.addColorStop(0, channel.accentGlow);
  glow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // Subtle CRT scanlines
  ctx.fillStyle = "rgba(255, 255, 255, 0.022)";
  for (let y = 0; y < height; y += 4) {
    ctx.fillRect(0, y, width, 1);
  }

  // Outer technical border
  ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
  ctx.lineWidth = 2;
  ctx.strokeRect(28, 28, width - 56, height - 56);

  // Corner brackets
  ctx.strokeStyle = channel.accentHex;
  ctx.lineWidth = 3;
  const bracket = 22;
  const corners: Array<[number, number, number, number]> = [
    [28, 28, 1, 1],
    [width - 28, 28, -1, 1],
    [28, height - 28, 1, -1],
    [width - 28, height - 28, -1, -1],
  ];
  for (const [cx, cy, dx, dy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx, cy + dy * bracket);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + dx * bracket, cy);
    ctx.stroke();
  }

  // 2. Top classification header
  ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
  ctx.font = '600 18px "JetBrains Mono", "Consolas", monospace';
  ctx.fillText("PARALLEL TUNER // SHORTWAVE INTERCEPT REPORT", 64, 82);

  ctx.fillStyle = channel.accentHex;
  ctx.font = '700 18px "JetBrains Mono", "Consolas", monospace';
  const badgeText = `[ ${channel.codeName} ]`;
  const badgeW = ctx.measureText(badgeText).width;
  ctx.fillText(badgeText, width - 64 - badgeW, 82);

  // Divider line
  ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(64, 104);
  ctx.lineTo(width - 64, 104);
  ctx.stroke();

  // 3. CRT Frequency Box + Metadata
  ctx.fillStyle = "#06080a";
  ctx.fillRect(64, 128, 430, 148);
  ctx.strokeStyle = channel.accentHex;
  ctx.lineWidth = 2;
  ctx.strokeRect(64, 128, 430, 148);

  ctx.fillStyle = "rgba(255,255,255,0.45)";
  ctx.font = '600 14px "JetBrains Mono", "Consolas", monospace';
  ctx.fillText(`LOCKED CARRIER · ${channel.callSign}`, 86, 158);

  ctx.fillStyle = channel.accentHex;
  ctx.font = '700 54px "JetBrains Mono", "Consolas", monospace';
  ctx.fillText(channel.displayFreq, 84, 224);

  ctx.fillStyle = "rgba(255,255,255,0.68)";
  ctx.font = '600 15px "JetBrains Mono", "Consolas", monospace';
  ctx.fillText(
    `DIAL ${channel.dialMhz.toFixed(2)} MHz  ·  YEAR ${channel.yearLabel}`,
    86,
    256
  );

  // Right-side Telemetry Grid
  const place = locale === "ko" ? weather.placeNameKo : weather.placeNameEn;
  const weatherLabel =
    locale === "ko" ? weather.weatherLabelKo : weather.weatherLabelEn;
  const clock = formatCurrentClock(locale);
  const metaX = 528;

  const metaRows: Array<[string, string]> = [
    [locale === "ko" ? "수신 위치 / SECTOR" : "SECTOR", place],
    [
      locale === "ko" ? "실시간 기상 / WEATHER" : "WEATHER",
      `${weatherLabel} · ${weather.temperatureC.toFixed(1)}°C`,
    ],
    [
      locale === "ko" ? "수신 시각 / TIMESTAMP" : "TIMESTAMP",
      `${new Date().toISOString().slice(0, 10)} · ${clock}`,
    ],
    [
      locale === "ko" ? "발굴 기록 / ARCHIVE" : "ARCHIVE",
      `${discoveredCount} / ${totalCount} TIMELINES LOCKED`,
    ],
  ];

  metaRows.forEach(([label, val], idx) => {
    const y = 152 + idx * 35;
    ctx.fillStyle = "rgba(255, 255, 255, 0.45)";
    ctx.font = '600 14px "JetBrains Mono", "Consolas", monospace';
    ctx.fillText(label, metaX, y);

    ctx.fillStyle = "#f3f4f6";
    ctx.font = '600 18px "Pretendard", "Malgun Gothic", sans-serif';
    ctx.fillText(val, metaX + 210, y);
  });

  // 4. Stylized Oscilloscope Strip
  const waveTop = 304;
  const waveH = 74;
  ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
  ctx.fillRect(64, waveTop, width - 128, waveH);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.1)";
  ctx.lineWidth = 1;
  ctx.strokeRect(64, waveTop, width - 128, waveH);

  ctx.strokeStyle = channel.accentHex;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  const midY = waveTop + waveH / 2;
  const waveW = width - 128;
  for (let x = 0; x <= waveW; x += 3) {
    const t = x / waveW;
    const envelope = Math.sin(t * Math.PI);
    const y =
      midY +
      (Math.sin(t * 58) * 14 +
        Math.sin(t * 140) * 8 +
        Math.cos(t * 23) * 6) *
        envelope;
    if (x === 0) ctx.moveTo(64 + x, y);
    else ctx.lineTo(64 + x, y);
  }
  ctx.stroke();

  // 5. Broadcast Transcript Panel
  ctx.fillStyle = "rgba(255, 255, 255, 0.035)";
  ctx.fillRect(64, 404, width - 128, 320);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
  ctx.strokeRect(64, 404, width - 128, 320);

  ctx.fillStyle = channel.accentHex;
  ctx.font = '700 24px "Pretendard", "Malgun Gothic", sans-serif';
  ctx.fillText(broadcast.headline, 92, 452);

  ctx.fillStyle = "rgba(255, 255, 255, 0.52)";
  ctx.font = '600 15px "JetBrains Mono", "Consolas", monospace';
  ctx.fillText(
    `${broadcast.djTag}${broadcast.isAiGenerated ? "  ·  GEMINI LIVE SYNTH" : ""}`,
    92,
    482
  );

  ctx.fillStyle = "#e5e7eb";
  ctx.font = '500 22px "Pretendard", "Malgun Gothic", sans-serif';
  const wrapped = wrapText(ctx, `“${broadcast.transcript}”`, width - 248, 5);
  wrapped.forEach((line, idx) => {
    ctx.fillText(line, 92, 534 + idx * 36);
  });

  // 6. Diagonal Rubber Stamp: SIGNAL LOCKED // PARALLEL TUNER
  ctx.save();
  ctx.translate(width - 220, height - 150);
  ctx.rotate(-0.18);
  ctx.strokeStyle = channel.accentHex;
  ctx.lineWidth = 4;
  ctx.strokeRect(-145, -42, 290, 84);
  ctx.strokeStyle = "rgba(255,255,255,0.22)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(-139, -36, 278, 72);

  ctx.fillStyle = channel.accentHex;
  ctx.font = '800 22px "JetBrains Mono", "Consolas", monospace';
  ctx.textAlign = "center";
  ctx.fillText("SIGNAL LOCKED", 0, -4);
  ctx.font = '700 14px "JetBrains Mono", "Consolas", monospace';
  ctx.fillText("PARALLEL TUNER", 0, 22);
  ctx.restore();

  // Footer
  ctx.fillStyle = "rgba(255, 255, 255, 0.4)";
  ctx.font = '500 14px "JetBrains Mono", "Consolas", monospace';
  ctx.fillText(
    "360° MULTIVERSE SHORTWAVE RECEIVER · PURE WEB AUDIO SYNTHESIS",
    64,
    height - 54
  );

  const link = document.createElement("a");
  link.download = `parallel-tuner-${channel.id}-${Date.now()}.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}
