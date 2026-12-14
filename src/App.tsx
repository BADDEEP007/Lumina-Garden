import { useCallback, useEffect, useRef, useState } from 'react';
import { Leaf, Snowflake, Sun, Volume2, VolumeX, Wind } from 'lucide-react';
import { ChimeSynth } from './audio/chimeSynth';
import { IceCubeCredit } from './components/IceCubeCredit';
import { LuminaGardenEngine } from './garden/engine';
import type { GamePhase, SeasonKey } from './garden/types';

const ESSENCE_STORAGE_KEY = 'lumina_garden_essence';
const ESSENCE_PER_SEASON = 600;
const SEASON_ORDER: SeasonKey[] = ['summer', 'winter', 'autumn', 'windy'];

const SEASON_META: Record<
  SeasonKey,
  { label: string; whisper: string; accentClass: string }
> = {
  summer: {
    label: 'Summer',
    whisper: 'Warm fireflies gather above the garden bed',
    accentClass: 'text-cyan-200',
  },
  winter: {
    label: 'Winter',
    whisper: 'Quiet frost crystals drift across the night sky',
    accentClass: 'text-sky-200',
  },
  autumn: {
    label: 'Autumn',
    whisper: 'Amber leaves wander through the twilight air',
    accentClass: 'text-amber-200',
  },
  windy: {
    label: 'Windy',
    whisper: 'Night breezes carry luminous rain across the blooms',
    accentClass: 'text-emerald-200',
  },
};

function getSeasonForEssence(essence: number): SeasonKey {
  const index = Math.floor(essence / ESSENCE_PER_SEASON) % SEASON_ORDER.length;
  return SEASON_ORDER[index];
}

function getNextSeason(season: SeasonKey): SeasonKey {
  const idx = SEASON_ORDER.indexOf(season);
  return SEASON_ORDER[(idx + 1) % SEASON_ORDER.length];
}

function loadSavedEssence(): number {
  try {
    const raw = window.localStorage.getItem(ESSENCE_STORAGE_KEY);
    if (!raw) return 0;
    const parsed = Number.parseInt(raw, 10);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

function saveEssence(value: number): void {
  try {
    window.localStorage.setItem(ESSENCE_STORAGE_KEY, String(value));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

function SeasonIcon({ season }: { season: SeasonKey }) {
  const iconClass = 'h-3.5 w-3.5 shrink-0';
  switch (season) {
    case 'summer':
      return <Sun className={`${iconClass} text-cyan-200`} strokeWidth={1.8} />;
    case 'winter':
      return <Snowflake className={`${iconClass} text-sky-200`} strokeWidth={1.8} />;
    case 'autumn':
      return <Leaf className={`${iconClass} text-amber-200`} strokeWidth={1.8} />;
    case 'windy':
      return <Wind className={`${iconClass} text-emerald-200`} strokeWidth={1.8} />;
  }
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<LuminaGardenEngine | null>(null);
  const synthRef = useRef<ChimeSynth | null>(null);
  const seasonBannerTimerRef = useRef<number | null>(null);

  const [essence, setEssence] = useState<number>(() => loadSavedEssence());
  const [gamePhase, setGamePhase] = useState<GamePhase>('TITLE');
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [scorePulse, setScorePulse] = useState<boolean>(false);
  const [seasonBanner, setSeasonBanner] = useState<SeasonKey | null>(null);

  const currentSeason = getSeasonForEssence(essence);
  const nextSeason = getNextSeason(currentSeason);
  const seasonProgress = essence % ESSENCE_PER_SEASON;
  const previousSeasonRef = useRef<SeasonKey>(currentSeason);

  if (!synthRef.current) {
    synthRef.current = new ChimeSynth();
  }

  useEffect(() => {
    saveEssence(essence);
  }, [essence]);

  const ensureAudioUnlocked = useCallback(async () => {
    if (!synthRef.current) return false;
    return synthRef.current.unlock();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const initialEssence = loadSavedEssence();
    const initialSeason = getSeasonForEssence(initialEssence);

    const engine = new LuminaGardenEngine(
      canvas,
      {
        onDropCatch: (isGolden) => {
          synthRef.current?.playDropChime(isGolden);
        },
        onHarvest: (gain) => {
          synthRef.current?.playHarvestChord();
          setEssence((prev) => prev + gain);
          setScorePulse(true);
          window.setTimeout(() => setScorePulse(false), 320);
        },
        onFirstInteract: () => {
          void synthRef.current?.unlock();
        },
      },
      'TITLE',
      initialSeason
    );

    engineRef.current = engine;
    engine.start();

    const handleResize = () => {
      engine.resize();
    };

    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      engine.stop();
      engineRef.current = null;
    };
  }, []);

  // Sync game phase to canvas engine
  useEffect(() => {
    engineRef.current?.setPhase(gamePhase);
  }, [gamePhase]);

  // Sync season changes to canvas engine, chimes, and temporary banner
  useEffect(() => {
    engineRef.current?.setSeason(currentSeason);

    if (previousSeasonRef.current !== currentSeason) {
      previousSeasonRef.current = currentSeason;
      if (gamePhase === 'PLAYING') {
        synthRef.current?.playSeasonShiftChime();
        setSeasonBanner(currentSeason);
        if (seasonBannerTimerRef.current !== null) {
          window.clearTimeout(seasonBannerTimerRef.current);
        }
        seasonBannerTimerRef.current = window.setTimeout(() => {
          setSeasonBanner(null);
        }, 2600);
      }
    }
  }, [currentSeason, gamePhase]);

  useEffect(() => {
    return () => {
      if (seasonBannerTimerRef.current !== null) {
        window.clearTimeout(seasonBannerTimerRef.current);
      }
    };
  }, []);

  const handleStartGame = async () => {
    const unlocked = await ensureAudioUnlocked();
    setGamePhase('PLAYING');
    if (unlocked && !isMuted) {
      synthRef.current?.playStartChime();
    }
  };

  const handleToggleSound = async () => {
    const synth = synthRef.current;
    if (!synth) return;

    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    synth.setMuted(nextMuted);

    if (!nextMuted) {
      const unlocked = await synth.unlock();
      if (unlocked) {
        synth.playDropChime(false);
      }
    }
  };

  const handleIceChime = async () => {
    const synth = synthRef.current;
    if (!synth) return;
    if (!isMuted) {
      await synth.unlock();
      synth.playIceChime();
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    engineRef.current?.handlePointerMove(e.clientX - rect.left, e.clientY - rect.top);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    void ensureAudioUnlocked();
    const rect = e.currentTarget.getBoundingClientRect();
    engineRef.current?.handlePointerDown(e.clientX - rect.left, e.clientY - rect.top);
  };

  return (
    <main className="relative h-dvh w-screen overflow-hidden bg-[#0b1021] select-none">
      {/* Full-viewport interactive garden canvas */}
      <canvas
        ref={canvasRef}
        onPointerMove={handlePointerMove}
        onPointerDown={handlePointerDown}
        aria-label="Lumina Garden interactive canvas"
        className={`block h-full w-full touch-none ${
          gamePhase === 'PLAYING' ? 'cursor-crosshair' : 'cursor-default'
        }`}
      />

      {/* Minimal HUD & Title Overlay */}
      <div className="pointer-events-none absolute inset-0">
        {/* 1. Top-Left: Essence Score & Active Season */}
        {gamePhase === 'PLAYING' && (
          <div className="absolute top-5 left-6 sm:top-6 sm:left-8">
            <div className="flex flex-col">
              <span className="text-xs font-medium tracking-[0.06em] text-slate-300/80">
                Essence
              </span>
              <span
                className={`font-display mt-0.5 text-3xl sm:text-4xl font-medium tracking-tight tabular-nums text-cyan-50 transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] drop-shadow-[0_2px_12px_rgba(34,211,238,0.28)] ${
                  scorePulse ? 'scale-105 text-cyan-200' : 'scale-100'
                }`}
              >
                {essence.toLocaleString()}
              </span>
              <div className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-300/85">
                <SeasonIcon season={currentSeason} />
                <span className={`font-medium ${SEASON_META[currentSeason].accentClass}`}>
                  {SEASON_META[currentSeason].label}
                </span>
                <span aria-hidden="true" className="text-slate-500">
                  ·
                </span>
                <span className="tabular-nums text-slate-300/75">
                  {seasonProgress}/{ESSENCE_PER_SEASON} to {SEASON_META[nextSeason].label}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* 2. Top-Right: Mute / Unmute Sound */}
        <div className="absolute top-5 right-6 sm:top-6 sm:right-8">
          <button
            type="button"
            onClick={handleToggleSound}
            aria-label={isMuted ? 'Unmute wind chimes' : 'Mute wind chimes'}
            aria-pressed={isMuted}
            title={isMuted ? 'Unmute sound' : 'Mute sound'}
            className="pointer-events-auto flex h-11 w-11 items-center justify-center rounded-full border border-slate-200/15 bg-slate-900/40 text-slate-200 backdrop-blur-sm transition-transform duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] hover:border-cyan-300/40 hover:text-cyan-100 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300/80"
          >
            {isMuted ? (
              <VolumeX className="h-5 w-5 text-slate-400" strokeWidth={1.75} />
            ) : (
              <Volume2 className="h-5 w-5 text-cyan-200" strokeWidth={1.75} />
            )}
          </button>
        </div>

        {/* Title Screen Overlay */}
        {gamePhase === 'TITLE' && (
          <div className="absolute inset-0 flex items-center justify-center px-6">
            <div className="flex max-w-md flex-col items-center text-center">
              <h1 className="font-display text-4xl sm:text-5xl font-medium tracking-tight text-balance text-cyan-50 drop-shadow-[0_4px_24px_rgba(34,211,238,0.28)]">
                Lumina Garden
              </h1>
              <p className="mt-3 text-sm sm:text-base leading-relaxed text-slate-300/90">
                Catch falling raindrops, nurture five glowing blooms, and drift through four seasons every 600 essence.
              </p>

              {essence > 0 && (
                <div className="mt-4 flex items-center gap-2 text-xs font-medium text-slate-300/80">
                  <span>Saved Essence</span>
                  <span aria-hidden="true" className="text-slate-500">
                    ·
                  </span>
                  <span className="tabular-nums text-cyan-100">
                    {essence.toLocaleString()}
                  </span>
                  <span aria-hidden="true" className="text-slate-500">
                    ·
                  </span>
                  <span className={SEASON_META[currentSeason].accentClass}>
                    {SEASON_META[currentSeason].label}
                  </span>
                </div>
              )}

              <button
                type="button"
                onClick={handleStartGame}
                className="pointer-events-auto mt-7 min-h-[44px] whitespace-nowrap rounded-full border border-cyan-200/45 bg-cyan-300/15 px-8 py-3 text-sm font-semibold tracking-wide text-cyan-50 shadow-[0_0_28px_rgba(34,211,238,0.25)] backdrop-blur-md transition-transform duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:border-cyan-200/70 hover:bg-cyan-300/25 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300/90"
              >
                Start Game
              </button>
            </div>
          </div>
        )}

        {/* Ethereal Season Shift Whisper (Every 600 Essence) */}
        {gamePhase === 'PLAYING' && seasonBanner && (
          <div className="absolute inset-x-0 top-1/4 flex justify-center px-6">
            <div className="flex flex-col items-center text-center transition-opacity duration-300">
              <div className="flex items-center gap-2">
                <SeasonIcon season={seasonBanner} />
                <span
                  className={`font-display text-2xl sm:text-3xl font-medium tracking-tight drop-shadow-[0_2px_16px_rgba(15,23,42,0.85)] ${SEASON_META[seasonBanner].accentClass}`}
                >
                  {SEASON_META[seasonBanner].label}
                </span>
              </div>
              <p className="mt-1 text-xs sm:text-sm text-slate-200/85 drop-shadow-[0_1px_8px_rgba(15,23,42,0.9)]">
                {SEASON_META[seasonBanner].whisper}
              </p>
            </div>
          </div>
        )}

        {/* 3. Bottom-Right: Built by Pradeep (Ice Cube) */}
        <div className="absolute right-4 bottom-4 sm:right-8 sm:bottom-6">
          <IceCubeCredit onChime={handleIceChime} />
        </div>
      </div>
    </main>
  );
}
