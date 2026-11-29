import { NextRequest, NextResponse } from "next/server";
import {
  formatCurrentClock,
  type Locale,
  type WeatherContext,
} from "@/lib/location-weather";
import {
  generateLocalBroadcast,
  TIMELINE_CHANNELS,
  type TimelineId,
} from "@/lib/timelines";

interface BroadcastRequestBody {
  channelId?: TimelineId;
  weather?: WeatherContext;
  locale?: Locale;
  apiKey?: string;
  variantSeed?: number;
}

export async function POST(request: NextRequest) {
  let body: BroadcastRequestBody;
  try {
    body = (await request.json()) as BroadcastRequestBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const channelId = body.channelId;
  const weather = body.weather;
  const locale: Locale = body.locale === "en" ? "en" : "ko";
  const variantSeed =
    typeof body.variantSeed === "number"
      ? body.variantSeed
      : Math.floor(Math.random() * 100);

  const channel = TIMELINE_CHANNELS.find((c) => c.id === channelId);
  if (!channel || !weather) {
    return NextResponse.json(
      { error: "Missing valid channelId or weather context" },
      { status: 400 }
    );
  }

  const fallback = generateLocalBroadcast(channel.id, weather, locale, variantSeed);
  const effectiveKey = (body.apiKey || process.env.GEMINI_API_KEY || "").trim();

  if (!effectiveKey) {
    return NextResponse.json({ broadcast: fallback, mode: "local" });
  }

  const place = locale === "ko" ? weather.placeNameKo : weather.placeNameEn;
  const weatherLabel =
    locale === "ko" ? weather.weatherLabelKo : weather.weatherLabelEn;
  const clock = formatCurrentClock(locale);

  const prompt =
    locale === "ko"
      ? `당신은 '패럴렐 튜너(Parallel Tuner)' 평행우주 단파 라디오의 방송 작가입니다.
아래 설정에 맞춰 실감나는 짧은 라디오 무전/방송 대본을 JSON으로만 응답하세요.
- 채널: ${channel.displayFreq} / ${channel.titleKo} (${channel.subtitleKo})
- 수신 위치(실제 동네): ${place}
- 현재 실시간 기상: ${weatherLabel}, 기온 ${weather.temperatureC.toFixed(1)}°C
- 현재 시각: ${clock}

규칙:
1. 반드시 JSON 형식 {"headline": "...", "djTag": "...", "transcript": "..."} 으로만 출력 (마크다운 코드블록 금지).
2. transcript는 한국어 3~4문장(약 150~240자)으로, 실제 동네명(${place}), 날씨(${weatherLabel}), 기온(${weather.temperatureC.toFixed(1)}°C), 시각(${clock})을 자연스럽게 녹여 압도적인 몰입감을 줄 것.
3. 라디오 음성으로 낭독하기 좋게 자연스럽고 감성적/극적인 어조를 사용할 것.`
      : `You are a writer for "Parallel Tuner", a multiverse shortwave radio receiver.
Generate a vivid, atmospheric shortwave broadcast script strictly as JSON.
- Channel: ${channel.displayFreq} / ${channel.titleEn} (${channel.subtitleEn})
- Real Location: ${place}
- Live Weather: ${weatherLabel}, ${weather.temperatureC.toFixed(1)}°C
- Local Time: ${clock}

Rules:
1. Respond ONLY with raw JSON: {"headline": "...", "djTag": "...", "transcript": "..."} (no markdown fences).
2. transcript must be 3-4 punchy spoken sentences (50-85 words) naturally weaving in ${place}, ${weatherLabel}, ${weather.temperatureC.toFixed(1)}°C, and ${clock}.
3. Write for radio voice delivery—tactile, mysterious, and deeply immersive.`;

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(
        effectiveKey
      )}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.95,
            maxOutputTokens: 420,
            responseMimeType: "application/json",
          },
        }),
      }
    );

    if (!res.ok) {
      return NextResponse.json({
        broadcast: fallback,
        mode: "fallback",
        warning: `Gemini HTTP ${res.status}`,
      });
    }

    const data = (await res.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };

    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (!rawText) {
      return NextResponse.json({ broadcast: fallback, mode: "fallback" });
    }

    const cleaned = rawText
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/```$/i, "")
      .trim();

    const parsed = JSON.parse(cleaned) as {
      headline?: string;
      djTag?: string;
      transcript?: string;
    };

    if (!parsed.transcript) {
      return NextResponse.json({ broadcast: fallback, mode: "fallback" });
    }

    return NextResponse.json({
      broadcast: {
        channelId: channel.id,
        headline: parsed.headline || fallback.headline,
        djTag: parsed.djTag || fallback.djTag,
        transcript: parsed.transcript,
        variantIndex: variantSeed,
        isAiGenerated: true,
      },
      mode: "gemini",
    });
  } catch {
    return NextResponse.json({ broadcast: fallback, mode: "fallback" });
  }
}
