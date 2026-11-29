"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Compass,
  Download,
  KeyRound,
  MapPin,
  Power,
  Radio,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
  Waves,
  CheckCircle2,
  Lock,
  Navigation,
  Thermometer,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import {
  buildCustomPlaceContext,
  buildWeatherContextFromGps,
  buildWeatherContextFromPreset,
  CITY_PRESETS,
  formatCurrentClock,
  type Locale,
  type WeatherContext,
} from "@/lib/location-weather";
import {
  angleToMhz,
  DIAL_MAX_MHZ,
  DIAL_MIN_MHZ,
  DIAL_SPAN_MHZ,
  generateLocalBroadcast,
  mhzToAngle,
  scanFrequency,
  TIMELINE_CHANNELS,
  type BroadcastTransmission,
  type TimelineChannel,
  type TimelineId,
} from "@/lib/timelines";
import { RadioAudioEngine } from "@/lib/radio-audio";
import { downloadInterceptCard } from "@/lib/intercept-card";

const STORAGE_DISCOVERED_KEY = "parallel-tuner:discovered:v1";

const DEFAULT_WEATHER: WeatherContext = {
  placeNameKo: "서울 강남구",
  placeNameEn: "Gangnam, Seoul",
  lat: 37.5172,
  lon: 127.0473,
  temperatureC: 19.2,
  weatherCode: 2,
  weatherLabelKo: "구름 조금",
  weatherLabelEn: "Partly cloudy",
  windSpeedKmh: 8.5,
  isDay: true,
  source: "preset",
  fetchedAt: new Date().toISOString(),
};

interface DeviceOrientationEventiOS extends DeviceOrientationEvent {
  webkitCompassHeading?: number;
}

export default function ParallelTunerApp() {
  const [locale, setLocale] = useState<Locale>("ko");
  const [powered, setPowered] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(0.75);

  // Start at a pure-static spot (94.10 MHz) so the user immediately hunts!
  const [angleDeg, setAngleDeg] = useState<number>(() => mhzToAngle(94.1));
  const dialMhz = useMemo(() => angleToMhz(angleDeg), [angleDeg]);
  const scan = useMemo(() => scanFrequency(dialMhz), [dialMhz]);

  // Location & live weather state
  const [weather, setWeather] = useState<WeatherContext>(DEFAULT_WEATHER);
  const [selectedPresetId, setSelectedPresetId] = useState<string>("seoul-gangnam");
  const [customPlaceInput, setCustomPlaceInput] = useState("");
  const [locatingGps, setLocatingGps] = useState(false);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);
  const [clockText, setClockText] = useState<string>("");

  // Discovery game loop (0/5 -> 5/5)
  const [discoveredIds, setDiscoveredIds] = useState<TimelineId[]>([]);
  const [newlyUnlocked, setNewlyUnlocked] = useState<TimelineChannel | null>(null);

  // Broadcast & typewriter state
  const [broadcast, setBroadcast] = useState<BroadcastTransmission | null>(null);
  const [typedLength, setTypedLength] = useState(0);
  const [loadingBroadcast, setLoadingBroadcast] = useState(false);
  const [variantCounter, setVariantCounter] = useState(0);
  const [isSpeaking, setIsSpeaking] = useState(false);

  // Optional Gemini API key
  const [showAiDrawer, setShowAiDrawer] = useState(false);
  const [geminiApiKey, setGeminiApiKey] = useState("");

  // Mobile 360° Gyro Compass
  const [gyroActive, setGyroActive] = useState(false);
  const [gyroError, setGyroError] = useState<string | null>(null);

  // Refs
  const engineRef = useRef<RadioAudioEngine | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dialRef = useRef<HTMLDivElement | null>(null);
  const isDraggingRef = useRef(false);
  const lastDragAngleRef = useRef<number | null>(null);
  const lockedChannelRef = useRef<TimelineId | null>(null);
  const scanRef = useRef(scan);
  scanRef.current = scan;

  // Initialize audio engine & load saved discoveries
  useEffect(() => {
    const engine = new RadioAudioEngine();
    engineRef.current = engine;

    try {
      const saved = window.localStorage.getItem(STORAGE_DISCOVERED_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as TimelineId[];
        if (Array.isArray(parsed)) {
          setDiscoveredIds(parsed);
        }
      }
    } catch {
      // ignore storage errors
    }

    // Fetch live Open-Meteo weather for default preset immediately
    buildWeatherContextFromPreset(CITY_PRESETS[0])
      .then((ctx) => setWeather(ctx))
      .catch(() => {});

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Persist discovered channels
  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_DISCOVERED_KEY,
        JSON.stringify(discoveredIds)
      );
    } catch {
      // ignore
    }
  }, [discoveredIds]);

  // Live clock tick
  useEffect(() => {
    const updateClock = () => setClockText(formatCurrentClock(locale));
    updateClock();
    const timer = window.setInterval(updateClock, 15000);
    return () => window.clearInterval(timer);
  }, [locale]);

  // Push tuning state into Web Audio Engine
  useEffect(() => {
    if (powered && engineRef.current) {
      engineRef.current.updateTuning(scan);
    }
  }, [powered, scan]);

  // Fetch or generate broadcast when locking onto a channel
  const triggerChannelBroadcast = useCallback(
    async (
      channel: TimelineChannel,
      seed: number,
      useAiIfAvailable: boolean
    ) => {
      const localTx = generateLocalBroadcast(channel.id, weather, locale, seed);
      setBroadcast(localTx);
      setTypedLength(0);

      let finalTx = localTx;

      if (useAiIfAvailable && geminiApiKey.trim()) {
        setLoadingBroadcast(true);
        try {
          const res = await fetch("/api/broadcast", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              channelId: channel.id,
              weather,
              locale,
              apiKey: geminiApiKey.trim(),
              variantSeed: seed,
            }),
          });
          if (res.ok) {
            const data = (await res.json()) as {
              broadcast?: BroadcastTransmission;
            };
            if (data.broadcast) {
              finalTx = data.broadcast;
              setBroadcast(finalTx);
              setTypedLength(0);
            }
          }
        } catch {
          // fallback already shown
        } finally {
          setLoadingBroadcast(false);
        }
      }

      if (engineRef.current && powered && !muted) {
        setIsSpeaking(true);
        engineRef.current.speakBroadcast(
          finalTx.transcript,
          channel,
          locale,
          () => setIsSpeaking(false)
        );
      }
    },
    [weather, locale, geminiApiKey, powered, muted]
  );

  // Detect Signal Lock transitions
  useEffect(() => {
    if (!powered) {
      lockedChannelRef.current = null;
      return;
    }

    if (scan.locked) {
      const ch = scan.nearestChannel;
      if (lockedChannelRef.current !== ch.id) {
        lockedChannelRef.current = ch.id;
        engineRef.current?.playRelayClick(1.0);

        // Unlock in discovery archive
        setDiscoveredIds((prev) => {
          if (prev.includes(ch.id)) return prev;
          setNewlyUnlocked(ch);
          window.setTimeout(() => setNewlyUnlocked(null), 4200);
          return [...prev, ch.id];
        });

        triggerChannelBroadcast(ch, variantCounter, Boolean(geminiApiKey.trim()));
      }
    } else if (lockedChannelRef.current !== null && !scan.locked) {
      lockedChannelRef.current = null;
      engineRef.current?.stopVoice();
      setIsSpeaking(false);
      setBroadcast(null);
      setTypedLength(0);
    }
  }, [powered, scan.locked, scan.nearestChannel, triggerChannelBroadcast, variantCounter, geminiApiKey]);

  // Re-generate local broadcast when locale or weather changes while locked
  useEffect(() => {
    if (powered && scan.locked) {
      const tx = generateLocalBroadcast(
        scan.nearestChannel.id,
        weather,
        locale,
        variantCounter
      );
      setBroadcast(tx);
      setTypedLength(0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locale, weather.placeNameKo, weather.temperatureC, weather.weatherCode]);

  // Typewriter streaming animation
  useEffect(() => {
    if (!broadcast) {
      setTypedLength(0);
      return;
    }
    if (typedLength >= broadcast.transcript.length) return;
    const timer = window.setTimeout(() => {
      setTypedLength((prev) => Math.min(broadcast.transcript.length, prev + 2));
    }, 24);
    return () => window.clearTimeout(timer);
  }, [broadcast, typedLength]);

  // Real-time CRT Oscilloscope animation loop
  useEffect(() => {
    let rafId = 0;
    const dataArray = new Uint8Array(new ArrayBuffer(256));
    let phase = 0;

    const renderWave = () => {
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          const midY = h / 2;

          ctx.clearRect(0, 0, w, h);

          // CRT subtle grid
          ctx.strokeStyle = "rgba(255, 255, 255, 0.055)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(0, midY);
          ctx.lineTo(w, midY);
          for (let gx = 0; gx < w; gx += w / 10) {
            ctx.moveTo(gx, 0);
            ctx.lineTo(gx, h);
          }
          ctx.stroke();

          const currentScan = scanRef.current;
          const hasAudio =
            powered && engineRef.current?.getWaveformData(dataArray);

          const strokeColor = !powered
            ? "rgba(148, 163, 184, 0.28)"
            : currentScan.locked
            ? currentScan.nearestChannel.accentHex
            : currentScan.carrierDetected
            ? "#f59e0b"
            : "#34d399";

          ctx.strokeStyle = strokeColor;
          ctx.lineWidth = powered ? 2.2 : 1.3;
          ctx.shadowBlur = powered ? 10 : 0;
          ctx.shadowColor = strokeColor;
          ctx.beginPath();

          if (hasAudio) {
            const sliceW = w / dataArray.length;
            for (let i = 0; i < dataArray.length; i++) {
              const v = (dataArray[i] - 128) / 128;
              // Amplify slightly for crisp visual feedback
              const amp = currentScan.locked ? 1.55 : 1.2;
              const y = midY + v * (h * 0.42) * amp;
              const x = i * sliceW;
              if (i === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
            }
          } else {
            // Standby flat-ish gentle breath wave
            phase += 0.04;
            for (let x = 0; x <= w; x += 4) {
              const t = x / w;
              const y =
                midY +
                Math.sin(t * 14 + phase) * (powered ? 6 : 2.5) * Math.sin(t * Math.PI);
              if (x === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
            }
          }

          ctx.stroke();
          ctx.shadowBlur = 0;
        }
      }
      rafId = window.requestAnimationFrame(renderWave);
    };

    rafId = window.requestAnimationFrame(renderWave);
    return () => window.cancelAnimationFrame(rafId);
  }, [powered]);

  // Power toggle handler
  const handleTogglePower = useCallback(async () => {
    if (!engineRef.current) return;
    if (!powered) {
      await engineRef.current.powerOn();
      engineRef.current.setVolume(volume);
      engineRef.current.setMuted(muted);
      setPowered(true);
      engineRef.current.updateTuning(scanRef.current);
    } else {
      engineRef.current.powerOff();
      setPowered(false);
      setIsSpeaking(false);
      setBroadcast(null);
      lockedChannelRef.current = null;
    }
  }, [powered, volume, muted]);

  const ensurePowerOn = useCallback(async () => {
    if (!powered && engineRef.current) {
      await engineRef.current.powerOn();
      engineRef.current.setVolume(volume);
      engineRef.current.setMuted(muted);
      setPowered(true);
    }
  }, [powered, volume, muted]);

  // Nudge frequency by delta MHz
  const nudgeMhz = useCallback(
    (deltaMhz: number) => {
      setAngleDeg((prev) => {
        const nextMhz = angleToMhz(prev) + deltaMhz;
        const wrappedMhz =
          DIAL_MIN_MHZ +
          ((((nextMhz - DIAL_MIN_MHZ) % DIAL_SPAN_MHZ) + DIAL_SPAN_MHZ) %
            DIAL_SPAN_MHZ);
        return mhzToAngle(wrappedMhz);
      });
      engineRef.current?.playDialTick();
    },
    []
  );

  // Keyboard arrow tuning
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;

      if (e.key === "ArrowRight" || e.key === "ArrowUp") {
        e.preventDefault();
        nudgeMhz(e.shiftKey ? 0.02 : 0.1);
      } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
        e.preventDefault();
        nudgeMhz(e.shiftKey ? -0.02 : -0.1);
      } else if (e.code === "Space" && powered && scanRef.current.locked && broadcast) {
        e.preventDefault();
        setIsSpeaking(true);
        engineRef.current?.speakBroadcast(
          broadcast.transcript,
          scanRef.current.nearestChannel,
          locale,
          () => setIsSpeaking(false)
        );
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [nudgeMhz, powered, broadcast, locale]);

  // Pointer drag on 360° Rotary Dial
  const computePointerAngle = (clientX: number, clientY: number): number => {
    const el = dialRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const rad = Math.atan2(clientY - cy, clientX - cx);
    return ((rad * 180) / Math.PI + 90 + 360) % 360;
  };

  const handleDialPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (gyroActive) setGyroActive(false);
    e.currentTarget.setPointerCapture(e.pointerId);
    isDraggingRef.current = true;
    lastDragAngleRef.current = computePointerAngle(e.clientX, e.clientY);
    if (!powered) {
      ensurePowerOn().catch(() => {});
    }
  };

  const handleDialPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current || lastDragAngleRef.current === null) return;
    const current = computePointerAngle(e.clientX, e.clientY);
    let delta = current - lastDragAngleRef.current;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    lastDragAngleRef.current = current;

    if (Math.abs(delta) > 0.15) {
      setAngleDeg((prev) => (prev + delta + 360) % 360);
      if (Math.abs(delta) > 1.4) {
        engineRef.current?.playDialTick();
      }
    }
  };

  const handleDialPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    isDraggingRef.current = false;
    lastDragAngleRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handleDialWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (gyroActive) setGyroActive(false);
    if (!powered) {
      ensurePowerOn().catch(() => {});
    }
    const step = e.shiftKey ? 0.02 : 0.08;
    nudgeMhz(e.deltaY > 0 ? step : -step);
  };

  // Mobile 360° Gyro Compass handler (with iOS permission support)
  const handleToggleGyro = async () => {
    setGyroError(null);
    if (gyroActive) {
      setGyroActive(false);
      return;
    }

    await ensurePowerOn();

    if (typeof window === "undefined" || !("DeviceOrientationEvent" in window)) {
      setGyroError(
        locale === "ko"
          ? "이 기기는 자이로/나침반 센서를 지원하지 않습니다. 다이얼을 직접 돌려 탐색하세요."
          : "Orientation sensor unavailable on this device. Drag the rotary dial instead."
      );
      return;
    }

    const DOE = DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<"granted" | "denied">;
    };

    if (typeof DOE.requestPermission === "function") {
      try {
        const perm = await DOE.requestPermission();
        if (perm !== "granted") {
          setGyroError(
            locale === "ko"
              ? "나침반 센서 권한이 거부되었습니다."
              : "Compass sensor permission denied."
          );
          return;
        }
      } catch {
        setGyroError(
          locale === "ko"
            ? "센서 권한 요청에 실패했습니다 (HTTPS 환경 필요)."
            : "Sensor permission request failed (HTTPS required)."
        );
        return;
      }
    }

    setGyroActive(true);
  };

  useEffect(() => {
    if (!gyroActive) return;

    const onOrientation = (ev: DeviceOrientationEvent) => {
      const iosEv = ev as DeviceOrientationEventiOS;
      let heading: number | null = null;
      if (typeof iosEv.webkitCompassHeading === "number") {
        heading = iosEv.webkitCompassHeading;
      } else if (typeof ev.alpha === "number") {
        heading = (360 - ev.alpha) % 360;
      }
      if (heading !== null && !Number.isNaN(heading)) {
        setAngleDeg(((heading % 360) + 360) % 360);
      }
    };

    window.addEventListener("deviceorientation", onOrientation, true);
    return () => {
      window.removeEventListener("deviceorientation", onOrientation, true);
    };
  }, [gyroActive]);

  // Location & weather handlers
  const handleSelectPreset = async (presetId: string) => {
    const preset = CITY_PRESETS.find((c) => c.id === presetId);
    if (!preset) return;
    setSelectedPresetId(presetId);
    setLocationNotice(null);
    const ctx = await buildWeatherContextFromPreset(preset);
    setWeather(ctx);
  };

  const handleUseGps = async () => {
    setLocatingGps(true);
    setLocationNotice(null);
    try {
      const ctx = await buildWeatherContextFromGps();
      setWeather(ctx);
      setSelectedPresetId("");
      setLocationNotice(
        locale === "ko"
          ? `GPS 수신 완료: ${ctx.placeNameKo}`
          : `GPS Locked: ${ctx.placeNameEn}`
      );
    } catch {
      setLocationNotice(
        locale === "ko"
          ? "GPS 권한이 없거나 제한됨 — 아래 도시 프리셋 또는 직접 입력을 사용하세요."
          : "GPS unavailable — pick a city preset or type your neighborhood below."
      );
    } finally {
      setLocatingGps(false);
    }
  };

  const handleApplyCustomPlace = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customPlaceInput.trim()) return;
    setWeather((prev) => buildCustomPlaceContext(customPlaceInput, prev));
    setSelectedPresetId("");
    setCustomPlaceInput("");
  };

  const handleJumpToChannel = async (ch: TimelineChannel) => {
    await ensurePowerOn();
    if (gyroActive) setGyroActive(false);
    setAngleDeg(ch.azimuthDeg);
  };

  const handleNextVariant = () => {
    if (!scan.locked) return;
    const nextSeed = variantCounter + 1;
    setVariantCounter(nextSeed);
    triggerChannelBroadcast(
      scan.nearestChannel,
      nextSeed,
      Boolean(geminiApiKey.trim())
    );
  };

  const handleReplayVoice = () => {
    if (!broadcast || !scan.locked) return;
    if (muted) {
      setMuted(false);
      engineRef.current?.setMuted(false);
    }
    setIsSpeaking(true);
    engineRef.current?.speakBroadcast(
      broadcast.transcript,
      scan.nearestChannel,
      locale,
      () => setIsSpeaking(false)
    );
  };

  const handleDownloadCard = () => {
    if (!broadcast || !scan.locked) return;
    downloadInterceptCard({
      channel: scan.nearestChannel,
      broadcast,
      weather,
      locale,
      discoveredCount: discoveredIds.length,
      totalCount: TIMELINE_CHANNELS.length,
    });
  };

  const activeAccent =
    powered && scan.locked
      ? scan.nearestChannel.accentHex
      : powered && scan.carrierDetected
      ? "#f59e0b"
      : "#10b981";

  const sMeterBars = 20;
  const activeBars = powered ? Math.round(scan.strength * sMeterBars) : 0;
  const dialProgressPct =
    ((dialMhz - DIAL_MIN_MHZ) / DIAL_SPAN_MHZ) * 100;

  const placeDisplay =
    locale === "ko" ? weather.placeNameKo : weather.placeNameEn;
  const weatherDisplay =
    locale === "ko" ? weather.weatherLabelKo : weather.weatherLabelEn;

  return (
    <main className="min-h-screen bg-[#080a0d] text-zinc-100 px-3 py-4 sm:px-6 sm:py-7">
      <div className="mx-auto max-w-6xl space-y-5">
        {/* TOP INDUSTRIAL HARDWARE CHASSIS */}
        <section className="chassis-surface rounded-2xl border border-zinc-800/90 p-4 sm:p-6">
          {/* Top Bezel Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800/80 pb-4">
            <div className="flex items-center gap-3">
              <div
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-zinc-700/80 bg-zinc-950"
                style={{
                  boxShadow: powered
                    ? `0 0 18px ${activeAccent}44`
                    : "none",
                }}
              >
                <Radio
                  className="h-5 w-5 transition-colors"
                  style={{ color: powered ? activeAccent : "#71717a" }}
                />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="font-mono-tech text-base font-bold tracking-[0.18em] text-zinc-100 sm:text-lg">
                    PARALLEL TUNER
                  </h1>
                  <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono-tech text-[10px] font-semibold tracking-wider text-amber-400 border border-amber-500/30">
                    PT-360
                  </span>
                </div>
                <p className="text-xs text-zinc-400">
                  {locale === "ko"
                    ? "360° 평행우주 단파 수신기 · 실시간 위치 & 기상 동기화"
                    : "360° Multiverse Shortwave Receiver · Live Location & Weather Sync"}
                </p>
              </div>
            </div>

            {/* Hardware Control Cluster */}
            <div className="flex flex-wrap items-center gap-2">
              {/* Language Switch */}
              <button
                type="button"
                onClick={() => setLocale((l) => (l === "ko" ? "en" : "ko"))}
                className="hw-btn rounded-lg border border-zinc-700/80 px-2.5 py-1.5 font-mono-tech text-xs font-semibold text-zinc-200 hover:border-amber-500/60"
              >
                {locale === "ko" ? "KO / en" : "ko / EN"}
              </button>

              {/* Optional Gemini AI Synth Drawer Toggle */}
              <button
                type="button"
                onClick={() => setShowAiDrawer((v) => !v)}
                className={`hw-btn flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-mono-tech text-xs font-semibold ${
                  geminiApiKey.trim()
                    ? "border-purple-400/70 text-purple-300"
                    : "border-zinc-700/80 text-zinc-300 hover:border-zinc-500"
                }`}
                title="Optional Gemini API live broadcast generation"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>AI</span>
              </button>

              {/* Mute Button */}
              <button
                type="button"
                onClick={() => {
                  const next = !muted;
                  setMuted(next);
                  engineRef.current?.setMuted(next);
                }}
                className="hw-btn flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-700/80 text-zinc-200 hover:border-zinc-500"
                aria-label="Toggle Mute"
              >
                {muted ? (
                  <VolumeX className="h-4 w-4 text-red-400" />
                ) : (
                  <Volume2 className="h-4 w-4 text-emerald-400" />
                )}
              </button>

              {/* Volume Slider */}
              <div className="hidden items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-950/70 px-2.5 py-1.5 sm:flex">
                <span className="font-mono-tech text-[10px] text-zinc-500">
                  VOL
                </span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={volume}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setVolume(v);
                    engineRef.current?.setVolume(v);
                  }}
                  className="tuner-slider w-20"
                />
              </div>

              {/* Main Power Switch */}
              <button
                type="button"
                onClick={handleTogglePower}
                className={`flex items-center gap-2 rounded-lg border px-3.5 py-1.5 font-mono-tech text-xs font-bold tracking-wider transition-all ${
                  powered
                    ? "border-amber-400/80 bg-amber-500/20 text-amber-300 shadow-[0_0_20px_rgba(245,158,11,0.3)]"
                    : "border-emerald-500/60 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25"
                }`}
              >
                <Power className="h-3.5 w-3.5" />
                <span>
                  {powered
                    ? locale === "ko"
                      ? "수신 중 (ON)"
                      : "POWER ON"
                    : locale === "ko"
                    ? "라디오 켜기"
                    : "POWER ON"}
                </span>
              </button>
            </div>
          </div>

          {/* Optional Gemini Key Drawer */}
          {showAiDrawer && (
            <div className="mt-3 flex flex-col gap-2 rounded-xl border border-purple-500/30 bg-purple-950/20 p-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2 text-xs text-purple-200">
                <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-purple-400" />
                <div>
                  <p className="font-semibold">
                    {locale === "ko"
                      ? "선택 사항: Gemini API 키 (무한 실시간 평행우주 방송 생성)"
                      : "Optional: Gemini API Key (Infinite live multiverse broadcasts)"}
                  </p>
                  <p className="text-[11px] text-purple-300/75">
                    {locale === "ko"
                      ? "키를 입력하지 않아도 5개 평행우주 채널과 위치·날씨 연동 대본이 100% 완벽하게 동작합니다."
                      : "Works 100% offline/keyless out of the box. Key stays in memory only."}
                  </p>
                </div>
              </div>
              <input
                type="password"
                value={geminiApiKey}
                onChange={(e) => setGeminiApiKey(e.target.value)}
                placeholder="AIzaSy..."
                className="w-full rounded-lg border border-purple-500/40 bg-zinc-950 px-3 py-1.5 font-mono-tech text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-purple-400 focus:outline-none sm:w-64"
              />
            </div>
          )}

          {/* Location + Live Weather Sync Strip */}
          <div className="mt-4 rounded-xl border border-zinc-800/90 bg-zinc-950/75 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 font-medium text-emerald-300">
                  <MapPin className="h-3.5 w-3.5" />
                  {placeDisplay}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-md border border-zinc-700/80 bg-zinc-900 px-2.5 py-1 font-mono-tech text-zinc-200">
                  <Thermometer className="h-3.5 w-3.5 text-amber-400" />
                  {weatherDisplay} · {weather.temperatureC.toFixed(1)}°C
                </span>
                <span className="rounded-md border border-zinc-800 bg-zinc-900/70 px-2.5 py-1 font-mono-tech text-zinc-400">
                  {clockText}
                </span>
              </div>

              <button
                type="button"
                onClick={handleUseGps}
                disabled={locatingGps}
                className="hw-btn inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 px-2.5 py-1 text-xs font-medium text-zinc-200 hover:border-emerald-500/60 disabled:opacity-50"
              >
                <Navigation className="h-3.5 w-3.5 text-emerald-400" />
                {locatingGps
                  ? locale === "ko"
                    ? "GPS 탐색 중..."
                    : "Locating..."
                  : locale === "ko"
                  ? "내 GPS 위치 동기화"
                  : "Sync My GPS"}
              </button>
            </div>

            {/* Instant City Presets + Custom Neighborhood Input */}
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {CITY_PRESETS.map((city) => {
                  const active = selectedPresetId === city.id;
                  return (
                    <button
                      key={city.id}
                      type="button"
                      onClick={() => handleSelectPreset(city.id)}
                      className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                        active
                          ? "bg-amber-500/20 text-amber-300 border border-amber-500/50"
                          : "bg-zinc-900/90 text-zinc-400 border border-zinc-800 hover:border-zinc-600 hover:text-zinc-200"
                      }`}
                    >
                      {locale === "ko" ? city.shortKo : city.shortEn}
                    </button>
                  );
                })}
              </div>

              <form
                onSubmit={handleApplyCustomPlace}
                className="flex items-center gap-1.5"
              >
                <input
                  type="text"
                  value={customPlaceInput}
                  onChange={(e) => setCustomPlaceInput(e.target.value)}
                  placeholder={
                    locale === "ko"
                      ? "직접 동네명 입력 (예: 성수동)"
                      : "Custom place (e.g. Brooklyn)"
                  }
                  className="w-44 rounded-md border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500/60 focus:outline-none sm:w-52"
                />
                <button
                  type="submit"
                  className="rounded-md border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-xs font-medium text-zinc-200 hover:border-amber-500/60"
                >
                  {locale === "ko" ? "적용" : "Set"}
                </button>
              </form>
            </div>

            {locationNotice && (
              <p className="mt-2 font-mono-tech text-[11px] text-amber-300/90">
                {locationNotice}
              </p>
            )}
          </div>

          {/* MAIN RECEIVER DECK: LEFT = CRT + SUBTITLE MONITOR, RIGHT = 360° ROTARY DIAL */}
          <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* LEFT COLUMN (7 cols): CRT FREQUENCY WINDOW + OSCILLOSCOPE + S-METER + TRANSCRIPT */}
            <div className="space-y-4 lg:col-span-7">
              {/* Recessed CRT Screen */}
              <div className="crt-screen rounded-2xl border border-zinc-800 p-4 sm:p-5">
                {/* Top CRT Status Row */}
                <div className="flex flex-wrap items-center justify-between gap-2 font-mono-tech text-[11px]">
                  <div className="flex items-center gap-2">
                    <span
                      className={`h-2 w-2 rounded-full ${
                        !powered
                          ? "bg-zinc-600"
                          : scan.locked
                          ? "animate-pulse"
                          : scan.carrierDetected
                          ? "bg-amber-400 animate-ping"
                          : "bg-emerald-400"
                      }`}
                      style={
                        powered && scan.locked
                          ? { backgroundColor: activeAccent }
                          : undefined
                      }
                    />
                    <span className="tracking-widest text-zinc-400">
                      {!powered
                        ? "STANDBY // PRESS POWER OR TURN DIAL"
                        : scan.locked
                        ? `SIGNAL LOCKED // ${scan.nearestChannel.callSign}`
                        : scan.carrierDetected
                        ? "CARRIER WHISTLE DETECTED // FINE-TUNE!"
                        : "SCANNING SHORTWAVE STATIC..."}
                    </span>
                  </div>
                  <span className="text-zinc-500">
                    AZM {Math.round(angleDeg).toString().padStart(3, "0")}°
                  </span>
                </div>

                {/* Main Glowing Frequency Readout */}
                <div className="mt-3 flex flex-wrap items-baseline justify-between gap-3">
                  <div>
                    <div
                      className="font-mono-tech text-4xl font-bold tracking-tight transition-colors sm:text-5xl"
                      style={{
                        color: powered ? activeAccent : "#3f3f46",
                        textShadow: powered
                          ? `0 0 24px ${activeAccent}66`
                          : "none",
                      }}
                    >
                      {powered && scan.locked
                        ? scan.nearestChannel.displayFreq
                        : `${dialMhz.toFixed(2)} MHz`}
                    </div>
                    <div className="mt-1 font-mono-tech text-xs text-zinc-400">
                      {powered && scan.locked ? (
                        <span>
                          {scan.nearestChannel.codeName} ·{" "}
                          {locale === "ko"
                            ? scan.nearestChannel.titleKo
                            : scan.nearestChannel.titleEn}
                        </span>
                      ) : (
                        <span>
                          {locale === "ko"
                            ? "다이얼을 천천히 돌려 숨겨진 평행우주 주파수(5개)를 포착하세요"
                            : "Turn the 360° dial slowly to intercept 5 hidden multiverse signals"}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Year / Lock Badge */}
                  {powered && scan.locked && (
                    <div
                      className="rounded-lg border px-3 py-1.5 text-right font-mono-tech"
                      style={{
                        borderColor: `${activeAccent}88`,
                        backgroundColor: `${activeAccent}18`,
                        color: activeAccent,
                      }}
                    >
                      <div className="text-[10px] tracking-widest opacity-80">
                        TIMELINE
                      </div>
                      <div className="text-lg font-bold leading-tight">
                        {scan.nearestChannel.yearLabel}
                      </div>
                    </div>
                  )}
                </div>

                {/* Real-Time Oscilloscope Canvas */}
                <div className="mt-4 overflow-hidden rounded-xl border border-zinc-800/90 bg-black/70">
                  <canvas
                    ref={canvasRef}
                    width={640}
                    height={104}
                    className="h-24 w-full sm:h-28"
                  />
                </div>

                {/* S-METER Signal Strength LED Bar */}
                <div className="mt-3.5">
                  <div className="mb-1.5 flex items-center justify-between font-mono-tech text-[10px] tracking-wider text-zinc-400">
                    <span className="flex items-center gap-1.5">
                      <Waves className="h-3 w-3 text-amber-400" />
                      S-METER SIGNAL STRENGTH
                    </span>
                    <span style={{ color: powered ? activeAccent : "#71717a" }}>
                      {powered ? `${Math.round(scan.strength * 100)}%` : "0%"}
                    </span>
                  </div>
                  <div className="grid grid-cols-20 gap-1">
                    {Array.from({ length: sMeterBars }).map((_, idx) => {
                      const lit = idx < activeBars;
                      const barColor =
                        idx < 10
                          ? "#10b981"
                          : idx < 16
                          ? "#f59e0b"
                          : scan.locked
                          ? activeAccent
                          : "#ef4444";
                      return (
                        <div
                          key={idx}
                          className="h-2.5 rounded-[2px] transition-all duration-75"
                          style={{
                            backgroundColor: lit ? barColor : "#181c23",
                            boxShadow: lit ? `0 0 8px ${barColor}99` : "none",
                          }}
                        />
                      );
                    })}
                  </div>
                </div>

                {/* Analog Linear Frequency Scale */}
                <div className="mt-4">
                  <div className="relative h-7 rounded-md border border-zinc-800/90 bg-zinc-950/90 px-2">
                    {/* Discovered channel blips on linear scale */}
                    {TIMELINE_CHANNELS.map((ch) => {
                      const isFound = discoveredIds.includes(ch.id);
                      if (!isFound) return null;
                      const pct =
                        ((ch.dialMhz - DIAL_MIN_MHZ) / DIAL_SPAN_MHZ) * 100;
                      return (
                        <div
                          key={ch.id}
                          className="absolute top-1/2 h-3 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full"
                          style={{
                            left: `${pct}%`,
                            backgroundColor: ch.accentHex,
                            boxShadow: `0 0 8px ${ch.accentHex}`,
                          }}
                          title={`${ch.displayFreq} (${ch.dialMhz} MHz)`}
                        />
                      );
                    })}

                    {/* Current Tuning Needle */}
                    <div
                      className="absolute top-0 bottom-0 w-0.5 -translate-x-1/2 transition-all duration-75"
                      style={{
                        left: `${dialProgressPct}%`,
                        backgroundColor: powered ? activeAccent : "#a1a1aa",
                        boxShadow: powered
                          ? `0 0 10px ${activeAccent}`
                          : "none",
                      }}
                    />

                    {/* Scale labels */}
                    <div className="flex h-full items-center justify-between font-mono-tech text-[10px] text-zinc-600 select-none">
                      <span>87.5</span>
                      <span>92.5</span>
                      <span>97.5</span>
                      <span>102.5</span>
                      <span>108.0</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* LIVE TYPEWRITER TRANSCRIPT MONITOR */}
              <div className="rounded-2xl border border-zinc-800/90 bg-zinc-950/90 p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/80 pb-3">
                  <div className="flex items-center gap-2 font-mono-tech text-xs font-semibold tracking-wider text-zinc-300">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{
                        backgroundColor:
                          powered && scan.locked ? activeAccent : "#52525b",
                      }}
                    />
                    {locale === "ko" ? "수신 자막 모니터" : "INTERCEPT MONITOR"}
                    {isSpeaking && (
                      <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] text-emerald-300 border border-emerald-500/30">
                        VOICE ON AIR
                      </span>
                    )}
                    {loadingBroadcast && (
                      <span className="rounded bg-purple-500/15 px-1.5 py-0.5 text-[10px] text-purple-300 border border-purple-500/30">
                        GEMINI SYNTH...
                      </span>
                    )}
                  </div>

                  {/* Transcript Action Buttons */}
                  {powered && scan.locked && broadcast && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleReplayVoice}
                        className="hw-btn inline-flex items-center gap-1 rounded-lg border border-zinc-700 px-2.5 py-1 text-[11px] font-medium text-zinc-200 hover:border-emerald-500/60"
                      >
                        <Volume2 className="h-3.5 w-3.5 text-emerald-400" />
                        {locale === "ko" ? "음성 재생" : "Replay"}
                      </button>
                      <button
                        type="button"
                        onClick={handleNextVariant}
                        className="hw-btn inline-flex items-center gap-1 rounded-lg border border-zinc-700 px-2.5 py-1 text-[11px] font-medium text-zinc-200 hover:border-amber-500/60"
                      >
                        <RefreshCw className="h-3.5 w-3.5 text-amber-400" />
                        {locale === "ko" ? "다른 무전" : "Next TX"}
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadCard}
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-500/60 bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/25"
                      >
                        <Download className="h-3.5 w-3.5" />
                        {locale === "ko" ? "감청 카드 PNG" : "Save PNG Card"}
                      </button>
                    </div>
                  )}
                </div>

                {/* Transcript Content */}
                <div className="mt-3 min-h-[138px]">
                  {!powered ? (
                    <div className="flex h-full flex-col items-center justify-center py-6 text-center">
                      <p className="font-mono-tech text-xs text-zinc-400">
                        {locale === "ko"
                          ? "[ 수신기 대기 중 ] 우측 상단 '라디오 켜기'를 누르거나 360° 다이얼을 돌려 시작하세요."
                          : "[ RECEIVER STANDBY ] Press POWER ON or spin the 360° dial to begin."}
                      </p>
                    </div>
                  ) : scan.locked && broadcast ? (
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h2
                          className="text-sm font-bold sm:text-base"
                          style={{ color: scan.nearestChannel.accentHex }}
                        >
                          {broadcast.headline}
                        </h2>
                        <span className="font-mono-tech text-[11px] text-zinc-500">
                          {broadcast.djTag}
                        </span>
                      </div>
                      <p className="text-sm leading-relaxed text-zinc-200 sm:text-[15px]">
                        {broadcast.transcript.slice(0, typedLength)}
                        {typedLength < broadcast.transcript.length && (
                          <span
                            className="typewriter-cursor ml-0.5 inline-block h-4 w-2 align-middle"
                            style={{
                              backgroundColor: scan.nearestChannel.accentHex,
                            }}
                          />
                        )}
                      </p>
                    </div>
                  ) : (
                    <div className="flex flex-col justify-center py-5 font-mono-tech text-xs text-zinc-500 space-y-1.5">
                      <p className="text-zinc-400">
                        {scan.carrierDetected
                          ? locale === "ko"
                            ? "⚡ 미약한 반송파 휘슬(삐이이~)이 포착되었습니다! 피치가 낮아지는 방향으로 천천히 미세 조정하세요..."
                            : "⚡ Heterodyne carrier whistle detected! Fine-tune slowly as the pitch drops to zero-beat..."
                          : locale === "ko"
                          ? "··· 치지직 ··· 백색 잡음만 수신 중입니다. 360° 다이얼이나 화살표 키(←/→)로 평행우주 주파수를 탐색하세요."
                          : "··· kshhhh ··· Pure static. Spin the 360° dial or use arrow keys (←/→) to hunt hidden signals."}
                      </p>
                      <p className="text-[11px] text-zinc-600">
                        {locale === "ko"
                          ? "팁: Shift + 화살표 키 또는 다이얼 아래 ±0.05 버튼으로 초정밀 히든 주파수(107.77 FM)를 쉽게 잡을 수 있습니다."
                          : "Tip: Hold Shift + Arrow keys or use the ±0.05 micro-buttons to lock onto the razor-thin 107.77 FM hidden carrier."}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN (5 cols): 360° INTERACTIVE ROTARY DIAL & COMPASS RING */}
            <div className="flex flex-col justify-between rounded-2xl border border-zinc-800/90 bg-zinc-950/70 p-4 sm:p-5 lg:col-span-5">
              <div className="flex items-center justify-between">
                <span className="font-mono-tech text-[11px] font-semibold tracking-widest text-zinc-400">
                  360° ANALOG TUNING DIAL
                </span>
                <button
                  type="button"
                  onClick={handleToggleGyro}
                  className={`hw-btn inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                    gyroActive
                      ? "border-cyan-400/80 text-cyan-300 shadow-[0_0_14px_rgba(34,211,238,0.28)]"
                      : "border-zinc-700 text-zinc-300 hover:border-cyan-500/60"
                  }`}
                >
                  <Compass
                    className={`h-3.5 w-3.5 ${
                      gyroActive ? "animate-spin text-cyan-400" : "text-zinc-400"
                    }`}
                  />
                  <span>
                    {gyroActive
                      ? locale === "ko"
                        ? "자이로 나침반 활성"
                        : "Gyro Compass ON"
                      : locale === "ko"
                      ? "360° 자이로 나침반 켜기"
                      : "Enable 360° Gyro"}
                  </span>
                </button>
              </div>

              {gyroError && (
                <p className="mt-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-200">
                  {gyroError}
                </p>
              )}

              {/* Circular 360° Compass Ring + Rotary Knob */}
              <div className="my-5 flex items-center justify-center">
                <div
                  ref={dialRef}
                  onPointerDown={handleDialPointerDown}
                  onPointerMove={handleDialPointerMove}
                  onPointerUp={handleDialPointerUp}
                  onPointerCancel={handleDialPointerUp}
                  onWheel={handleDialWheel}
                  className="relative flex h-64 w-64 cursor-grab touch-none select-none items-center justify-center rounded-full border border-zinc-800 bg-[#0a0d11] active:cursor-grabbing sm:h-72 sm:w-72"
                  style={{
                    boxShadow:
                      powered && scan.locked
                        ? `0 0 40px ${activeAccent}22, inset 0 0 24px rgba(0,0,0,0.85)`
                        : "inset 0 0 24px rgba(0,0,0,0.85)",
                  }}
                >
                  {/* Compass Cardinal Labels */}
                  <span className="pointer-events-none absolute top-2 font-mono-tech text-[10px] font-bold text-zinc-500">
                    N · 87.5
                  </span>
                  <span className="pointer-events-none absolute right-2.5 font-mono-tech text-[10px] font-bold text-zinc-600">
                    E
                  </span>
                  <span className="pointer-events-none absolute bottom-2 font-mono-tech text-[10px] font-bold text-zinc-600">
                    S · 97.8
                  </span>
                  <span className="pointer-events-none absolute left-2.5 font-mono-tech text-[10px] font-bold text-zinc-600">
                    W
                  </span>

                  {/* 36 outer tick marks */}
                  {Array.from({ length: 36 }).map((_, idx) => {
                    const deg = idx * 10;
                    const isMajor = idx % 3 === 0;
                    return (
                      <div
                        key={idx}
                        className="pointer-events-none absolute inset-0"
                        style={{ transform: `rotate(${deg}deg)` }}
                      >
                        <div
                          className={`mx-auto mt-5 rounded-full ${
                            isMajor
                              ? "h-2.5 w-0.5 bg-zinc-500"
                              : "h-1.5 w-[1px] bg-zinc-700"
                          }`}
                        />
                      </div>
                    );
                  })}

                  {/* Discovered Channel Ring Blips */}
                  {TIMELINE_CHANNELS.map((ch) => {
                    const found = discoveredIds.includes(ch.id);
                    if (!found) return null;
                    return (
                      <div
                        key={ch.id}
                        className="pointer-events-none absolute inset-0"
                        style={{ transform: `rotate(${ch.azimuthDeg}deg)` }}
                      >
                        <div
                          className="mx-auto mt-4 h-2.5 w-2.5 rounded-full"
                          style={{
                            backgroundColor: ch.accentHex,
                            boxShadow: `0 0 10px ${ch.accentHex}`,
                          }}
                        />
                      </div>
                    );
                  })}

                  {/* Machined Tactile Rotary Knob */}
                  <div
                    className="rotary-knob relative flex h-44 w-44 items-center justify-center rounded-full border border-zinc-700/80 sm:h-48 sm:w-48"
                    style={{ transform: `rotate(${angleDeg}deg)` }}
                  >
                    {/* Glowing Pointer Notch */}
                    <div
                      className="absolute top-3 h-7 w-1.5 rounded-full transition-colors"
                      style={{
                        backgroundColor: powered ? activeAccent : "#71717a",
                        boxShadow: powered
                          ? `0 0 14px ${activeAccent}`
                          : "none",
                      }}
                    />

                    {/* Subtle Finger Dimple */}
                    <div className="absolute top-12 h-5 w-5 rounded-full border border-zinc-700/70 bg-zinc-950/70 shadow-inner" />
                  </div>

                  {/* Center Non-Rotating Readout Cap */}
                  <div className="pointer-events-none absolute flex h-20 w-20 flex-col items-center justify-center rounded-full border border-zinc-800 bg-zinc-950/95 text-center shadow-lg">
                    <span
                      className="font-mono-tech text-sm font-bold"
                      style={{ color: powered ? activeAccent : "#a1a1aa" }}
                    >
                      {dialMhz.toFixed(2)}
                    </span>
                    <span className="font-mono-tech text-[9px] tracking-widest text-zinc-500">
                      MHz
                    </span>
                  </div>
                </div>
              </div>

              {/* Micro-Step Fine-Tuning Controls + Speaker Grille */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      ensurePowerOn().catch(() => {});
                      nudgeMhz(-0.2);
                    }}
                    className="hw-btn flex-1 rounded-lg border border-zinc-700/80 py-1.5 font-mono-tech text-xs text-zinc-300 hover:border-amber-500/60"
                  >
                    -0.20
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      ensurePowerOn().catch(() => {});
                      nudgeMhz(-0.05);
                    }}
                    className="hw-btn flex flex-1 items-center justify-center gap-0.5 rounded-lg border border-zinc-700/80 py-1.5 font-mono-tech text-xs text-zinc-200 hover:border-amber-500/60"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    0.05
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      ensurePowerOn().catch(() => {});
                      nudgeMhz(0.05);
                    }}
                    className="hw-btn flex flex-1 items-center justify-center gap-0.5 rounded-lg border border-zinc-700/80 py-1.5 font-mono-tech text-xs text-zinc-200 hover:border-amber-500/60"
                  >
                    0.05
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      ensurePowerOn().catch(() => {});
                      nudgeMhz(0.2);
                    }}
                    className="hw-btn flex-1 rounded-lg border border-zinc-700/80 py-1.5 font-mono-tech text-xs text-zinc-300 hover:border-amber-500/60"
                  >
                    +0.20
                  </button>
                </div>

                <div className="speaker-grille h-7 w-full rounded-lg border border-zinc-800/80 bg-zinc-900/70" />
              </div>
            </div>
          </div>
        </section>

        {/* NEWLY UNLOCKED TOAST BANNER */}
        {newlyUnlocked && (
          <div
            className="flex items-center justify-between gap-3 rounded-xl border px-4 py-3 font-mono-tech text-xs shadow-lg"
            style={{
              borderColor: `${newlyUnlocked.accentHex}88`,
              backgroundColor: `${newlyUnlocked.accentHex}18`,
              color: newlyUnlocked.accentHex,
            }}
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                {locale === "ko"
                  ? `새 평행우주 채널 발굴! [${newlyUnlocked.displayFreq}] ${newlyUnlocked.titleKo}`
                  : `NEW TIMELINE INTERCEPTED! [${newlyUnlocked.displayFreq}] ${newlyUnlocked.titleEn}`}
              </span>
            </div>
            <span className="font-bold">
              {discoveredIds.length} / {TIMELINE_CHANNELS.length}
            </span>
          </div>
        )}

        {/* MULTIVERSE DISCOVERY ARCHIVE (0/5 -> 5/5) */}
        <section className="chassis-surface rounded-2xl border border-zinc-800/90 p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-zinc-800/80">
            <div>
              <h2 className="font-mono-tech text-sm font-bold tracking-wider text-zinc-100">
                {locale === "ko"
                  ? `평행우주 주파수 발굴 도감 (${discoveredIds.length} / ${TIMELINE_CHANNELS.length})`
                  : `MULTIVERSE SIGNAL ARCHIVE (${discoveredIds.length} / ${TIMELINE_CHANNELS.length})`}
              </h2>
              <p className="mt-0.5 text-xs text-zinc-400">
                {discoveredIds.length === TIMELINE_CHANNELS.length
                  ? locale === "ko"
                    ? "🎉 모든 평행우주 단파(5/5)를 완전히 해독했습니다! 원하는 채널을 클릭해 즉시 재수신하세요."
                    : "🎉 All 5 multiverse signals intercepted! Click any timeline below to recall it instantly."
                  : locale === "ko"
                  ? "아직 미발굴된 주파수는 힌트를 보고 다이얼을 돌려 직접 찾아내세요. 찾은 채널은 클릭 한 번으로 재수신할 수 있습니다."
                  : "Use the band hints to hunt undiscovered signals. Unlocked channels become 1-click recall presets."}
              </p>
            </div>

            {discoveredIds.length > 0 && (
              <button
                type="button"
                onClick={() => setDiscoveredIds([])}
                className="hw-btn inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 px-2.5 py-1.5 font-mono-tech text-[11px] text-zinc-400 hover:border-red-500/50 hover:text-red-300"
              >
                <RotateCcw className="h-3 w-3" />
                {locale === "ko" ? "도감 초기화" : "Reset Archive"}
              </button>
            )}
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {TIMELINE_CHANNELS.map((ch) => {
              const unlocked = discoveredIds.includes(ch.id);
              const isCurrent = powered && scan.locked && scan.nearestChannel.id === ch.id;

              return (
                <button
                  key={ch.id}
                  type="button"
                  disabled={!unlocked}
                  onClick={() => unlocked && handleJumpToChannel(ch)}
                  className={`group flex flex-col justify-between rounded-xl border p-3.5 text-left transition-all ${
                    unlocked
                      ? "cursor-pointer bg-zinc-950/90 hover:-translate-y-0.5"
                      : "cursor-default border-zinc-800/80 bg-zinc-950/40 opacity-85"
                  }`}
                  style={
                    unlocked
                      ? {
                          borderColor: isCurrent
                            ? ch.accentHex
                            : `${ch.accentHex}44`,
                          boxShadow: isCurrent
                            ? `0 0 20px ${ch.accentGlow}`
                            : "none",
                        }
                      : undefined
                  }
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 font-mono-tech text-[10px]">
                      <span
                        className="font-bold tracking-wider"
                        style={{
                          color: unlocked ? ch.accentHex : "#71717a",
                        }}
                      >
                        {unlocked ? ch.displayFreq : "??? . ?? FM"}
                      </span>
                      {unlocked ? (
                        <CheckCircle2
                          className="h-3.5 w-3.5"
                          style={{ color: ch.accentHex }}
                        />
                      ) : (
                        <Lock className="h-3.5 w-3.5 text-zinc-600" />
                      )}
                    </div>

                    <h3 className="mt-2 text-xs font-bold text-zinc-100">
                      {unlocked
                        ? locale === "ko"
                          ? ch.titleKo
                          : ch.titleEn
                        : ch.isHidden
                        ? locale === "ko"
                          ? "초정밀 히든 주파수"
                          : "Ultra-Narrow Hidden Carrier"
                        : locale === "ko"
                        ? "미발굴 평행우주 신호"
                        : "Undiscovered Signal"}
                    </h3>

                    <p className="mt-1.5 text-[11px] leading-snug text-zinc-400">
                      {unlocked
                        ? locale === "ko"
                          ? ch.subtitleKo
                          : ch.subtitleEn
                        : locale === "ko"
                        ? ch.signalHintKo
                        : ch.signalHintEn}
                    </p>
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-zinc-800/70 pt-2 font-mono-tech text-[10px]">
                    <span className="text-zinc-500">
                      {unlocked ? `DIAL ${ch.dialMhz.toFixed(2)} MHz` : "LOCKED"}
                    </span>
                    <span
                      style={{
                        color: unlocked ? ch.accentHex : "#52525b",
                      }}
                    >
                      {unlocked
                        ? isCurrent
                          ? "ON AIR"
                          : locale === "ko"
                          ? "재수신 →"
                          : "TUNE →"
                        : ch.yearLabel}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </main>
  );
}
