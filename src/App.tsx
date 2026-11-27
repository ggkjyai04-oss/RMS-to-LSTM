import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FileCode2 } from 'lucide-react';
import { ControlPanel } from './components/ControlPanel';
import { GateMatrixAndDiagnosis } from './components/GateMatrixAndDiagnosis';
import { KpiSummaryStrip } from './components/KpiSummaryStrip';
import { LstmCellDiagram } from './components/LstmCellDiagram';
import { RmsTimeSeriesChart } from './components/RmsTimeSeriesChart';
import { SequenceLogTable } from './components/SequenceLogTable';
import { TopBar } from './components/TopBar';
import { createLstmWeights, runLstmForwardStep, type LstmWeights } from './simulation/lstmEngine';
import type {
  AxisTriple,
  GateNodeId,
  LstmConfig,
  ScenarioId,
  SimulationStep,
  VibrationConfig,
  WeightMode,
} from './simulation/types';
import {
  classifyIsoSeverity,
  generateVibrationStep,
  getScenarioDefaultRms,
} from './simulation/vibrationEngine';

const MAX_HISTORY = 120;
const INITIAL_WARMUP_STEPS = 20;

const DEFAULT_VIBRATION_CONFIG: VibrationConfig = {
  scenario: 'normal',
  manualRms: getScenarioDefaultRms('normal'),
  noiseLevel: 0.2,
  windowSize: 32,
};

const DEFAULT_LSTM_CONFIG: LstmConfig = {
  hiddenSize: 4,
  forgetBias: 0.4,
  sequenceWindow: 48,
  weightMode: 'calibrated',
};

function buildInitialHistory(
  vibConfig: VibrationConfig,
  lstmConfig: LstmConfig,
  weights: LstmWeights
): SimulationStep[] {
  const steps: SimulationStep[] = [];
  let prevH = new Array<number>(lstmConfig.hiddenSize).fill(0);
  let prevC = new Array<number>(lstmConfig.hiddenSize).fill(0);
  let prevPredMag: number | null = null;

  for (let t = 1; t <= INITIAL_WARMUP_STEPS; t++) {
    const vib = generateVibrationStep(t, vibConfig, 0);
    const lstmOut = runLstmForwardStep(vib.rms, prevH, prevC, weights, lstmConfig);
    const predErr = prevPredMag !== null ? Math.abs(vib.rmsMag - prevPredMag) : 0;

    steps.push({
      step: t,
      timestampSec: t * 0.25,
      rawWindow: vib.rawWindow,
      rms: vib.rms,
      rmsMag: vib.rmsMag,
      shockActive: false,
      lstm: lstmOut,
      predictionErrorMag: predErr,
      isoSeverity: classifyIsoSeverity(vib.rmsMag),
    });

    prevH = lstmOut.hiddenState;
    prevC = lstmOut.cellState;
    prevPredMag = lstmOut.predictedNextMag;
  }

  return steps;
}

export default function App() {
  const [vibrationConfig, setVibrationConfig] = useState<VibrationConfig>(DEFAULT_VIBRATION_CONFIG);
  const [lstmConfig, setLstmConfig] = useState<LstmConfig>(DEFAULT_LSTM_CONFIG);
  const [isRunning, setIsRunning] = useState<boolean>(true);
  const [speed, setSpeed] = useState<number>(1);
  const [selectedGate, setSelectedGate] = useState<GateNodeId>('forget');
  const [inspectedStepNumber, setInspectedStepNumber] = useState<number | null>(null);
  const [activeSection, setActiveSection] = useState<string>('timeseries');
  const [shockEnergy, setShockEnergy] = useState<number>(0);

  const weightsRef = useRef<LstmWeights>(
    createLstmWeights(DEFAULT_LSTM_CONFIG.hiddenSize, DEFAULT_LSTM_CONFIG.weightMode)
  );

  const [history, setHistory] = useState<SimulationStep[]>(() =>
    buildInitialHistory(DEFAULT_VIBRATION_CONFIG, DEFAULT_LSTM_CONFIG, weightsRef.current)
  );

  // Keep refs in sync so interval tick always reads latest configs cleanly
  const vibConfigRef = useRef(vibrationConfig);
  const lstmConfigRef = useRef(lstmConfig);
  const shockRef = useRef(shockEnergy);

  vibConfigRef.current = vibrationConfig;
  lstmConfigRef.current = lstmConfig;
  shockRef.current = shockEnergy;

  const advanceOneStep = useCallback(() => {
    setHistory((prev) => {
      const last = prev[prev.length - 1];
      const nextStepNum = last ? last.step + 1 : 1;
      const curShock = shockRef.current;
      const vib = generateVibrationStep(nextStepNum, vibConfigRef.current, curShock);

      const H = lstmConfigRef.current.hiddenSize;
      const prevH =
        last && last.lstm.hiddenState.length === H
          ? last.lstm.hiddenState
          : new Array<number>(H).fill(0);
      const prevC =
        last && last.lstm.cellState.length === H
          ? last.lstm.cellState
          : new Array<number>(H).fill(0);

      const lstmOut = runLstmForwardStep(
        vib.rms,
        prevH,
        prevC,
        weightsRef.current,
        lstmConfigRef.current
      );

      const predErr = last ? Math.abs(vib.rmsMag - last.lstm.predictedNextMag) : 0;

      const nextEntry: SimulationStep = {
        step: nextStepNum,
        timestampSec: nextStepNum * 0.25,
        rawWindow: vib.rawWindow,
        rms: vib.rms,
        rmsMag: vib.rmsMag,
        shockActive: curShock > 0.35,
        lstm: lstmOut,
        predictionErrorMag: predErr,
        isoSeverity: classifyIsoSeverity(vib.rmsMag),
      };

      const updated = [...prev, nextEntry];
      return updated.length > MAX_HISTORY ? updated.slice(updated.length - MAX_HISTORY) : updated;
    });

    // Exponentially decay transient shock impulse across steps
    setShockEnergy((prev) => (prev > 0.15 ? prev * 0.56 : 0));
  }, []);

  useEffect(() => {
    if (!isRunning) return;
    const intervalMs = Math.round(480 / speed);
    const id = window.setInterval(advanceOneStep, intervalMs);
    return () => window.clearInterval(id);
  }, [isRunning, speed, advanceOneStep]);

  const handleReset = useCallback(() => {
    setShockEnergy(0);
    setInspectedStepNumber(null);
    weightsRef.current = createLstmWeights(lstmConfigRef.current.hiddenSize, lstmConfigRef.current.weightMode);
    setHistory(buildInitialHistory(vibConfigRef.current, lstmConfigRef.current, weightsRef.current));
  }, []);

  const handleScenarioChange = useCallback((scenario: ScenarioId) => {
    setVibrationConfig((prev) => ({
      ...prev,
      scenario,
      manualRms: scenario === 'manual' ? prev.manualRms : getScenarioDefaultRms(scenario),
    }));
  }, []);

  const handleManualRmsChange = useCallback((axis: keyof AxisTriple, value: number) => {
    setVibrationConfig((prev) => ({
      ...prev,
      scenario: 'manual',
      manualRms: {
        ...prev.manualRms,
        [axis]: value,
      },
    }));
  }, []);

  const handleHiddenSizeChange = useCallback((size: 4 | 6 | 8) => {
    const nextConfig: LstmConfig = { ...lstmConfigRef.current, hiddenSize: size };
    setLstmConfig(nextConfig);
    weightsRef.current = createLstmWeights(size, nextConfig.weightMode);
    setInspectedStepNumber(null);
    setHistory(buildInitialHistory(vibConfigRef.current, nextConfig, weightsRef.current));
  }, []);

  const handleWeightModeChange = useCallback((mode: WeightMode) => {
    const nextConfig: LstmConfig = { ...lstmConfigRef.current, weightMode: mode };
    setLstmConfig(nextConfig);
    weightsRef.current = createLstmWeights(nextConfig.hiddenSize, mode);
    setInspectedStepNumber(null);
    setHistory(buildInitialHistory(vibConfigRef.current, nextConfig, weightsRef.current));
  }, []);

  const handleInjectShock = useCallback(() => {
    setShockEnergy(6.8);
    if (!isRunning) {
      shockRef.current = 6.8;
      advanceOneStep();
    }
  }, [isRunning, advanceOneStep]);

  const handleNavigate = useCallback((sectionId: string) => {
    setActiveSection(sectionId);
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  const handleExportCsv = useCallback(() => {
    const headers = [
      'step',
      'time_sec',
      'rms_x_mms',
      'rms_y_mms',
      'rms_z_mms',
      'rms_mag_mms',
      'pred_next_mag_mms',
      'pred_error_mms',
      'mean_forget_gate',
      'mean_input_gate',
      'mean_output_gate',
      'mean_cell_state',
      'anomaly_score',
      'predicted_class',
      'iso_severity',
    ];
    const avg = (arr: number[]) => arr.reduce((a, b) => a + b, 0) / (arr.length || 1);
    const lines = [
      headers.join(','),
      ...history.map((s) =>
        [
          s.step,
          s.timestampSec.toFixed(2),
          s.rms.x.toFixed(4),
          s.rms.y.toFixed(4),
          s.rms.z.toFixed(4),
          s.rmsMag.toFixed(4),
          s.lstm.predictedNextMag.toFixed(4),
          s.predictionErrorMag.toFixed(4),
          avg(s.lstm.forgetGate).toFixed(4),
          avg(s.lstm.inputGate).toFixed(4),
          avg(s.lstm.outputGate).toFixed(4),
          avg(s.lstm.cellState).toFixed(4),
          s.lstm.anomalyScore.toFixed(4),
          s.lstm.predictedClass,
          s.isoSeverity,
        ].join(',')
      ),
    ];

    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `vibro_lstm_simulation_step_${history[history.length - 1]?.step ?? 0}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, [history]);

  const activeStep = useMemo(() => {
    if (inspectedStepNumber !== null) {
      const match = history.find((item) => item.step === inspectedStepNumber);
      if (match) return match;
    }
    return history[history.length - 1];
  }, [history, inspectedStepNumber]);

  const rollingMae = useMemo(() => {
    const slice = history.slice(-16);
    if (slice.length === 0) return 0;
    return slice.reduce((acc, s) => acc + s.predictionErrorMag, 0) / slice.length;
  }, [history]);

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col">
      <TopBar
        activeSection={activeSection}
        onNavigate={handleNavigate}
        onExportCsv={handleExportCsv}
      />

      <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col gap-6">
        {/* Compact Page Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight text-slate-900 [text-wrap:balance]">
              3축 진동 실효값(RMS) 기반 LSTM 시계열 추론 시뮬레이터
            </h1>
            <p className="text-sm text-slate-600 mt-1 max-w-3xl">
              X·Y·Z 축 원시 진동 파형에서 슬라이딩 윈도우 실효값(mm/s)을 산출하고, 실시간 LSTM 셀의 망각·입력·출력 게이트 연산과 다음 스텝 예측 및 설비 결함 진단을 시각적으로 검증합니다.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {inspectedStepNumber !== null && (
              <button
                type="button"
                onClick={() => setInspectedStepNumber(null)}
                className="px-3.5 py-2 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                시점 고정 해제 (t={inspectedStepNumber}) → 실시간 보기
              </button>
            )}
            <a
              href="/vibro_lstm_simulation.html"
              download="vibro_lstm_simulation.html"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 hover:border-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <FileCode2 className="w-4 h-4 text-blue-600 shrink-0" aria-hidden="true" />
              <span>단일 HTML 다운로드</span>
            </a>
          </div>
        </div>

        {/* Asymmetric Split Laboratory Console */}
        <div className="flex flex-col lg:flex-row gap-6 items-start">
          {/* Left Control & Parameter Column */}
          <ControlPanel
            isRunning={isRunning}
            speed={speed}
            vibrationConfig={vibrationConfig}
            lstmConfig={lstmConfig}
            shockActive={shockEnergy > 0.35}
            onToggleRun={() => setIsRunning((r) => !r)}
            onStepForward={() => {
              setIsRunning(false);
              setInspectedStepNumber(null);
              advanceOneStep();
            }}
            onReset={handleReset}
            onSpeedChange={setSpeed}
            onInjectShock={handleInjectShock}
            onScenarioChange={handleScenarioChange}
            onManualRmsChange={handleManualRmsChange}
            onNoiseChange={(noiseLevel) =>
              setVibrationConfig((prev) => ({ ...prev, noiseLevel }))
            }
            onWindowSizeChange={(windowSize) =>
              setVibrationConfig((prev) => ({ ...prev, windowSize }))
            }
            onHiddenSizeChange={handleHiddenSizeChange}
            onForgetBiasChange={(forgetBias) =>
              setLstmConfig((prev) => ({ ...prev, forgetBias }))
            }
            onWeightModeChange={handleWeightModeChange}
          />

          {/* Right Main Interactive Visualization Stage */}
          <div className="flex-1 min-w-0 w-full flex flex-col gap-6">
            <KpiSummaryStrip activeStep={activeStep} rollingMae={rollingMae} />

            <RmsTimeSeriesChart
              history={history}
              activeStep={activeStep}
              windowSize={vibrationConfig.windowSize}
              onSelectStep={(stepNum) => setInspectedStepNumber(stepNum)}
            />

            <LstmCellDiagram
              activeStep={activeStep}
              selectedGate={selectedGate}
              onSelectGate={setSelectedGate}
              isRunning={isRunning && inspectedStepNumber === null}
            />

            <GateMatrixAndDiagnosis
              activeStep={activeStep}
              history={history}
              selectedGate={selectedGate}
              onSelectGate={setSelectedGate}
            />

            <SequenceLogTable
              history={history}
              inspectedStepNumber={inspectedStepNumber}
              onSelectStep={(stepNum) => setInspectedStepNumber(stepNum)}
              onReturnLive={() => setInspectedStepNumber(null)}
            />
          </div>
        </div>
      </main>

      <footer className="mt-8 border-t border-slate-200 bg-white">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>VibroLSTM Lab · 3축 진동 RMS 및 LSTM 셀 시뮬레이션 (Day Mode)</span>
          <span>ISO 10816-3 진동 속도 실효값 기준 참조</span>
        </div>
      </footer>
    </div>
  );
}
