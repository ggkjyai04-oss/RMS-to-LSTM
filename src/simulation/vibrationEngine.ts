import type {
  AxisTriple,
  IsoSeverity,
  RawWaveformWindow,
  ScenarioDefinition,
  ScenarioId,
  VibrationConfig,
} from './types';

export const SCENARIOS: ScenarioDefinition[] = [
  {
    id: 'normal',
    name: '정상 운전',
    shortDesc: '안정적인 기본 조화 진동 (ISO Zone A)',
    defaultRms: { x: 0.95, y: 0.82, z: 0.55 },
    isoZoneHint: 'Zone A (< 1.8 mm/s)',
  },
  {
    id: 'unbalance',
    name: '회전체 불평형',
    shortDesc: '1X 동기 주파수 반경 방향(X·Y) 진동 우세',
    defaultRms: { x: 4.1, y: 3.6, z: 1.05 },
    isoZoneHint: 'Zone B–C (2.8–7.1 mm/s)',
  },
  {
    id: 'misalignment',
    name: '축 정렬 불량',
    shortDesc: '2X 고조파 및 축방향(Z) 실효값 급증',
    defaultRms: { x: 2.8, y: 1.9, z: 4.9 },
    isoZoneHint: 'Zone C (4.5–7.1 mm/s)',
  },
  {
    id: 'bearing',
    name: '베어링 결함 진행',
    shortDesc: '시간 경과에 따른 열화 추세 및 고주파 충격 발생',
    defaultRms: { x: 4.8, y: 4.4, z: 3.5 },
    isoZoneHint: 'Zone C–D (> 7.1 mm/s)',
  },
  {
    id: 'manual',
    name: '수동 입력 제어',
    shortDesc: '슬라이더로 X·Y·Z 축 실효값을 직접 조작',
    defaultRms: { x: 1.8, y: 1.4, z: 1.1 },
    isoZoneHint: '사용자 정의',
  },
];

/**
 * Deterministic pseudo-random helper with smooth Gaussian approximation (Box-Muller-like sum)
 */
function gaussianNoise(seed: number): number {
  let sum = 0;
  for (let k = 0; k < 4; k++) {
    const x = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453;
    sum += x - Math.floor(x);
  }
  return (sum - 2) * 0.85;
}

/**
 * Exact Root Mean Square: RMS = sqrt((1/N) * sum(a[n]^2))
 */
export function computeRms(samples: number[]): number {
  if (samples.length === 0) return 0;
  let sumSq = 0;
  for (let i = 0; i < samples.length; i++) {
    sumSq += samples[i] * samples[i];
  }
  return Math.sqrt(sumSq / samples.length);
}

export function computeMagnitude(rms: AxisTriple): number {
  return Math.sqrt(rms.x * rms.x + rms.y * rms.y + rms.z * rms.z);
}

/**
 * ISO 10816-3 inspired severity classification based on overall vibration velocity RMS (mm/s)
 */
export function classifyIsoSeverity(rmsMag: number): IsoSeverity {
  if (rmsMag < 2.2) return 'normal';
  if (rmsMag < 4.5) return 'caution';
  if (rmsMag < 7.1) return 'warning';
  return 'critical';
}

export function getSeverityMeta(severity: IsoSeverity): {
  label: string;
  glyph: string;
  textClass: string;
  bgClass: string;
  borderClass: string;
} {
  switch (severity) {
    case 'normal':
      return {
        label: '정상 (Zone A)',
        glyph: '●',
        textClass: 'text-emerald-700',
        bgClass: 'bg-emerald-50/70',
        borderClass: 'border-emerald-200',
      };
    case 'caution':
      return {
        label: '주의 (Zone B)',
        glyph: '▲',
        textClass: 'text-amber-700',
        bgClass: 'bg-amber-50/70',
        borderClass: 'border-amber-200',
      };
    case 'warning':
      return {
        label: '경고 (Zone C)',
        glyph: '▲',
        textClass: 'text-orange-700',
        bgClass: 'bg-orange-50/70',
        borderClass: 'border-orange-200',
      };
    case 'critical':
      return {
        label: '위험 (Zone D)',
        glyph: '✖',
        textClass: 'text-rose-700',
        bgClass: 'bg-rose-50/70',
        borderClass: 'border-rose-200',
      };
  }
}

export function getScenarioDefaultRms(scenario: ScenarioId): AxisTriple {
  const found = SCENARIOS.find((s) => s.id === scenario);
  return found ? { ...found.defaultRms } : { x: 1.0, y: 0.9, z: 0.6 };
}

/**
 * Synthesizes a 3-axis raw vibration sample window of length N and computes exact RMS values.
 * Because a sinusoid with peak A has RMS = A / sqrt(2), we scale harmonic peak amplitudes by sqrt(2)
 * so the resulting RMS closely tracks the configured mechanical target while reflecting noise and shocks.
 */
export function generateVibrationStep(
  step: number,
  config: VibrationConfig,
  shockEnergy: number
): {
  rawWindow: RawWaveformWindow;
  rms: AxisTriple;
  rmsMag: number;
} {
  const N = config.windowSize;
  const xSamples: number[] = new Array(N);
  const ySamples: number[] = new Array(N);
  const zSamples: number[] = new Array(N);

  const tBase = step * 0.25; // 0.25s per simulation step
  const sqrt2 = Math.SQRT2;

  // Target base RMS amplitudes per axis
  let targetX = config.manualRms.x;
  let targetY = config.manualRms.y;
  let targetZ = config.manualRms.z;

  // Harmonic composition weights by scenario
  let h2Weight = 0.15;
  let h3Weight = 0.08;
  let bearingImpactProb = 0;

  if (config.scenario === 'normal') {
    const slowMod = 1 + 0.06 * Math.sin(step * 0.18);
    targetX = config.manualRms.x * slowMod;
    targetY = config.manualRms.y * (1 + 0.05 * Math.cos(step * 0.15));
    targetZ = config.manualRms.z * (1 + 0.04 * Math.sin(step * 0.22));
    h2Weight = 0.12;
    h3Weight = 0.05;
  } else if (config.scenario === 'unbalance') {
    const speedDrift = 1 + 0.1 * Math.sin(step * 0.14);
    targetX = config.manualRms.x * speedDrift;
    targetY = config.manualRms.y * (1 + 0.09 * Math.sin(step * 0.14 + 0.6));
    targetZ = config.manualRms.z * (1 + 0.04 * Math.cos(step * 0.12));
    h2Weight = 0.14;
    h3Weight = 0.06;
  } else if (config.scenario === 'misalignment') {
    targetX = config.manualRms.x * (1 + 0.08 * Math.sin(step * 0.2));
    targetY = config.manualRms.y * (1 + 0.07 * Math.cos(step * 0.17));
    targetZ = config.manualRms.z * (1 + 0.12 * Math.sin(step * 0.16));
    h2Weight = 0.65; // Strong 2X harmonic characteristic of shaft misalignment
    h3Weight = 0.25;
  } else if (config.scenario === 'bearing') {
    // Progressive cyclic degradation wave so the user sees gradual deterioration and LSTM memory buildup
    const cyclePhase = (step % 70) / 70; // 0 -> 1 over 70 steps
    const degradationGain = 0.65 + 0.95 * Math.pow(cyclePhase, 1.35);
    targetX = config.manualRms.x * degradationGain;
    targetY = config.manualRms.y * degradationGain * 0.96;
    targetZ = config.manualRms.z * (0.75 + 0.7 * cyclePhase);
    h2Weight = 0.35;
    h3Weight = 0.45;
    bearingImpactProb = 0.14 + 0.18 * cyclePhase;
  } else {
    // Manual mode: directly track user sliders with minimal carrier ripple
    h2Weight = 0.18;
    h3Weight = 0.08;
  }

  // Normalize harmonic energy so total pure-wave RMS matches target
  const harmonicNorm = Math.sqrt(1 + h2Weight * h2Weight + h3Weight * h3Weight);
  const ampX = (targetX * sqrt2) / harmonicNorm;
  const ampY = (targetY * sqrt2) / harmonicNorm;
  const ampZ = (targetZ * sqrt2) / harmonicNorm;

  const noiseScale = config.noiseLevel * 0.55;

  for (let n = 0; n < N; n++) {
    const phase = 2 * Math.PI * ((n / N) * 2 + tBase * 1.5);
    const seed = step * 131 + n * 17;

    // External shock impulse decays smoothly across the sample window
    const shockDecay = shockEnergy > 0.01 ? shockEnergy * Math.exp(-n / (N * 0.35)) * Math.sin(phase * 4.2) : 0;

    // Stochastic bearing raceway impact bursts
    let bearingSpike = 0;
    if (bearingImpactProb > 0) {
      const u = Math.abs(Math.sin(seed * 91.37) * 1000) % 1;
      if (u < bearingImpactProb) {
        bearingSpike = (1.6 + u * 5.0) * (n % 2 === 0 ? 1 : -1) * Math.min(1.5, targetX / 3.5);
      }
    }

    const waveX =
      ampX * (Math.sin(phase) + h2Weight * Math.sin(2 * phase + 0.4) + h3Weight * Math.sin(3 * phase + 1.1)) +
      gaussianNoise(seed + 1) * noiseScale +
      shockDecay * 1.15 +
      bearingSpike * 0.9;

    const waveY =
      ampY *
        (Math.cos(phase + 0.25) + h2Weight * Math.sin(2 * phase + 1.2) + h3Weight * Math.cos(3 * phase)) +
      gaussianNoise(seed + 53) * noiseScale +
      shockDecay * 0.95 +
      bearingSpike * 0.8;

    const waveZ =
      ampZ *
        (Math.sin(phase + 1.05) + h2Weight * Math.cos(2 * phase + 0.3) + h3Weight * Math.sin(3 * phase + 0.7)) +
      gaussianNoise(seed + 109) * noiseScale +
      shockDecay * 0.75 +
      bearingSpike * 0.65;

    xSamples[n] = waveX;
    ySamples[n] = waveY;
    zSamples[n] = waveZ;
  }

  const rms: AxisTriple = {
    x: computeRms(xSamples),
    y: computeRms(ySamples),
    z: computeRms(zSamples),
  };

  return {
    rawWindow: { x: xSamples, y: ySamples, z: zSamples },
    rms,
    rmsMag: computeMagnitude(rms),
  };
}
