export type BloomColorKey = 'cyan' | 'pink' | 'gold' | 'lavender';

export type SeasonKey = 'summer' | 'winter' | 'autumn' | 'windy';

export type GamePhase = 'TITLE' | 'PLAYING';

export interface BloomPalette {
  core: string;
  petal: string;
  glow: string;
  ring: string;
}

export interface Star {
  xRatio: number;
  yRatio: number;
  radius: number;
  baseAlpha: number;
  twinkleSpeed: number;
  phase: number;
}

export interface AmbientMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
  alpha: number;
  colorIndex: number;
  rotation: number;
  rotationSpeed: number;
}

export interface Raindrop {
  id: number;
  x: number;
  y: number;
  vy: number;
  vx: number;
  radius: number;
  isGolden: boolean;
  swayPhase: number;
  trail: Array<{ x: number; y: number }>;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  glowColor: string;
  isPetal?: boolean;
  rotation?: number;
  rotationSpeed?: number;
}

export interface LightStream {
  startX: number;
  startY: number;
  ctrlX: number;
  ctrlY: number;
  targetSlot: number;
  progress: number;
  speed: number;
  isGolden: boolean;
  history: Array<{ x: number; y: number }>;
}

export interface PlantSlot {
  index: number;
  growth: number; // 0 to 100
  visualGrowth: number; // smoothly interpolated for animation
  bloomColor: BloomColorKey;
  swayPhase: number;
  pulsePhase: number;
  receiveFlash: number; // 0..1 flash when light stream arrives
}

export interface FloatingEssenceText {
  x: number;
  y: number;
  life: number;
  maxLife: number;
  text: string;
  color: string;
}

export interface GardenCallbacks {
  onDropCatch: (isGolden: boolean) => void;
  onHarvest: (essenceGain: number) => void;
  onFirstInteract: () => void;
}
