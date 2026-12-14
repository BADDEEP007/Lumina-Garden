import type {
  AmbientMote,
  BloomColorKey,
  BloomPalette,
  FloatingEssenceText,
  GamePhase,
  GardenCallbacks,
  LightStream,
  Particle,
  PlantSlot,
  Raindrop,
  SeasonKey,
  Star,
} from './types';

const BLOOM_COLORS: BloomColorKey[] = ['cyan', 'pink', 'gold', 'lavender'];

const BLOOM_PALETTES: Record<BloomColorKey, BloomPalette> = {
  cyan: {
    core: '#ecfeff',
    petal: '#22d3ee',
    glow: 'rgba(34, 211, 238, 0.72)',
    ring: 'rgba(103, 232, 249, 0.55)',
  },
  pink: {
    core: '#fdf2f8',
    petal: '#f472b6',
    glow: 'rgba(244, 114, 182, 0.72)',
    ring: 'rgba(249, 168, 212, 0.55)',
  },
  gold: {
    core: '#fffbeb',
    petal: '#fbbf24',
    glow: 'rgba(251, 191, 36, 0.75)',
    ring: 'rgba(253, 230, 138, 0.58)',
  },
  lavender: {
    core: '#f5f3ff',
    petal: '#c084fc',
    glow: 'rgba(192, 132, 252, 0.72)',
    ring: 'rgba(216, 180, 254, 0.55)',
  },
};

type Rgb = [number, number, number];

interface SeasonTheme {
  skyTop: Rgb;
  skyBottom: Rgb;
  bedTop: Rgb;
  bedBottom: Rgb;
  mist: Rgb;
  mistAlpha: number;
  rim: Rgb;
  rimAlpha: number;
  windStrength: number;
  swayMultiplier: number;
  dropTint: string;
  dropCore: string;
}

const SEASON_THEMES: Record<SeasonKey, SeasonTheme> = {
  summer: {
    skyTop: [11, 16, 33],       // #0b1021
    skyBottom: [27, 39, 53],    // #1b2735
    bedTop: [9, 16, 31],        // #09101f
    bedBottom: [4, 7, 15],      // #04070f
    mist: [34, 211, 238],
    mistAlpha: 0.07,
    rim: [103, 232, 249],
    rimAlpha: 0.16,
    windStrength: 4,
    swayMultiplier: 1.0,
    dropTint: '#67e8f9',
    dropCore: '#ecfeff',
  },
  winter: {
    skyTop: [9, 19, 38],        // #091326
    skyBottom: [23, 46, 72],    // #172e48
    bedTop: [13, 24, 43],       // #0d182b
    bedBottom: [6, 11, 22],     // #060b16
    mist: [186, 230, 253],
    mistAlpha: 0.12,
    rim: [224, 242, 254],
    rimAlpha: 0.28,
    windStrength: 10,
    swayMultiplier: 0.85,
    dropTint: '#bae6fd',
    dropCore: '#f0f9ff',
  },
  autumn: {
    skyTop: [19, 14, 34],       // #130e22
    skyBottom: [41, 26, 47],    // #291a2f
    bedTop: [20, 13, 25],       // #140d19
    bedBottom: [7, 5, 12],      // #07050c
    mist: [251, 146, 60],
    mistAlpha: 0.09,
    rim: [253, 186, 116],
    rimAlpha: 0.22,
    windStrength: 18,
    swayMultiplier: 1.25,
    dropTint: '#7dd3fc',
    dropCore: '#fef3c7',
  },
  windy: {
    skyTop: [7, 23, 34],        // #071722
    skyBottom: [19, 49, 61],    // #13313d
    bedTop: [7, 20, 29],        // #07141d
    bedBottom: [3, 9, 13],      // #03090d
    mist: [52, 211, 153],
    mistAlpha: 0.1,
    rim: [110, 231, 183],
    rimAlpha: 0.24,
    windStrength: 64,
    swayMultiplier: 2.15,
    dropTint: '#5eead4',
    dropCore: '#ecfeff',
  },
};

const BASE_GROWTH_PER_DROP = 12;
const GOLDEN_CHANCE = 0.1;
const PLANT_COUNT = 5;

function randomBloomColor(): BloomColorKey {
  return BLOOM_COLORS[Math.floor(Math.random() * BLOOM_COLORS.length)];
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpRgb(current: Rgb, target: Rgb, t: number): Rgb {
  return [
    lerp(current[0], target[0], t),
    lerp(current[1], target[1], t),
    lerp(current[2], target[2], t),
  ];
}

function rgbStr(rgb: Rgb, alpha = 1): string {
  const r = Math.round(rgb[0]);
  const g = Math.round(rgb[1]);
  const b = Math.round(rgb[2]);
  return alpha >= 0.999
    ? `rgb(${r}, ${g}, ${b})`
    : `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
}

export class LuminaGardenEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private callbacks: GardenCallbacks;

  private width = 1280;
  private height = 720;
  private dpr = 1;
  private rafId: number | null = null;
  private lastTime = 0;
  private elapsed = 0;
  private spawnTimer = 0;
  private nextDropId = 1;
  private hasInteracted = false;
  private reducedMotion = false;

  // Game phase & season state
  private phase: GamePhase;
  private targetSeason: SeasonKey;
  private activeTheme: {
    skyTop: Rgb;
    skyBottom: Rgb;
    bedTop: Rgb;
    bedBottom: Rgb;
    mist: Rgb;
    mistAlpha: number;
    rim: Rgb;
    rimAlpha: number;
    windStrength: number;
    swayMultiplier: number;
  };

  // Catcher orb state
  private orbX = 640;
  private orbY = 340;
  private targetOrbX = 640;
  private targetOrbY = 340;
  private pointerActive = false;
  private orbTrail: Array<{ x: number; y: number }> = [];

  // World entities
  private stars: Star[] = [];
  private motes: AmbientMote[] = [];
  private raindrops: Raindrop[] = [];
  private particles: Particle[] = [];
  private streams: LightStream[] = [];
  private plants: PlantSlot[] = [];
  private floatingTexts: FloatingEssenceText[] = [];

  constructor(
    canvas: HTMLCanvasElement,
    callbacks: GardenCallbacks,
    initialPhase: GamePhase = 'TITLE',
    initialSeason: SeasonKey = 'summer'
  ) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not acquire 2D rendering context');
    }
    this.ctx = context;
    this.callbacks = callbacks;
    this.phase = initialPhase;
    this.targetSeason = initialSeason;

    const initialTheme = SEASON_THEMES[initialSeason];
    this.activeTheme = {
      skyTop: [...initialTheme.skyTop],
      skyBottom: [...initialTheme.skyBottom],
      bedTop: [...initialTheme.bedTop],
      bedBottom: [...initialTheme.bedBottom],
      mist: [...initialTheme.mist],
      mistAlpha: initialTheme.mistAlpha,
      rim: [...initialTheme.rim],
      rimAlpha: initialTheme.rimAlpha,
      windStrength: initialTheme.windStrength,
      swayMultiplier: initialTheme.swayMultiplier,
    };

    if (typeof window !== 'undefined' && window.matchMedia) {
      this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }

    this.initStars();
    this.initPlants();
    this.resize();
    this.initMotes();

    // Seed initial raindrops so the sky feels alive right away
    this.spawnRaindrop(this.height * 0.18);
    this.spawnRaindrop(this.height * 0.34);
  }

  public setPhase(phase: GamePhase): void {
    this.phase = phase;
    if (phase === 'PLAYING') {
      this.orbTrail = [];
    }
  }

  public setSeason(season: SeasonKey): void {
    if (this.targetSeason === season) return;
    this.targetSeason = season;
    this.resetMotesForSeason();
  }

  private initStars(): void {
    const count = 36;
    this.stars = Array.from({ length: count }, () => ({
      xRatio: 0.02 + Math.random() * 0.96,
      yRatio: 0.03 + Math.random() * 0.78,
      radius: 0.7 + Math.random() * 1.35,
      baseAlpha: 0.25 + Math.random() * 0.55,
      twinkleSpeed: 0.5 + Math.random() * 1.1,
      phase: Math.random() * Math.PI * 2,
    }));
  }

  private initMotes(): void {
    const count = 18;
    this.motes = Array.from({ length: count }, () => this.createMote(true));
  }

  private resetMotesForSeason(): void {
    // Smoothly reseed motes off-screen or gently scattered so the new season atmosphere settles in
    this.motes = Array.from({ length: 18 }, () => this.createMote(true));
  }

  private createMote(randomScreenPos: boolean): AmbientMote {
    const w = this.width || 1280;
    const h = this.height || 720;
    const groundY = h * 0.85;

    if (this.targetSeason === 'summer') {
      // Soft fireflies floating near the lower sky & garden bed
      return {
        x: Math.random() * w,
        y: groundY - 25 - Math.random() * (h * 0.34),
        vx: (Math.random() - 0.5) * 14,
        vy: (Math.random() - 0.5) * 8,
        size: 1.5 + Math.random() * 1.8,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.3 + Math.random() * 0.55,
        colorIndex: Math.floor(Math.random() * 2),
        rotation: 0,
        rotationSpeed: 0,
      };
    }

    if (this.targetSeason === 'winter') {
      // Gentle falling snow crystals
      return {
        x: Math.random() * w,
        y: randomScreenPos ? Math.random() * groundY : -12,
        vx: (Math.random() - 0.5) * 18,
        vy: 20 + Math.random() * 26,
        size: 1.3 + Math.random() * 2.2,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.35 + Math.random() * 0.5,
        colorIndex: 0,
        rotation: 0,
        rotationSpeed: 0,
      };
    }

    if (this.targetSeason === 'autumn') {
      // Drifting glowing autumn leaves
      return {
        x: Math.random() * w,
        y: randomScreenPos ? Math.random() * groundY : -16,
        vx: 10 + Math.random() * 20,
        vy: 24 + Math.random() * 22,
        size: 3.4 + Math.random() * 2.8,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.48 + Math.random() * 0.38,
        colorIndex: Math.floor(Math.random() * 3),
        rotation: Math.random() * Math.PI * 2,
        rotationSpeed: (Math.random() - 0.5) * 2.2,
      };
    }

    // Windy: swift horizontal luminous wind wisps
    return {
      x: randomScreenPos ? Math.random() * w : -80,
      y: 30 + Math.random() * (groundY - 45),
      vx: 150 + Math.random() * 130,
      vy: (Math.random() - 0.5) * 12,
      size: 26 + Math.random() * 36,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.14 + Math.random() * 0.18,
      colorIndex: 0,
      rotation: 0,
      rotationSpeed: 0,
    };
  }

  private initPlants(): void {
    this.plants = Array.from({ length: PLANT_COUNT }, (_, index) => ({
      index,
      growth: 10 + index * 4,
      visualGrowth: 10 + index * 4,
      bloomColor: randomBloomColor(),
      swayPhase: Math.random() * Math.PI * 2,
      pulsePhase: Math.random() * Math.PI * 2,
      receiveFlash: 0,
    }));
  }

  public resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    this.width = Math.max(320, rect.width || window.innerWidth);
    this.height = Math.max(320, rect.height || window.innerHeight);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    if (!this.pointerActive) {
      this.orbX = this.width * 0.5;
      this.orbY = this.height * 0.46;
      this.targetOrbX = this.orbX;
      this.targetOrbY = this.orbY;
    } else {
      this.targetOrbX = clamp(this.targetOrbX, 24, this.width - 24);
      this.targetOrbY = clamp(this.targetOrbY, 24, this.height - 24);
    }
  }

  public start(): void {
    if (this.rafId !== null) return;
    this.lastTime = performance.now();
    const loop = (now: number) => {
      const rawDt = (now - this.lastTime) / 1000;
      this.lastTime = now;
      const dt = Math.min(rawDt, 0.05);

      this.update(dt);
      this.render();

      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  public stop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  public handlePointerMove(x: number, y: number): void {
    if (this.phase !== 'PLAYING') return;
    this.markInteracted();
    this.pointerActive = true;
    this.targetOrbX = clamp(x, 16, this.width - 16);
    this.targetOrbY = clamp(y, 16, this.height - 16);
  }

  public handlePointerDown(x: number, y: number): void {
    if (this.phase !== 'PLAYING') return;
    this.markInteracted();
    this.pointerActive = true;
    this.targetOrbX = clamp(x, 16, this.width - 16);
    this.targetOrbY = clamp(y, 16, this.height - 16);

    for (const plant of this.plants) {
      if (plant.growth >= 100) {
        const head = this.getPlantHeadPos(plant);
        const dist = Math.hypot(x - head.x, y - head.y);
        if (dist <= 48) {
          this.harvestPlant(plant);
          break;
        }
      }
    }
  }

  private markInteracted(): void {
    if (!this.hasInteracted) {
      this.hasInteracted = true;
      this.callbacks.onFirstInteract();
    }
  }

  private getGroundY(): number {
    return this.height * 0.85;
  }

  private getPlantBaseX(index: number): number {
    const pad = Math.max(54, Math.min(this.width * 0.14, 170));
    const usable = Math.max(160, this.width - pad * 2);
    return pad + (usable * index) / (PLANT_COUNT - 1);
  }

  private getPlantHeadPos(plant: PlantSlot): { x: number; y: number } {
    const baseX = this.getPlantBaseX(plant.index);
    const groundY = this.getGroundY() + 6;
    const maxHeight = Math.min(118, this.height * 0.16);
    const stemHeight = 16 + (plant.visualGrowth / 100) * (maxHeight - 16);
    const baseSway = this.reducedMotion ? 1.5 : 4.5 * (0.35 + plant.visualGrowth / 120);
    const swayAmount = baseSway * this.activeTheme.swayMultiplier;
    const swaySpeed = this.targetSeason === 'windy' ? 2.6 : 1.45;
    const swayBias = this.targetSeason === 'windy' ? 4.5 : 0;
    const swayX =
      swayBias + Math.sin(this.elapsed * swaySpeed + plant.swayPhase) * swayAmount;

    return {
      x: baseX + swayX,
      y: groundY - stemHeight,
    };
  }

  private spawnRaindrop(initialY = -24): void {
    const margin = 38;
    const x = margin + Math.random() * Math.max(40, this.width - margin * 2);
    const isGolden = Math.random() < GOLDEN_CHANCE;

    this.raindrops.push({
      id: this.nextDropId++,
      x,
      y: initialY,
      vy: isGolden ? 102 + Math.random() * 28 : 88 + Math.random() * 44,
      vx: (Math.random() - 0.5) * 8,
      radius: isGolden ? 9.5 : 8,
      isGolden,
      swayPhase: Math.random() * Math.PI * 2,
      trail: [],
    });
  }

  private update(dt: number): void {
    this.elapsed += dt;

    // Smoothly interpolate active season palette & wind
    const target = SEASON_THEMES[this.targetSeason];
    const themeLerp = 1 - Math.exp(-2.2 * dt);
    this.activeTheme.skyTop = lerpRgb(this.activeTheme.skyTop, target.skyTop, themeLerp);
    this.activeTheme.skyBottom = lerpRgb(this.activeTheme.skyBottom, target.skyBottom, themeLerp);
    this.activeTheme.bedTop = lerpRgb(this.activeTheme.bedTop, target.bedTop, themeLerp);
    this.activeTheme.bedBottom = lerpRgb(this.activeTheme.bedBottom, target.bedBottom, themeLerp);
    this.activeTheme.mist = lerpRgb(this.activeTheme.mist, target.mist, themeLerp);
    this.activeTheme.mistAlpha = lerp(this.activeTheme.mistAlpha, target.mistAlpha, themeLerp);
    this.activeTheme.rim = lerpRgb(this.activeTheme.rim, target.rim, themeLerp);
    this.activeTheme.rimAlpha = lerp(this.activeTheme.rimAlpha, target.rimAlpha, themeLerp);
    this.activeTheme.windStrength = lerp(
      this.activeTheme.windStrength,
      target.windStrength,
      themeLerp
    );
    this.activeTheme.swayMultiplier = lerp(
      this.activeTheme.swayMultiplier,
      target.swayMultiplier,
      themeLerp
    );

    const groundY = this.getGroundY();

    // Update seasonal ambient motes (fireflies, snow, autumn leaves, wind wisps)
    this.updateMotes(dt, groundY);

    // Update catcher orb during active gameplay
    if (this.phase === 'PLAYING') {
      if (!this.pointerActive) {
        this.targetOrbX = this.width * 0.5 + Math.sin(this.elapsed * 0.55) * 32;
        this.targetOrbY = this.height * 0.46 + Math.cos(this.elapsed * 0.8) * 14;
      }

      const lerpFactor = 1 - Math.exp(-15 * dt);
      this.orbX += (this.targetOrbX - this.orbX) * lerpFactor;
      this.orbY += (this.targetOrbY - this.orbY) * lerpFactor;

      this.orbTrail.unshift({ x: this.orbX, y: this.orbY });
      const maxTrail = this.reducedMotion ? 6 : 18;
      if (this.orbTrail.length > maxTrail) {
        this.orbTrail.length = maxTrail;
      }
    }

    // Spawn raindrops continuously
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnRaindrop();
      const baseInterval = this.width < 600 ? 0.92 : 0.72;
      this.spawnTimer =
        this.phase === 'TITLE'
          ? baseInterval * 1.45
          : baseInterval + Math.random() * 0.55;
    }

    const catchRadius = 32;

    // Update raindrops & check catch
    for (let i = this.raindrops.length - 1; i >= 0; i--) {
      const drop = this.raindrops[i];
      drop.trail.unshift({ x: drop.x, y: drop.y });
      if (drop.trail.length > (this.reducedMotion ? 4 : 10)) {
        drop.trail.pop();
      }

      drop.y += drop.vy * dt;
      const seasonalWind =
        this.targetSeason === 'windy'
          ? this.activeTheme.windStrength * 0.75
          : this.activeTheme.windStrength * 0.25;
      drop.x +=
        (drop.vx + seasonalWind + Math.sin(this.elapsed * 1.8 + drop.swayPhase) * 10) *
        dt;

      // Wrap horizontally in windy weather instead of pinning at edges
      if (drop.x > this.width + 16) drop.x = -12;
      if (drop.x < -16) drop.x = this.width + 12;

      if (this.phase === 'PLAYING') {
        const dist = Math.hypot(drop.x - this.orbX, drop.y - this.orbY);
        if (dist <= catchRadius + drop.radius) {
          this.onCatchRaindrop(drop);
          this.raindrops.splice(i, 1);
          continue;
        }
      }

      if (drop.y >= groundY + 4) {
        this.spawnBurst(drop.x, groundY, drop.isGolden, 5, 0.35);
        this.raindrops.splice(i, 1);
      }
    }

    // Update light streams flying to plants
    for (let i = this.streams.length - 1; i >= 0; i--) {
      const stream = this.streams[i];
      stream.progress += stream.speed * dt;

      const targetPlant = this.plants[stream.targetSlot];
      const head = this.getPlantHeadPos(targetPlant);
      const t = clamp(stream.progress, 0, 1);
      const inv = 1 - t;

      const curX =
        inv * inv * stream.startX +
        2 * inv * t * stream.ctrlX +
        t * t * head.x;
      const curY =
        inv * inv * stream.startY +
        2 * inv * t * stream.ctrlY +
        t * t * head.y;

      stream.history.unshift({ x: curX, y: curY });
      if (stream.history.length > (this.reducedMotion ? 5 : 14)) {
        stream.history.pop();
      }

      if (stream.progress >= 1) {
        const growthGain = stream.isGolden
          ? BASE_GROWTH_PER_DROP * 3
          : BASE_GROWTH_PER_DROP;
        targetPlant.growth = Math.min(100, targetPlant.growth + growthGain);
        targetPlant.receiveFlash = 1;
        this.spawnBurst(head.x, head.y, stream.isGolden, 7, 0.4);
        this.streams.splice(i, 1);
      }
    }

    // Update plants & check orb-hover harvesting
    for (const plant of this.plants) {
      plant.visualGrowth +=
        (plant.growth - plant.visualGrowth) * Math.min(1, dt * 6);
      plant.receiveFlash = Math.max(0, plant.receiveFlash - dt * 2.2);

      if (this.phase === 'PLAYING' && plant.growth >= 100) {
        const head = this.getPlantHeadPos(plant);
        const dist = Math.hypot(this.orbX - head.x, this.orbY - head.y);
        if (dist <= 36) {
          this.harvestPlant(plant);
        }
      }
    }

    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.pow(0.92, dt * 60);
      p.vy *= Math.pow(0.92, dt * 60);
      if (p.isPetal) {
        p.vy += 26 * dt;
        p.rotation = (p.rotation ?? 0) + (p.rotationSpeed ?? 0) * dt;
      }
    }

    // Update floating harvest text
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life += dt;
      ft.y -= 28 * dt;
      if (ft.life >= ft.maxLife) {
        this.floatingTexts.splice(i, 1);
      }
    }
  }

  private updateMotes(dt: number, groundY: number): void {
    const speedFactor = this.reducedMotion ? 0.35 : 1;

    for (let i = 0; i < this.motes.length; i++) {
      const m = this.motes[i];
      if (this.targetSeason === 'summer') {
        // Gentle wandering fireflies
        m.x += (m.vx + Math.sin(this.elapsed * 0.9 + m.phase) * 8) * dt * speedFactor;
        m.y += (m.vy + Math.cos(this.elapsed * 1.1 + m.phase) * 6) * dt * speedFactor;

        if (m.x < -10) m.x = this.width + 10;
        if (m.x > this.width + 10) m.x = -10;
        if (m.y > groundY - 12 || m.y < groundY - this.height * 0.42) {
          m.vy *= -1;
          m.y = clamp(m.y, groundY - this.height * 0.42, groundY - 12);
        }
      } else if (this.targetSeason === 'winter') {
        m.x += (m.vx + Math.sin(this.elapsed * 1.3 + m.phase) * 14) * dt * speedFactor;
        m.y += m.vy * dt * speedFactor;
        if (m.y > groundY + 6 || m.x < -20 || m.x > this.width + 20) {
          this.motes[i] = this.createMote(false);
        }
      } else if (this.targetSeason === 'autumn') {
        m.x += (m.vx + Math.sin(this.elapsed * 1.5 + m.phase) * 20) * dt * speedFactor;
        m.y += m.vy * dt * speedFactor;
        m.rotation += m.rotationSpeed * dt * speedFactor;
        if (m.y > groundY + 8 || m.x > this.width + 24) {
          this.motes[i] = this.createMote(false);
        }
      } else {
        // Windy wisps
        m.x += m.vx * dt * speedFactor;
        m.y += (m.vy + Math.sin(this.elapsed * 2.2 + m.phase) * 10) * dt * speedFactor;
        if (m.x > this.width + 90) {
          this.motes[i] = this.createMote(false);
        }
      }
    }
  }

  private onCatchRaindrop(drop: Raindrop): void {
    this.callbacks.onDropCatch(drop.isGolden);

    const particleCount = 12 + Math.floor(Math.random() * 4);
    this.spawnBurst(drop.x, drop.y, drop.isGolden, particleCount, 0.5);

    const growing = this.plants.filter((p) => p.growth < 100);
    const pool = growing.length > 0 ? growing : this.plants;
    const chosen = pool[Math.floor(Math.random() * pool.length)];

    const head = this.getPlantHeadPos(chosen);
    const midX = (drop.x + head.x) * 0.5 + (Math.random() - 0.5) * 90;
    const midY = Math.min(drop.y, head.y) + Math.abs(head.y - drop.y) * 0.35;

    this.streams.push({
      startX: drop.x,
      startY: drop.y,
      ctrlX: midX,
      ctrlY: midY,
      targetSlot: chosen.index,
      progress: 0,
      speed: 2.1,
      isGolden: drop.isGolden,
      history: [{ x: drop.x, y: drop.y }],
    });
  }

  private spawnBurst(
    x: number,
    y: number,
    isGolden: boolean,
    count: number,
    maxLife: number
  ): void {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
      const speed = 45 + Math.random() * 95;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0,
        maxLife,
        size: isGolden ? 2 + Math.random() * 2.4 : 1.7 + Math.random() * 2.1,
        color: isGolden
          ? Math.random() > 0.35
            ? '#fde68a'
            : '#fbbf24'
          : Math.random() > 0.4
            ? '#67e8f9'
            : '#bae6fd',
        glowColor: isGolden
          ? 'rgba(251, 191, 36, 0.85)'
          : 'rgba(56, 189, 248, 0.8)',
      });
    }
  }

  private harvestPlant(plant: PlantSlot): void {
    const head = this.getPlantHeadPos(plant);
    const palette = BLOOM_PALETTES[plant.bloomColor];

    const count = 32 + Math.floor(Math.random() * 9);
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 55 + Math.random() * 145;
      const isPetal = i % 2 === 0;
      this.particles.push({
        x: head.x,
        y: head.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 35,
        life: 0,
        maxLife: 0.75 + Math.random() * 0.45,
        size: isPetal ? 4.2 + Math.random() * 3.2 : 2 + Math.random() * 2.2,
        color: isPetal ? palette.petal : palette.core,
        glowColor: palette.glow,
        isPetal,
        rotation: Math.random() * Math.PI * 2,
        rotationSpeed: (Math.random() - 0.5) * 6,
      });
    }

    this.floatingTexts.push({
      x: head.x,
      y: head.y - 22,
      life: 0,
      maxLife: 1.15,
      text: '+100 Essence',
      color: palette.core,
    });

    plant.growth = 0;
    plant.visualGrowth = 0;
    plant.bloomColor = randomBloomColor();
    plant.receiveFlash = 1;

    this.callbacks.onHarvest(100);
  }

  private render(): void {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const groundY = this.getGroundY();

    // 1. Season-aware midnight sky gradient
    const skyGrad = ctx.createLinearGradient(0, 0, 0, groundY);
    skyGrad.addColorStop(0, rgbStr(this.activeTheme.skyTop));
    skyGrad.addColorStop(1, rgbStr(this.activeTheme.skyBottom));
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, h);

    // 2. Slow-blinking background stars
    for (const star of this.stars) {
      const twinkle = this.reducedMotion
        ? 0.85
        : 0.45 + 0.55 * Math.sin(this.elapsed * star.twinkleSpeed + star.phase);
      const alpha = star.baseAlpha * twinkle;
      ctx.fillStyle = `rgba(226, 232, 240, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(star.xRatio * w, star.yRatio * h, star.radius, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Seasonal ambient motes (fireflies, snow, autumn leaves, wind wisps)
    this.drawMotes();

    // 4. Soft horizon mist and bottom 15% dark garden bed
    const mistGrad = ctx.createLinearGradient(0, groundY - 38, 0, groundY + 8);
    mistGrad.addColorStop(0, rgbStr(this.activeTheme.mist, 0));
    mistGrad.addColorStop(1, rgbStr(this.activeTheme.mist, this.activeTheme.mistAlpha));
    ctx.fillStyle = mistGrad;
    ctx.fillRect(0, groundY - 38, w, 46);

    const bedGrad = ctx.createLinearGradient(0, groundY, 0, h);
    bedGrad.addColorStop(0, rgbStr(this.activeTheme.bedTop));
    bedGrad.addColorStop(1, rgbStr(this.activeTheme.bedBottom));
    ctx.fillStyle = bedGrad;
    ctx.fillRect(0, groundY, w, h - groundY);

    ctx.strokeStyle = rgbStr(this.activeTheme.rim, this.activeTheme.rimAlpha);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, groundY + 0.5);
    ctx.lineTo(w, groundY + 0.5);
    ctx.stroke();

    // 5. Plants along the garden bed
    for (const plant of this.plants) {
      this.drawPlant(plant);
    }

    // 6. Light streams traveling from catches to plants
    for (const stream of this.streams) {
      this.drawLightStream(stream);
    }

    // 7. Raindrops
    for (const drop of this.raindrops) {
      this.drawRaindrop(drop);
    }

    // 8. Catcher orb & dreamy trail (shown during active play)
    if (this.phase === 'PLAYING') {
      this.drawCatcherOrb();
    }

    // 9. Particle bursts
    for (const p of this.particles) {
      this.drawParticle(p);
    }

    // 10. Floating harvest callouts
    for (const ft of this.floatingTexts) {
      const alpha = Math.max(0, 1 - ft.life / ft.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '500 14px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.shadowColor = 'rgba(15, 23, 42, 0.8)';
      ctx.shadowBlur = 8;
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }
  }

  private drawMotes(): void {
    const ctx = this.ctx;
    ctx.save();

    if (this.targetSeason === 'summer') {
      for (const m of this.motes) {
        const pulse = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(this.elapsed * 2.2 + m.phase));
        const color = m.colorIndex === 0 ? '#a7f3d0' : '#fde68a';
        ctx.globalAlpha = m.alpha * pulse;
        ctx.shadowColor = color;
        ctx.shadowBlur = 10;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.size, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (this.targetSeason === 'winter') {
      for (const m of this.motes) {
        ctx.globalAlpha = m.alpha;
        ctx.shadowColor = 'rgba(224, 242, 254, 0.8)';
        ctx.shadowBlur = 6;
        ctx.fillStyle = '#e0f2fe';
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.size, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (this.targetSeason === 'autumn') {
      const leafColors = ['#fb923c', '#fbbf24', '#f472b6'];
      for (const m of this.motes) {
        const color = leafColors[m.colorIndex % leafColors.length];
        ctx.save();
        ctx.translate(m.x, m.y);
        ctx.rotate(m.rotation);
        ctx.globalAlpha = m.alpha;
        ctx.shadowColor = color;
        ctx.shadowBlur = 7;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.ellipse(0, 0, m.size * 0.45, m.size, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    } else {
      // Windy luminous streaks
      for (const m of this.motes) {
        const grad = ctx.createLinearGradient(m.x - m.size, m.y, m.x, m.y);
        grad.addColorStop(0, 'rgba(110, 231, 183, 0)');
        grad.addColorStop(1, `rgba(167, 243, 208, ${m.alpha.toFixed(3)})`);
        ctx.strokeStyle = grad;
        ctx.lineWidth = 1.3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(m.x - m.size, m.y);
        ctx.lineTo(m.x, m.y + Math.sin(this.elapsed * 3 + m.phase) * 3);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  private drawCatcherOrb(): void {
    const ctx = this.ctx;

    for (let i = this.orbTrail.length - 1; i >= 1; i--) {
      const pt = this.orbTrail[i];
      const ratio = 1 - i / this.orbTrail.length;
      const radius = 5 + ratio * 15;
      ctx.fillStyle = `rgba(103, 232, 249, ${(ratio * 0.14).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
      ctx.fill();
    }

    const aura = ctx.createRadialGradient(
      this.orbX,
      this.orbY,
      2,
      this.orbX,
      this.orbY,
      46
    );
    aura.addColorStop(0, 'rgba(224, 242, 254, 0.92)');
    aura.addColorStop(0.28, 'rgba(56, 189, 248, 0.42)');
    aura.addColorStop(0.68, 'rgba(34, 211, 238, 0.12)');
    aura.addColorStop(1, 'rgba(34, 211, 238, 0)');

    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(this.orbX, this.orbY, 46, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.shadowColor = 'rgba(103, 232, 249, 0.9)';
    ctx.shadowBlur = 18;
    ctx.fillStyle = 'rgba(224, 247, 250, 0.95)';
    ctx.beginPath();
    ctx.arc(this.orbX, this.orbY, 10.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(186, 230, 253, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(this.orbX, this.orbY, 18 + Math.sin(this.elapsed * 2.4) * 1.4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  private drawRaindrop(drop: Raindrop): void {
    const ctx = this.ctx;
    const isGold = drop.isGolden;
    const theme = SEASON_THEMES[this.targetSeason];

    for (let i = drop.trail.length - 1; i >= 0; i--) {
      const pt = drop.trail[i];
      const t = 1 - i / drop.trail.length;
      ctx.fillStyle = isGold
        ? `rgba(251, 191, 36, ${(t * 0.24).toFixed(3)})`
        : `rgba(56, 189, 248, ${(t * 0.22).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, drop.radius * (0.28 + t * 0.45), 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.save();
    ctx.translate(drop.x, drop.y);

    // Slight breeze tilt in windy mode
    if (this.targetSeason === 'windy') {
      ctx.rotate(-0.18);
    }

    const glowR = isGold ? 22 : 17;
    const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, glowR);
    glow.addColorStop(
      0,
      isGold ? 'rgba(254, 243, 199, 0.95)' : 'rgba(207, 250, 254, 0.9)'
    );
    glow.addColorStop(
      0.45,
      isGold ? 'rgba(251, 191, 36, 0.42)' : 'rgba(34, 211, 238, 0.36)'
    );
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, glowR, 0, Math.PI * 2);
    ctx.fill();

    const r = drop.radius;
    ctx.shadowColor = isGold ? '#fbbf24' : '#22d3ee';
    ctx.shadowBlur = isGold ? 16 : 12;
    ctx.fillStyle = isGold ? '#fde68a' : theme.dropTint;

    ctx.beginPath();
    ctx.moveTo(0, -r * 1.45);
    ctx.bezierCurveTo(r * 0.95, -r * 0.2, r * 0.95, r * 0.95, 0, r);
    ctx.bezierCurveTo(-r * 0.95, r * 0.95, -r * 0.95, -r * 0.2, 0, -r * 1.45);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = isGold ? '#fffbeb' : theme.dropCore;
    ctx.beginPath();
    ctx.arc(-r * 0.18, r * 0.18, r * 0.26, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawLightStream(stream: LightStream): void {
    const ctx = this.ctx;
    if (stream.history.length === 0) return;

    ctx.save();
    for (let i = stream.history.length - 1; i >= 0; i--) {
      const pt = stream.history[i];
      const t = 1 - i / stream.history.length;
      ctx.fillStyle = stream.isGolden
        ? `rgba(253, 224, 71, ${(t * 0.78).toFixed(3)})`
        : `rgba(103, 232, 249, ${(t * 0.75).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 1.8 + t * 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    const head = stream.history[0];
    ctx.shadowColor = stream.isGolden ? '#fbbf24' : '#22d3ee';
    ctx.shadowBlur = 14;
    ctx.fillStyle = stream.isGolden ? '#fffbeb' : '#ecfeff';
    ctx.beginPath();
    ctx.arc(head.x, head.y, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawPlant(plant: PlantSlot): void {
    const ctx = this.ctx;
    const baseX = this.getPlantBaseX(plant.index);
    const groundY = this.getGroundY() + 6;
    const head = this.getPlantHeadPos(plant);
    const palette = BLOOM_PALETTES[plant.bloomColor];
    const g = plant.visualGrowth;

    ctx.save();

    const moundGrad = ctx.createRadialGradient(
      baseX,
      groundY,
      2,
      baseX,
      groundY,
      28
    );
    moundGrad.addColorStop(
      0,
      plant.growth >= 100 ? palette.ring : 'rgba(52, 211, 153, 0.22)'
    );
    moundGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = moundGrad;
    ctx.beginPath();
    ctx.ellipse(baseX, groundY + 2, 28, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    const ctrlX = (baseX + head.x) * 0.5 + (head.x - baseX) * 0.3;
    const ctrlY = (groundY + head.y) * 0.5;

    ctx.shadowColor =
      plant.receiveFlash > 0
        ? 'rgba(255, 255, 255, 0.85)'
        : 'rgba(52, 211, 153, 0.65)';
    ctx.shadowBlur = 10 + plant.receiveFlash * 10;
    ctx.strokeStyle =
      plant.receiveFlash > 0.35 ? '#a7f3d0' : '#34d399';
    ctx.lineWidth = g < 34 ? 2.2 : 2.8;
    ctx.lineCap = 'round';

    ctx.beginPath();
    ctx.moveTo(baseX, groundY);
    ctx.quadraticCurveTo(ctrlX, ctrlY, head.x, head.y);
    ctx.stroke();

    const leafScale = clamp(0.55 + g / 110, 0.55, 1.35);
    const midLeafX = (baseX + head.x) * 0.5;
    const midLeafY = groundY - (groundY - head.y) * 0.45;
    this.drawLeaf(midLeafX, midLeafY, -0.65, 8 * leafScale);
    if (g > 20) {
      this.drawLeaf(midLeafX, midLeafY - 6, 0.7, 7.5 * leafScale);
    }

    if (g < 34) {
      ctx.fillStyle = '#6ee7b7';
      ctx.shadowColor = '#34d399';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(head.x, head.y, 3.6, 0, Math.PI * 2);
      ctx.fill();
    } else if (plant.growth < 100) {
      const budProgress = clamp((g - 34) / 66, 0, 1);
      const budSize = 6 + budProgress * 5.5;

      ctx.save();
      ctx.translate(head.x, head.y);
      ctx.shadowColor = palette.glow;
      ctx.shadowBlur = 14 + budProgress * 8;
      ctx.fillStyle = palette.petal;

      ctx.beginPath();
      ctx.moveTo(0, -budSize * 1.35);
      ctx.bezierCurveTo(
        budSize * 0.9,
        -budSize * 0.25,
        budSize * 0.7,
        budSize * 0.65,
        0,
        budSize * 0.5
      );
      ctx.bezierCurveTo(
        -budSize * 0.7,
        budSize * 0.65,
        -budSize * 0.9,
        -budSize * 0.25,
        0,
        -budSize * 1.35
      );
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = palette.core;
      ctx.beginPath();
      ctx.arc(0, -budSize * 0.15, budSize * 0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else {
      const pulse = this.reducedMotion
        ? 0.5
        : 0.5 + 0.5 * Math.sin(this.elapsed * 2.6 + plant.pulsePhase);
      const ringRadius = 24 + pulse * 10;

      ctx.save();
      ctx.strokeStyle = palette.ring;
      ctx.globalAlpha = 0.35 + (1 - pulse) * 0.4;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(head.x, head.y, ringRadius, 0, Math.PI * 2);
      ctx.stroke();

      const halo = ctx.createRadialGradient(
        head.x,
        head.y,
        3,
        head.x,
        head.y,
        32
      );
      halo.addColorStop(0, palette.glow);
      halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.globalAlpha = 0.75;
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(head.x, head.y, 32, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.translate(head.x, head.y);
      ctx.rotate(Math.sin(this.elapsed * 0.8 + plant.swayPhase) * 0.08);
      ctx.shadowColor = palette.glow;
      ctx.shadowBlur = 18;

      const petalCount = 6;
      for (let i = 0; i < petalCount; i++) {
        ctx.save();
        ctx.rotate((Math.PI * 2 * i) / petalCount);
        ctx.fillStyle = palette.petal;
        ctx.beginPath();
        ctx.ellipse(0, -10.5, 5.2, 10.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      ctx.fillStyle = palette.core;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(0, 0, 5.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }

  private drawLeaf(x: number, y: number, angle: number, length: number): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = 'rgba(52, 211, 153, 0.82)';
    ctx.beginPath();
    ctx.ellipse(0, -length * 0.55, length * 0.34, length * 0.65, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawParticle(p: Particle): void {
    const ctx = this.ctx;
    const progress = p.life / p.maxLife;
    const alpha = Math.max(0, 1 - progress);

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.shadowColor = p.glowColor;
    ctx.shadowBlur = 8;
    ctx.fillStyle = p.color;

    if (p.isPetal) {
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation ?? 0);
      ctx.beginPath();
      ctx.ellipse(0, 0, p.size * 0.55, p.size, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.65 + 0.35 * alpha), 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}
