import { formatCurrentClock, type Locale, type WeatherContext } from "./location-weather";

export type TimelineId =
  | "retro-1988"
  | "flood-2089"
  | "outbreak-day3"
  | "empire-2026"
  | "future-self-2036";

export interface TimelineChannel {
  id: TimelineId;
  /** Displayed call frequency string (e.g., 1988.09 FM / 107.77 FM) */
  displayFreq: string;
  /** Physical FM dial frequency on 87.50 ~ 108.00 MHz */
  dialMhz: number;
  /** 360-degree azimuth angle matching dialMhz */
  azimuthDeg: number;
  /** Lock bandwidth in MHz (smaller = harder precision hidden channel) */
  lockBandwidthMhz: number;
  /** Proximity detection radius in MHz for heterodyne carrier whistle */
  carrierRadiusMhz: number;
  yearLabel: string;
  codeName: string;
  accentHex: string;
  accentGlow: string;
  titleKo: string;
  titleEn: string;
  subtitleKo: string;
  subtitleEn: string;
  callSign: string;
  signalHintKo: string;
  signalHintEn: string;
  voiceProfile: {
    koPitch: number;
    koRate: number;
    enPitch: number;
    enRate: number;
  };
  isHidden?: boolean;
}

export const DIAL_MIN_MHZ = 87.5;
export const DIAL_MAX_MHZ = 108.0;
export const DIAL_SPAN_MHZ = DIAL_MAX_MHZ - DIAL_MIN_MHZ; // 20.5 MHz

export function angleToMhz(angleDeg: number): number {
  const norm = ((angleDeg % 360) + 360) % 360;
  return Number((DIAL_MIN_MHZ + (norm / 360) * DIAL_SPAN_MHZ).toFixed(2));
}

export function mhzToAngle(mhz: number): number {
  const clamped = Math.max(DIAL_MIN_MHZ, Math.min(DIAL_MAX_MHZ, mhz));
  return ((clamped - DIAL_MIN_MHZ) / DIAL_SPAN_MHZ) * 360;
}

/** Shortest circular distance on the 360° dial in MHz */
export function circularMhzDistance(a: number, b: number): number {
  const diff = Math.abs(a - b);
  return Math.min(diff, DIAL_SPAN_MHZ - diff);
}

export const TIMELINE_CHANNELS: TimelineChannel[] = [
  {
    id: "retro-1988",
    displayFreq: "1988.09 FM",
    dialMhz: 88.9,
    azimuthDeg: mhzToAngle(88.9),
    lockBandwidthMhz: 0.42,
    carrierRadiusMhz: 2.3,
    yearLabel: "1988",
    codeName: "CH-01 // MIDNIGHT CAFE",
    accentHex: "#f59e0b",
    accentGlow: "rgba(245, 158, 11, 0.35)",
    titleKo: "1988년 심야 음악다방",
    titleEn: "1988 Midnight Vinyl Cafe",
    subtitleKo: "진공관 앰프 너머로 흐르는 88년 그날의 엽서 신청곡",
    subtitleEn: "Warm tube-amp confessions from a late-night 1988 DJ booth",
    callSign: "HL-88-SEOUL",
    signalHintKo: "88~90 MHz 대역 · 북동쪽 따뜻한 LP 잡음",
    signalHintEn: "88–90 MHz band · Warm vinyl crackle in the NE arc",
    voiceProfile: { koPitch: 0.94, koRate: 0.92, enPitch: 0.92, enRate: 0.9 },
  },
  {
    id: "outbreak-day3",
    displayFreq: "91.70 FM",
    dialMhz: 91.7,
    azimuthDeg: mhzToAngle(91.7),
    lockBandwidthMhz: 0.4,
    carrierRadiusMhz: 2.2,
    yearLabel: "DAY 03",
    codeName: "CH-02 // EMERGENCY SW",
    accentHex: "#ef4444",
    accentGlow: "rgba(239, 68, 68, 0.35)",
    titleKo: "감염 사태 3일 차 비상 단파",
    titleEn: "Outbreak Day 3 Emergency Band",
    subtitleKo: "임시 대피소 옥상 중계기에서 반복 송출되는 생존자 무전",
    subtitleEn: "Automated rooftop repeater broadcasting from a quarantined sector",
    callSign: "EBS-917-SOS",
    signalHintKo: "91~93 MHz 대역 · 짧은 모스부호 비프음",
    signalHintEn: "91–93 MHz band · Repeating Morse distress beacon",
    voiceProfile: { koPitch: 1.04, koRate: 1.06, enPitch: 1.02, enRate: 1.08 },
  },
  {
    id: "flood-2089",
    displayFreq: "2089.40 FM",
    dialMhz: 96.4,
    azimuthDeg: mhzToAngle(96.4),
    lockBandwidthMhz: 0.4,
    carrierRadiusMhz: 2.3,
    yearLabel: "2089",
    codeName: "CH-03 // SEAWALL 04",
    accentHex: "#06b6d4",
    accentGlow: "rgba(6, 182, 212, 0.35)",
    titleKo: "2089년 침수 구역 제4 방조제",
    titleEn: "2089 Submerged Sector Seawall 04",
    subtitleKo: "수심 14미터 아래 잠긴 도시 위로 울리는 해수면 관측 무전",
    subtitleEn: "Hydro-sonar telemetry from 14 meters above the sunken skyline",
    callSign: "HYDRO-2089-S4",
    signalHintKo: "95~98 MHz 대역 · 깊은 수중 소나 핑",
    signalHintEn: "95–98 MHz band · Deep underwater sonar ping",
    voiceProfile: { koPitch: 0.85, koRate: 0.94, enPitch: 0.84, enRate: 0.92 },
  },
  {
    id: "empire-2026",
    displayFreq: "99.90 FM",
    dialMhz: 99.9,
    azimuthDeg: mhzToAngle(99.9),
    lockBandwidthMhz: 0.4,
    carrierRadiusMhz: 2.3,
    yearLabel: "2026 ALT",
    codeName: "CH-04 // ORBITAL JOSEON",
    accentHex: "#10b981",
    accentGlow: "rgba(16, 185, 129, 0.35)",
    titleKo: "대한제국 궤도교통방송",
    titleEn: "Korean Empire Orbital Traffic",
    subtitleKo: "조선이 우주선을 띄운 2026년, 저궤도 나루터 실시간 관제",
    subtitleEn: "Alternate 2026 low-orbit shuttle dispatch from Imperial Joseon",
    callSign: "K-ORBIT-999",
    signalHintKo: "99~101 MHz 대역 · 정갈한 5음계 궤도 공명",
    signalHintEn: "99–101 MHz band · Pentatonic orbital harmonic hum",
    voiceProfile: { koPitch: 1.02, koRate: 0.98, enPitch: 1.0, enRate: 0.96 },
  },
  {
    id: "future-self-2036",
    displayFreq: "107.77 FM",
    dialMhz: 107.77,
    azimuthDeg: mhzToAngle(107.77),
    lockBandwidthMhz: 0.24,
    carrierRadiusMhz: 1.7,
    yearLabel: "2036",
    codeName: "CH-05 // HIDDEN CARRIER",
    accentHex: "#c084fc",
    accentGlow: "rgba(192, 132, 252, 0.4)",
    titleKo: "2036년 미래의 '나'가 보낸 무전",
    titleEn: "2036 Transmission From Future You",
    subtitleKo: "초정밀 대역 끝자락에 숨겨진 10년 뒤 나 자신의 자기 테이프",
    subtitleEn: "Ultra-narrow hidden carrier taped by yourself ten years ahead",
    callSign: "SELF-2036-TX",
    signalHintKo: "107.5~108.0 MHz 극단 초정밀 대역 · 미세한 심박 노이즈",
    signalHintEn: "107.5–108.0 MHz razor-edge band · Faint heartbeat tape hiss",
    voiceProfile: { koPitch: 0.9, koRate: 0.88, enPitch: 0.9, enRate: 0.86 },
    isHidden: true,
  },
];

export interface SignalScanResult {
  nearestChannel: TimelineChannel;
  distanceMhz: number;
  /** 0.0 (pure static) -> 1.0 (dead-center lock) */
  strength: number;
  /** True when inside lockBandwidthMhz */
  locked: boolean;
  /** True when inside carrierRadiusMhz (heterodyne whistle active) */
  carrierDetected: boolean;
}

export function scanFrequency(dialMhz: number): SignalScanResult {
  let nearest = TIMELINE_CHANNELS[0];
  let minDist = Infinity;

  for (const ch of TIMELINE_CHANNELS) {
    const d = circularMhzDistance(dialMhz, ch.dialMhz);
    if (d < minDist) {
      minDist = d;
      nearest = ch;
    }
  }

  const locked = minDist <= nearest.lockBandwidthMhz;
  const carrierDetected = minDist <= nearest.carrierRadiusMhz;

  let strength = 0;
  if (locked) {
    // 0.78 -> 1.00 inside lock window
    const ratio = 1 - minDist / nearest.lockBandwidthMhz;
    strength = 0.78 + ratio * 0.22;
  } else if (carrierDetected) {
    // 0.08 -> 0.76 as we approach lock window
    const span = nearest.carrierRadiusMhz - nearest.lockBandwidthMhz;
    const ratio = 1 - (minDist - nearest.lockBandwidthMhz) / span;
    strength = 0.08 + Math.pow(Math.max(0, ratio), 1.45) * 0.68;
  }

  return {
    nearestChannel: nearest,
    distanceMhz: minDist,
    strength: Number(Math.min(1, Math.max(0, strength)).toFixed(3)),
    locked,
    carrierDetected,
  };
}

export interface BroadcastTransmission {
  channelId: TimelineId;
  headline: string;
  transcript: string;
  djTag: string;
  variantIndex: number;
  isAiGenerated?: boolean;
}

export function generateLocalBroadcast(
  channelId: TimelineId,
  ctx: WeatherContext,
  locale: Locale,
  variantSeed = 0
): BroadcastTransmission {
  const place = locale === "ko" ? ctx.placeNameKo : ctx.placeNameEn;
  const weather = locale === "ko" ? ctx.weatherLabelKo : ctx.weatherLabelEn;
  const temp = `${ctx.temperatureC.toFixed(1)}°C`;
  const clock = formatCurrentClock(locale);

  const scriptsKo: Record<TimelineId, Array<{ headline: string; djTag: string; transcript: string }>> = {
    "retro-1988": [
      {
        headline: `1988년 ${place} 심야 음악다방 · 엽서 신청곡`,
        djTag: "DJ 김현식 · 진공관 스튜디오 B",
        transcript: `여기는 1988년 9월, 주파수 1988.09 메가헤르츠 심야 음악다방입니다. 지금 ${place} 바깥은 ${weather}, 기온은 ${temp}를 가리키고 있네요. ${clock}, 공중전화 부스 옆을 지나던 청취자분이 보내주신 파란 엽서 한 장을 읽습니다. "요즘 세상이 너무 빨리 변하는 것 같아요. 혹시 먼 미래의 ${place}에도 이 밤공기와 라디오 잡음이 남아 있을까요?" 자, 진공관 불빛 아래 LP 바늘을 올립니다.`,
      },
      {
        headline: `1988년 ${place} 카세트 녹음 특집`,
        djTag: "DJ 이문세 · 밤의 디스크쇼",
        transcript: `안녕하세요, ${clock}에 깨어 계신 ${place}의 올빼미 가족 여러분. 오늘따라 ${weather} 날씨에 ${temp}라 창문에 습기가 살짝 어리네요. 동네 레코드점 형이 몰래 구해준 카세트테이프를 지금 막 데크에 걸었습니다. 녹음 버튼 누를 준비 되셨죠? 88년의 이 밤은 다시 돌아오지 않으니까요.`,
      },
      {
        headline: `1988년 ${place} 막차 끊긴 골목길의 무전`,
        djTag: "심야 다방 DJ · 1988.09 FM",
        transcript: `지금 시각 ${clock}. ${place} 골목마다 가로등이 주황빛으로 흔들리고 있습니다. ${weather}, ${temp}의 공기 속에서 라디오 다이얼을 천천히 돌리고 계신 당신, 오늘 하루도 참 수고 많으셨습니다. 이 주파수는 1988년의 온도를 그대로 품고 있으니, 잠시 숨을 고르고 가세요.`,
      },
    ],
    "outbreak-day3": [
      {
        headline: `[비상] ${place} 격리 3일 차 · 옥상 중계기 송출`,
        djTag: "생존자 중계팀 · 91.70 MHz",
        transcript: `아, 아. 수신 감도 확인. 여기는 ${place} 제2 임시 대피소 옥상 중계기입니다. 감염 사태 3일 차, 현재 시각 ${clock}. 바깥은 ${weather}, 기온 ${temp}로 시야가 불안정합니다. ${place} 지하철 출구 쪽은 어젯밤 봉쇄되었으니 절대 접근하지 마십시오. 이 단파를 듣고 계신 생존자는 손전등을 세 번 깜빡여 응답 바랍니다. 반복합니다, 우리는 아직 살아 있습니다.`,
      },
      {
        headline: `[긴급] ${place} 보급품 투하 좌표 갱신`,
        djTag: "비상민방위 단파국 · EBS-917",
        transcript: `긴급 단파 방송입니다. 현재 ${place} 상공 기상 상태는 ${weather}, ${temp}. 정각 ${clock} 기준 북쪽 변전소 전력이 완전히 차단되었습니다. 배터리 절약을 위해 이 무전은 매시간 3분만 송출됩니다. ${place} 구역에 남아 계신 분들은 창문을 가리고 정숙을 유지하십시오. 내일 새벽 구조 헬기가 동쪽 하천변을 통과합니다.`,
      },
      {
        headline: `[생존 신호] ${place} 옥상 발전기 잔량 18%`,
        djTag: "무명 통신병 · 91.70 FM",
        transcript: `누구든 이 주파수를 잡았다면 제발 끊지 마세요. 저는 ${place} 14층 옥상에서 비상 발전기로 송출 중입니다. 지금 ${clock}인데, ${weather}에 ${temp}라 손이 다 시리네요. 아래층 복도는 조용하지만 아직 안심할 수 없습니다. 혹시 다른 시간대에서 듣고 계신 건가요? 거기 ${place}은… 아직 평화로운가요?`,
      },
    ],
    "flood-2089": [
      {
        headline: `2089년 ${place} 제4 방조제 · 수심 14m 관측`,
        djTag: "해양방조제 관제관 · 2089.40 FM",
        transcript: `삐— 수중 소나 정상. 여기는 2089년 ${place} 제4 방조제 해상 초소입니다. 현재 시각 ${clock}, 해수면 위 기상은 ${weather}, 외기 온도 ${temp}. 발밑 수심 14미터 아래로 옛날 ${place}의 간판과 신호등이 아직도 희미하게 보입니다. 오늘도 잠수 드론이 2020년대의 낡은 유리병 하나를 건져 올렸습니다. 방조제 수문 압력 이상 무, 다음 만조까지 2시간 남았습니다.`,
      },
      {
        headline: `2089년 침수 구역 ${place} 수상 트램 안내`,
        djTag: "해상교통 자동음성 · HYDRO-2089",
        transcript: `알려드립니다. 현재 ${clock}, 침수 구역 ${place} 제4 방조제를 출발해 고지대 돔으로 향하는 수상 트램이 곧 접안합니다. 해수면 기상 ${weather}, 기온 ${temp}, 파고 1.2미터로 운항 가능합니다. 승객 여러분께서는 구명 칩을 활성화하시고, 물 아래 잠긴 옛 도로 위로 드론을 띄우지 마십시오.`,
      },
      {
        headline: `2089년 ${place} 방조제 야간 당직 일지`,
        djTag: "당직 기사 윤서진 · 2089.40 FM",
        transcript: `여기는 제4 방조제. 지금 ${clock}, ${weather} 하늘 아래 ${temp}의 바닷바람이 방벽을 때립니다. 가끔 소나를 켜면 물속에 가라앉은 옛 ${place} 건물들 사이로 기묘한 메아리가 돌아와요. 예전엔 이곳이 바다가 아니라 사람들이 걸어 다니던 거리였다는 게, 아직도 잘 믿기지 않습니다.`,
      },
    ],
    "empire-2026": [
      {
        headline: `2026 대한제국 ${place} 궤도교통방송`,
        djTag: "황실우주관제국 · 99.90 FM",
        transcript: `안녕하십니까, 대한제국 광무 130년 2026년 궤도교통방송입니다. 현재 시각 ${clock}, ${place} 우주나루터 상공은 ${weather}, 기온 ${temp}로 이착륙에 최적의 상태입니다. 방금 경복궁 제3 발사대를 떠난 무궁화 7호 궤도선이 정거장 도킹을 마쳤습니다. 오늘 저녁 달 기지행 정기 셔틀은 혼잡하오니, ${place} 자기부상 승강장을 미리 이용해 주시기 바랍니다.`,
      },
      {
        headline: `대한제국 ${place} 천문대 · 혜성 관측 속보`,
        djTag: "관상감 궤도통신원 · K-ORBIT-999",
        transcript: `여기는 99.90 메가헤르츠 대한제국 궤도교통방송. ${clock} 기준 ${place} 상공 저궤도 항로에 별다른 미세운석 경보는 없습니다. 지상 기온 ${temp}, ${weather} 날씨 속에서 한성 궤도 엘리베이터가 정상 가동 중입니다. 오늘 밤 궤도 정거장 전망대에서는 조선 최초의 목성 탐사선 '거북선 2호'의 귀환 신호를 생중계합니다.`,
      },
      {
        headline: `2026 대한제국 ${place} 성층권 우편선 안내`,
        djTag: "황실체신부 항공국 · 99.90 FM",
        transcript: `제국 시민 여러분, 평안하신지요. 지금 시각 ${clock}, ${place} 구역 ${weather}, ${temp}입니다. 북경과 에도, 그리고 달 남극 기지를 잇는 성층권 고속 우편선이 10분 뒤 ${place} 상공을 통과합니다. 옥상 수신기를 열어두시면 황실 천문대가 보내는 새벽 별자리 도표를 무료로 내려받으실 수 있습니다.`,
      },
    ],
    "future-self-2036": [
      {
        headline: `[초정밀 수신] 2036년의 '나'가 ${place}의 너에게`,
        djTag: "발신자: 10년 뒤의 나 · 107.77 FM",
        transcript: `…들려? 드디어 이 초정밀 주파수 107.77에 맞췄구나. 놀라지 마, 이건 2036년에 있는 너 자신이 보낸 짧은 무전이야. 네가 지금 ${place}에 있고, 바깥은 ${weather}에 ${temp}, 시계는 ${clock}을 지나고 있다는 걸 나도 기억해. 그날 네가 속으로 꽤 고민하던 일 있잖아. 미리 말해줄게—결국 다 잘 풀렸고, 그때 네가 내린 선택 덕분에 10년 뒤의 내가 지금 웃고 있어. 그러니까 오늘은 너무 걱정하지 마.`,
      },
      {
        headline: `[비공개 테이프] 2036년에서 온 비밀 메모`,
        djTag: "SELF-2036-TX · 자기 테이프 #07",
        transcript: `치직— 주파수 107.77, 연결 시간 30초 남았어. 지금 ${clock}, ${place}의 ${weather} 공기와 ${temp}의 온도를 꼭 기억해 둬. 2036년의 내가 가끔 가장 그리워하는 순간이 바로 오늘 같은 평범한 하루거든. 지금 네 옆에 있는 소중한 사람한테 오늘 짧은 안부 한 통만 보내줘. 나중에 정말 고마워하게 될 거야. 안녕, 나의 과거야.`,
      },
      {
        headline: `[시공간 락온] 2036년 미래의 나 · 마지막 송신`,
        djTag: "2036년의 너 · 107.77 MHz",
        transcript: `찾아낼 줄 알았어. 아무도 안 듣는 107.77 끝자락에 일부러 숨겨뒀거든. 지금 ${place}, ${weather}에 ${temp}지? ${clock}에 이 라디오를 돌리고 있는 네 모습이 눈에 선하다. 앞으로 몇 번 흔들리는 날이 오겠지만, 2036년의 우리는 네가 상상한 것보다 훨씬 단단하고 자유롭게 살고 있어. 네 직감을 믿고 그냥 밀고 나가. 여기서 응원하고 있을게.`,
      },
    ],
  };

  const scriptsEn: Record<TimelineId, Array<{ headline: string; djTag: string; transcript: string }>> = {
    "retro-1988": [
      {
        headline: `1988 ${place} Midnight Vinyl Cafe`,
        djTag: "DJ Kim · Tube Studio B",
        transcript: `You are tuned to 1988.09 FM, the Midnight Vinyl Cafe. Outside in ${place}, it is ${weather} at ${temp}. The clock reads ${clock}. A listener just dropped a blue postcard from the payphone down the block: "Everything moves so fast now—will the future ${place} still have this warm static in the night air?" Dropping the needle now. Breathe easy.`,
      },
      {
        headline: `1988 ${place} Late-Night Cassette Session`,
        djTag: "Studio 88 · Analog Deck",
        transcript: `Good evening to every night owl awake at ${clock} across ${place}. With ${weather} skies and ${temp} outside, the studio window is misting up. Press record on your cassette deck—this 1988 signal won't come around twice.`,
      },
    ],
    "outbreak-day3": [
      {
        headline: `[ALERT] ${place} Outbreak Day 3 Rooftop Repeater`,
        djTag: "Survivor Relay · 91.70 MHz",
        transcript: `Check, check. This is the ${place} Sector 2 rooftop repeater, Outbreak Day 3. Local time ${clock}. Conditions outside: ${weather}, ${temp}. Subway exits near ${place} were sealed overnight—do not approach. If you copy this shortwave band, flash a light three times from high ground. Repeat: we are still here.`,
      },
      {
        headline: `[SOS] ${place} Generator Reserve at 18%`,
        djTag: "Unknown Operator · EBS-917",
        transcript: `If anyone locked onto 91.70 FM, please stay on the line. Transmitting from a rooftop in ${place} at ${clock}. It's ${weather} and ${temp} up here. Wait—what year are you receiving this in? Is ${place} still quiet where you are?`,
      },
    ],
    "flood-2089": [
      {
        headline: `2089 ${place} Seawall 04 · Depth 14m Telemetry`,
        djTag: "Hydro Control · 2089.40 FM",
        transcript: `Sonar ping nominal. This is ${place} Seawall 04 in the year 2089. Time is ${clock}; surface weather is ${weather} at ${temp}. Fourteen meters below our hull, the old neon signs of ${place} still glimmer in the tide. Floodgate pressure is stable. Two hours until high surge.`,
      },
      {
        headline: `2089 Submerged ${place} Water-Tram Dispatch`,
        djTag: "Auto-Relay · HYDRO-2089",
        transcript: `Attention passengers. The ${clock} water-tram departing ${place} Seawall 04 toward the Highland Dome is now docking. Surface conditions: ${weather}, ${temp}. Keep your buoyancy chips armed and do not fly drones over the sunken avenues.`,
      },
    ],
    "empire-2026": [
      {
        headline: `2026 Korean Empire Orbital Traffic · ${place}`,
        djTag: "Imperial Space Control · 99.90 FM",
        transcript: `Greetings from Korean Empire Orbital Traffic, alternate year 2026. At ${clock}, skies above ${place} Spaceport are ${weather} at ${temp}—optimal for low-orbit launch. Shuttle Mugunghwa-7 has just docked with the Hansung Ring. Expect light congestion on the lunar ferry tonight.`,
      },
      {
        headline: `2026 Imperial Observatory · ${place} Beacon`,
        djTag: "Royal Astral Bureau · K-ORBIT-999",
        transcript: `Tuned to 99.90 FM. Orbital lanes over ${place} are clear at ${clock}, ground reading ${weather} and ${temp}. Tonight, the sky-elevator deck broadcasts the live return telemetry of Turtle Ship II from Jupiter orbit.`,
      },
    ],
    "future-self-2036": [
      {
        headline: `[PRECISION LOCK] 2036 Future You → ${place}`,
        djTag: "Sender: You (2036) · 107.77 FM",
        transcript: `...Can you hear me? You actually found 107.77. Don't freak out—this is you, ten years from now, in 2036. I remember this exact moment in ${place}: ${weather}, ${temp}, right around ${clock}. That thing quietly weighing on your mind today? It works out better than you think. Trust the call you're about to make. I'm smiling from 2036 because of it.`,
      },
      {
        headline: `[HIDDEN TAPE #07] Message From 2036`,
        djTag: "SELF-2036-TX · Narrow Carrier",
        transcript: `Static's closing in—only thirty seconds left on 107.77. Memorize ${place} right now at ${clock}, the ${weather} air and ${temp}. Ten years from now, ordinary nights like this are the ones you miss most. Send a quick message to someone you love today. See you in 2036.`,
      },
    ],
  };

  const bank = locale === "ko" ? scriptsKo[channelId] : scriptsEn[channelId];
  const idx = Math.abs(variantSeed) % bank.length;
  const pick = bank[idx];

  return {
    channelId,
    headline: pick.headline,
    djTag: pick.djTag,
    transcript: pick.transcript,
    variantIndex: idx,
    isAiGenerated: false,
  };
}
