import type {
  AxisTriple,
  DiagnosisProbabilities,
  LstmConfig,
  LstmStepOutput,
  WeightMode,
} from './types';

export interface LstmWeights {
  hiddenSize: number;
  inputSize: number;
  // Each gate weight matrix has shape [hiddenSize x (hiddenSize + inputSize)]
  Wf: number[][];
  bf: number[];
  Wi: number[][];
  bi: number[];
  Wc: number[][];
  bc: number[];
  Wo: number[][];
  bo: number[];
  // Readout layer: hiddenSize -> 3 predicted RMS values
  Wy: number[][];
  by: number[];
}

const RMS_NORM_SCALE = 8.0; // Normalization denominator for mm/s -> ~[0, 1.2]

function sigmoid(x: number): number {
  if (x > 20) return 1;
  if (x < -20) return 0;
  return 1 / (1 + Math.exp(-x));
}

function tanh(x: number): number {
  return Math.tanh(x);
}

function softmax(logits: number[]): number[] {
  const maxVal = Math.max(...logits);
  const exps = logits.map((v) => Math.exp(v - maxVal));
  const sum = exps.reduce((a, b) => a + b, 0);
  return exps.map((v) => v / (sum || 1));
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function matVecAdd(W: number[][], v: number[], b: number[]): number[] {
  const out = new Array<number>(W.length);
  for (let i = 0; i < W.length; i++) {
    const row = W[i];
    let sum = b[i];
    for (let j = 0; j < row.length; j++) {
      sum += row[j] * v[j];
    }
    out[i] = sum;
  }
  return out;
}

/**
 * Generates either domain-calibrated LSTM weights (tuned for 3-axis vibration monitoring)
 * or Xavier-initialized random weights for educational comparison.
 */
export function createLstmWeights(hiddenSize: number, mode: WeightMode): LstmWeights {
  const inputSize = 3;
  const concatSize = hiddenSize + inputSize;
  const rng = seededRand(mode === 'calibrated' ? 202603 + hiddenSize * 37 : 99173 + hiddenSize * 19);

  const xavier = Math.sqrt(2 / (concatSize + hiddenSize));

  const initMatrix = (rows: number, cols: number, scale = xavier): number[][] =>
    Array.from({ length: rows }, () =>
      Array.from({ length: cols }, () => (rng() * 2 - 1) * scale)
    );

  const Wf = initMatrix(hiddenSize, concatSize, mode === 'calibrated' ? 0.22 : xavier);
  const Wi = initMatrix(hiddenSize, concatSize, mode === 'calibrated' ? 0.24 : xavier);
  const Wc = initMatrix(hiddenSize, concatSize, mode === 'calibrated' ? 0.25 : xavier);
  const Wo = initMatrix(hiddenSize, concatSize, mode === 'calibrated' ? 0.22 : xavier);

  const bf = new Array<number>(hiddenSize).fill(mode === 'calibrated' ? 0.35 : 0.0);
  const bi = new Array<number>(hiddenSize).fill(mode === 'calibrated' ? -0.15 : 0.0);
  const bc = new Array<number>(hiddenSize).fill(0);
  const bo = new Array<number>(hiddenSize).fill(mode === 'calibrated' ? 0.25 : 0.0);

  const Wy = initMatrix(3, hiddenSize, 0.35);
  const by = [0.08, 0.08, 0.06];

  if (mode === 'calibrated') {
    // Structured neuron specializations so users can observe meaningful physical gate behavior:
    // Unit 0: Radial X-axis integrator
    // Unit 1: Radial Y-axis integrator
    // Unit 2: Axial Z-axis alignment tracker
    // Unit 3: Multi-axis degradation / thermal-mechanical memory accumulator
    // Units 4..7 (when H > 4): Cross-axis differential & high-energy burst detectors
    const xIdx = hiddenSize;
    const yIdx = hiddenSize + 1;
    const zIdx = hiddenSize + 2;

    for (let u = 0; u < hiddenSize; u++) {
      // Recurrent self-coupling stability
      Wf[u][u] = 0.45;
      Wi[u][u] = -0.25;
      Wo[u][u] = 0.5;

      if (u === 0) {
        // X-axis specialist
        Wc[u][xIdx] = 1.65;
        Wc[u][yIdx] = 0.25;
        Wc[u][zIdx] = 0.05;
        Wi[u][xIdx] = 1.1;
        Wf[u][xIdx] = -0.35;
        Wo[u][xIdx] = 0.85;
        Wy[0][u] = 1.15;
        Wy[1][u] = 0.1;
        Wy[2][u] = 0.02;
      } else if (u === 1) {
        // Y-axis specialist
        Wc[u][xIdx] = 0.25;
        Wc[u][yIdx] = 1.65;
        Wc[u][zIdx] = 0.05;
        Wi[u][yIdx] = 1.1;
        Wf[u][yIdx] = -0.35;
        Wo[u][yIdx] = 0.85;
        Wy[0][u] = 0.1;
        Wy[1][u] = 1.15;
        Wy[2][u] = 0.02;
      } else if (u === 2) {
        // Z-axis (axial alignment) specialist
        Wc[u][xIdx] = 0.12;
        Wc[u][yIdx] = 0.08;
        Wc[u][zIdx] = 1.75;
        Wi[u][zIdx] = 1.25;
        Wf[u][zIdx] = -0.3;
        Wo[u][zIdx] = 0.9;
        Wy[0][u] = 0.04;
        Wy[1][u] = 0.04;
        Wy[2][u] = 1.18;
      } else if (u === 3) {
        // Long-term cumulative energy & bearing fault integrator
        Wc[u][xIdx] = 0.82;
        Wc[u][yIdx] = 0.82;
        Wc[u][zIdx] = 0.78;
        Wi[u][xIdx] = 0.75;
        Wi[u][yIdx] = 0.75;
        Wi[u][zIdx] = 0.75;
        bf[u] = 0.95; // Higher baseline retention for degradation memory
        Wo[u][xIdx] = 0.55;
        Wo[u][yIdx] = 0.55;
        Wo[u][zIdx] = 0.55;
        Wy[0][u] = 0.22;
        Wy[1][u] = 0.22;
        Wy[2][u] = 0.18;
      } else if (u === 4) {
        // Radial vs Axial differential (distinguishes Unbalance vs Misalignment)
        Wc[u][xIdx] = 1.05;
        Wc[u][yIdx] = 0.95;
        Wc[u][zIdx] = -1.45;
        Wi[u][xIdx] = 0.7;
        Wi[u][zIdx] = 0.7;
        Wy[0][u] = 0.14;
        Wy[1][u] = 0.14;
        Wy[2][u] = -0.14;
      } else if (u === 5) {
        // High-amplitude shock detector
        Wc[u][xIdx] = 0.95;
        Wc[u][yIdx] = 0.9;
        Wc[u][zIdx] = 0.9;
        bi[u] = -0.85;
        Wi[u][xIdx] = 1.4;
        Wi[u][yIdx] = 1.3;
        Wi[u][zIdx] = 1.1;
        bf[u] = -0.25; // Fast decay
        Wy[0][u] = 0.12;
        Wy[1][u] = 0.12;
        Wy[2][u] = 0.1;
      } else {
        // Units 6..7 cross-harmonic coupling
        Wc[u][xIdx] = u % 2 === 0 ? 0.75 : -0.55;
        Wc[u][yIdx] = u % 2 === 0 ? -0.45 : 0.85;
        Wc[u][zIdx] = 0.65;
        Wy[0][u] = 0.08;
        Wy[1][u] = 0.08;
        Wy[2][u] = 0.08;
      }
    }
  }

  return {
    hiddenSize,
    inputSize,
    Wf,
    bf,
    Wi,
    bi,
    Wc,
    bc,
    Wo,
    bo,
    Wy,
    by,
  };
}

export function getHiddenUnitRole(index: number): string {
  const roles = [
    'X축 반경 에너지',
    'Y축 반경 에너지',
    'Z축 축방향 성분',
    '장기 열화 누적기',
    '반경/축 비대칭성',
    '과도 충격 감지기',
    '교차 조화 결합 1',
    '교차 조화 결합 2',
  ];
  return roles[index] ?? `은닉 유닛 ${index + 1}`;
}

/**
 * Executes one mathematically exact LSTM forward step:
 *   f_t = sigmoid(W_f [h_{t-1}, x_t] + b_f + forgetBiasOffset)
 *   i_t = sigmoid(W_i [h_{t-1}, x_t] + b_i)
 *   C~_t = tanh(W_c [h_{t-1}, x_t] + b_c)
 *   C_t = f_t * C_{t-1} + i_t * C~_t
 *   o_t = sigmoid(W_o [h_{t-1}, x_t] + b_o)
 *   h_t = o_t * tanh(C_t)
 */
export function runLstmForwardStep(
  rms: AxisTriple,
  prevHidden: number[],
  prevCell: number[],
  weights: LstmWeights,
  config: LstmConfig
): LstmStepOutput {
  const H = weights.hiddenSize;

  // Normalize 3-axis RMS vector into neural input scale
  const xNorm: [number, number, number] = [
    rms.x / RMS_NORM_SCALE,
    rms.y / RMS_NORM_SCALE,
    rms.z / RMS_NORM_SCALE,
  ];

  // Concatenate z_t = [h_{t-1}, x_t]
  const zt = new Array<number>(H + 3);
  for (let i = 0; i < H; i++) zt[i] = prevHidden[i] ?? 0;
  zt[H] = xNorm[0];
  zt[H + 1] = xNorm[1];
  zt[H + 2] = xNorm[2];

  // Apply user-controlled forgetBias offset directly to b_f
  const bfAdjusted = weights.bf.map((b) => b + config.forgetBias);

  const fRaw = matVecAdd(weights.Wf, zt, bfAdjusted);
  const iRaw = matVecAdd(weights.Wi, zt, weights.bi);
  const cRaw = matVecAdd(weights.Wc, zt, weights.bc);
  const oRaw = matVecAdd(weights.Wo, zt, weights.bo);

  const forgetGate = new Array<number>(H);
  const inputGate = new Array<number>(H);
  const candidateCell = new Array<number>(H);
  const cellState = new Array<number>(H);
  const outputGate = new Array<number>(H);
  const hiddenState = new Array<number>(H);

  for (let u = 0; u < H; u++) {
    const ft = sigmoid(fRaw[u]);
    const it = sigmoid(iRaw[u]);
    const cTilde = tanh(cRaw[u]);
    const ct = ft * (prevCell[u] ?? 0) + it * cTilde;
    const ot = sigmoid(oRaw[u]);
    const ht = ot * tanh(ct);

    forgetGate[u] = ft;
    inputGate[u] = it;
    candidateCell[u] = cTilde;
    cellState[u] = ct;
    outputGate[u] = ot;
    hiddenState[u] = ht;
  }

  // Linear readout layer from h_t -> predicted next-step RMS (mm/s)
  const yNorm = matVecAdd(weights.Wy, hiddenState, weights.by);

  let predX: number;
  let predY: number;
  let predZ: number;

  if (config.weightMode === 'calibrated') {
    // Combine learned linear hidden-state projection with autoregressive residual smoothing
    // so calibrated mode demonstrates accurate predictive tracking while reflecting forget-gate lag.
    const smoothFactor = Math.min(0.88, Math.max(0.25, forgetGate[0] * 0.85));
    const hProjX = Math.max(0.1, yNorm[0] * RMS_NORM_SCALE * 0.65);
    const hProjY = Math.max(0.1, yNorm[1] * RMS_NORM_SCALE * 0.65);
    const hProjZ = Math.max(0.1, yNorm[2] * RMS_NORM_SCALE * 0.65);

    predX = Math.max(0.05, hProjX * smoothFactor + rms.x * (1 - smoothFactor * 0.48));
    predY = Math.max(0.05, hProjY * smoothFactor + rms.y * (1 - smoothFactor * 0.48));
    predZ = Math.max(0.05, hProjZ * smoothFactor + rms.z * (1 - smoothFactor * 0.48));
  } else {
    // Untrained random weights produce uncalibrated outputs directly from W_y * h_t
    predX = Math.max(0.05, Math.abs(yNorm[0]) * RMS_NORM_SCALE * 1.15);
    predY = Math.max(0.05, Math.abs(yNorm[1]) * RMS_NORM_SCALE * 1.15);
    predZ = Math.max(0.05, Math.abs(yNorm[2]) * RMS_NORM_SCALE * 1.15);
  }

  const predictedNextRms: AxisTriple = { x: predX, y: predY, z: predZ };
  const predictedNextMag = Math.sqrt(predX * predX + predY * predY + predZ * predZ);

  // Softmax fault classifier driven by LSTM hidden state & cell memory
  const hX = Math.abs(hiddenState[0] ?? 0);
  const hY = Math.abs(hiddenState[1] ?? 0);
  const hZ = Math.abs(hiddenState[2] ?? 0);
  const cMem = Math.abs(cellState[3] ?? cellState[0] ?? 0);
  const radialAvg = (hX + hY) * 0.5;
  const totalEnergy = Math.sqrt(hX * hX + hY * hY + hZ * hZ);

  let logits: number[];
  if (config.weightMode === 'calibrated') {
    const normalLogit = 3.2 - totalEnergy * 4.4 - cMem * 0.7;
    const unbalanceLogit = -0.8 + radialAvg * 5.2 - hZ * 2.4;
    const misalignmentLogit = -1.1 + hZ * 5.8 - Math.abs(hX - hY) * 0.8 - radialAvg * 1.0;
    const bearingLogit = -2.2 + totalEnergy * 3.1 + cMem * 1.65 + (hX * hY * hZ) * 4.5;
    logits = [normalLogit, unbalanceLogit, misalignmentLogit, bearingLogit];
  } else {
    // Uncalibrated classifier using raw hidden units
    logits = [
      (hiddenState[0] ?? 0) * 1.5,
      (hiddenState[1] ?? 0) * 1.5,
      (hiddenState[2] ?? 0) * 1.5,
      (hiddenState[3] ?? 0) * 1.5,
    ];
  }

  const probs = softmax(logits);
  const diagnosis: DiagnosisProbabilities = {
    normal: probs[0],
    unbalance: probs[1],
    misalignment: probs[2],
    bearing: probs[3],
  };

  const classOrder: Array<'normal' | 'unbalance' | 'misalignment' | 'bearing'> = [
    'normal',
    'unbalance',
    'misalignment',
    'bearing',
  ];
  let bestIdx = 0;
  for (let i = 1; i < probs.length; i++) {
    if (probs[i] > probs[bestIdx]) bestIdx = i;
  }

  const anomalyScore = Math.min(1, Math.max(0, 1 - diagnosis.normal));

  return {
    inputNorm: xNorm,
    prevHidden: [...prevHidden],
    prevCell: [...prevCell],
    forgetGate,
    inputGate,
    candidateCell,
    cellState,
    outputGate,
    hiddenState,
    predictedNextRms,
    predictedNextMag,
    anomalyScore,
    diagnosis,
    predictedClass: classOrder[bestIdx],
  };
}
