# PARALLEL TUNER (패럴렐 튜너)

> **360° 평행우주 단파 라디오 수신기 — 지금 당신의 위치, 실시간 날씨, 현재 시각에 연결된 5개의 숨겨진 평행우주 주파수를 탐색하세요.**

![Next.js 15](https://img.shields.io/badge/Next.js-15-black?logo=next.js)
![TypeScript](https://img.shields.io/badge/TypeScript-5-blue?logo=typescript)
![Web Audio API](https://img.shields.io/badge/Audio-Pure%20Web%20Audio%20API-amber)

## 주요 기능

- **실시간 위치 · 날씨 · 시각 융합 (`src/lib/location-weather.ts`)**
  - 브라우저 `Geolocation API` + 무료 OpenStreetMap Nominatim 리버스 지오코딩으로 실제 동네명 추출 + 무료 **Open-Meteo API**로 실시간 기상·기온 조회.
  - GPS 권한 없이도 즉시 즐길 수 있는 6개 도시 프리셋(서울 강남구, 서울 한강, 부산 해운대구, 제주 애월읍, 도쿄 시부야, 뉴욕 맨해튼) 및 직접 동네명 입력 지원.
- **순수 Web Audio API 아날로그 라디오 엔진 (`src/lib/radio-audio.ts`)**
  - 외부 MP3/음원 파일 0개 — 100% 실시간 프로시저럴 오디오 합성.
  - 따뜻한 아날로그 핑크/화이트 노이즈 정적 + Bandpass 필터 + 주파수 접근 시 피치가 내려가다 락온되는 **헤테로다인 캐리어 휘슬(삐이이~)** 구현.
  - 5개 평행우주 채널별 고유 배경 사운드스케이프 (1988 진공관 신스, 2089 수중 소나 핑+드론, 감염 사태 모스부호 SOS+저주파 펄스, 대한제국 궤도 험+5음계 신스, 2036 미래의 나 심박동+테이프 노이즈).
  - 신호 락온 기계식 릴레이 딸깍음 + `window.speechSynthesis` 한국어/영어 음성 방송 + 실시간 `AnalyserNode` CRT 오실로스코프 파형.
- **5개 숨겨진 평행우주 채널 & 발굴 도감 (`src/lib/timelines.ts`)**
  - `1988.09 FM` — 1988년 심야 음악다방
  - `91.70 FM` — 감염 사태 3일 차 비상 단파
  - `2089.40 FM` — 2089년 침수 구역 제4 방조제 무전
  - `99.90 FM` — 대한제국 궤도교통방송 (2026 ALT)
  - `107.77 FM` — 초정밀 히든 주파수: 2036년 미래의 '나'가 보낸 무전
  - 선택적 `POST /api/broadcast` (Gemini API 키 입력 시 무한 실시간 평행우주 대본 생성, 키 없어도 100% 완벽 동작).
- **360° 인터랙티브 로터리 다이얼 & 모바일 자이로 나침반 (`src/components/ParallelTunerApp.tsx`)**
  - 데스크톱 마우스 드래그 · 휠 · 화살표 키(`Shift` 미세 조정) 및 모바일 **360° 자이로 나침반**(`DeviceOrientationEvent.requestPermission()` 대응) 지원.
- **바이럴 감청 증거 카드 PNG 다운로드 (`src/lib/intercept-card.ts`)**
  - 수신한 평행우주 방송을 레트로 단파 감청 보고서 PNG 카드로 1클릭 저장.

## 실행 방법

```bash
npm install
npm run dev
```

브라우저에서 `http://localhost:3000` 접속 후 **라디오 켜기(POWER ON)** 버튼을 누르거나 360° 다이얼을 돌려 탐색을 시작하세요.

## 프로덕션 빌드

```bash
npm run build
npm run start
```
