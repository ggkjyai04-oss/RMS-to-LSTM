export type ScenarioId = 'normal' | 'unbalance' | 'misalignment' | 'bearing' | 'manual';

export type WeightMode = 'calibrated' | 'random';

export type GateNodeId = 'forget' | 'input' | 'candidate' | 'cell' | 'output' | 'hidden';

export type IsoSeverity = 'normal' | 'caution' | 'warning' | 'critical';

export interface AxisTriple {
  x: number;
  y: number;
  z: number;
}

export interface RawWaveformWindow {
  x: number[];
  y: number[];
  z: number[];
}

export interface VibrationConfig {
  scenario: ScenarioId;
  manualRms: AxisTriple; // Target RMS amplitudes in mm/s when in manual or offset mode
  noiseLevel: number; // 0.0 to 1.0
  windowSize: number; // Samples N used to compute RMS (16, 32, 64)
}

export interface LstmConfig {
  hiddenSize: 4 | 6 | 8;
  forgetBias: number; // -1.5 to +2.5
  sequenceWindow: number; // Number of timesteps displayed/evaluated (20 to 60)
  weightMode: WeightMode;
}

export interface DiagnosisProbabilities {
  normal: number;
  unbalance: number;
  misalignment: number;
  bearing: number;
}

export interface LstmStepOutput {
  inputNorm: [number, number, number];
  prevHidden: number[];
  prevCell: number[];
  forgetGate: number[]; // f_t in (0, 1)
  inputGate: number[]; // i_t in (0, 1)
  candidateCell: number[]; // C~_t in (-1, 1)
  cellState: number[]; // C_t
  outputGate: number[]; // o_t in (0, 1)
  hiddenState: number[]; // h_t in (-1, 1)
  predictedNextRms: AxisTriple; // Next-step 3-axis RMS prediction (mm/s)
  predictedNextMag: number;
  anomalyScore: number; // 0 to 1
  diagnosis: DiagnosisProbabilities;
  predictedClass: 'normal' | 'unbalance' | 'misalignment' | 'bearing';
}

export interface SimulationStep {
  step: number;
  timestampSec: number;
  rawWindow: RawWaveformWindow;
  rms: AxisTriple; // Measured 3-axis RMS (mm/s)
  rmsMag: number; // Vector magnitude sqrt(x^2 + y^2 + z^2)
  shockActive: boolean;
  lstm: LstmStepOutput;
  predictionErrorMag: number; // |actual_rmsMag(t) - prev_predictedNextMag(t-1)|
  isoSeverity: IsoSeverity;
}

export interface ScenarioDefinition {
  id: ScenarioId;
  name: string;
  shortDesc: string;
  defaultRms: AxisTriple;
  isoZoneHint: string;
}
