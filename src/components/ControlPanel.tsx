import { Pause, Play, RotateCcw, StepForward, Zap } from 'lucide-react';
import { SCENARIOS } from '../simulation/vibrationEngine';
import type { AxisTriple, LstmConfig, ScenarioId, VibrationConfig, WeightMode } from '../simulation/types';

interface ControlPanelProps {
  isRunning: boolean;
  speed: number;
  vibrationConfig: VibrationConfig;
  lstmConfig: LstmConfig;
  shockActive: boolean;
  onToggleRun: () => void;
  onStepForward: () => void;
  onReset: () => void;
  onSpeedChange: (speed: number) => void;
  onInjectShock: () => void;
  onScenarioChange: (scenario: ScenarioId) => void;
  onManualRmsChange: (axis: keyof AxisTriple, value: number) => void;
  onNoiseChange: (noise: number) => void;
  onWindowSizeChange: (size: number) => void;
  onHiddenSizeChange: (size: 4 | 6 | 8) => void;
  onForgetBiasChange: (bias: number) => void;
  onWeightModeChange: (mode: WeightMode) => void;
}

const SPEEDS = [0.5, 1, 2];
const WINDOW_SIZES = [16, 32, 64];
const HIDDEN_SIZES: Array<4 | 6 | 8> = [4, 6, 8];

export function ControlPanel({
  isRunning,
  speed,
  vibrationConfig,
  lstmConfig,
  shockActive,
  onToggleRun,
  onStepForward,
  onReset,
  onSpeedChange,
  onInjectShock,
  onScenarioChange,
  onManualRmsChange,
  onNoiseChange,
  onWindowSizeChange,
  onHiddenSizeChange,
  onForgetBiasChange,
  onWeightModeChange,
}: ControlPanelProps) {
  const memoryDescriptor =
    lstmConfig.forgetBias < -0.3
      ? '단기 기억 우세 (빠른 감쇠)'
      : lstmConfig.forgetBias > 0.8
      ? '장기 기억 유지 (과거 이력 보존)'
      : '균형 기억 유지';

  return (
    <aside
      aria-label="시뮬레이션 제어 패널"
      className="w-full lg:w-[330px] xl:w-[350px] shrink-0 bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-6 self-start lg:sticky lg:top-20"
    >
      {/* 1. Playback & Impulse Controls */}
      <section aria-labelledby="ctrl-playback-heading" className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2 id="ctrl-playback-heading" className="text-sm font-semibold text-slate-900">
            시뮬레이션 제어
          </h2>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            {isRunning ? '실행 중' : '일시정지'} · {speed}×
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={onToggleRun}
            className={`inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold rounded-lg transition-colors duration-150 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
              isRunning
                ? 'bg-slate-900 text-white hover:bg-slate-800'
                : 'bg-blue-600 text-white hover:bg-blue-700'
            }`}
          >
            {isRunning ? (
              <>
                <Pause className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>정지</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>시작</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onStepForward}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors duration-150 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            <StepForward className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>+1 스텝</span>
          </button>

          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors duration-150 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>초기화</span>
          </button>
        </div>

        <div className="flex items-center justify-between gap-3 pt-1">
          <span className="text-xs text-slate-600 whitespace-nowrap">연산 속도</span>
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {SPEEDS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => onSpeedChange(s)}
                className={`px-2.5 py-1 text-xs font-mono tabular-nums font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  speed === s
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {s}×
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={onInjectShock}
          className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg border transition-colors duration-150 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
            shockActive
              ? 'bg-amber-50 border-amber-300 text-amber-900'
              : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50 hover:border-slate-300'
          }`}
        >
          <Zap className="w-3.5 h-3.5 text-amber-600 shrink-0" aria-hidden="true" />
          <span>{shockActive ? '충격 외란 감쇠 중...' : '순간 충격 외란 주입 (Impulse)'}</span>
        </button>
      </section>

      <hr className="border-slate-200/80" />

      {/* 2. Operating Scenario Selector */}
      <section aria-labelledby="ctrl-scenario-heading" className="flex flex-col gap-2.5">
        <h2 id="ctrl-scenario-heading" className="text-sm font-semibold text-slate-900">
          운전 시나리오 프리셋
        </h2>
        <div className="flex flex-col gap-1.5">
          {SCENARIOS.map((sc) => {
            const active = vibrationConfig.scenario === sc.id;
            return (
              <button
                key={sc.id}
                type="button"
                onClick={() => onScenarioChange(sc.id)}
                className={`w-full text-left px-3 py-2.5 rounded-lg border transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
                  active
                    ? 'bg-blue-50/70 border-blue-300 text-slate-900'
                    : 'bg-white border-transparent hover:bg-slate-50 hover:border-slate-200 text-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900 whitespace-nowrap">
                    {sc.name}
                  </span>
                  <span className="text-[11px] font-mono text-slate-500 truncate">
                    {sc.isoZoneHint}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">{sc.shortDesc}</p>
              </button>
            );
          })}
        </div>
      </section>

      <hr className="border-slate-200/80" />

      {/* 3. 3-Axis RMS Excitation Sliders */}
      <section aria-labelledby="ctrl-rms-heading" className="flex flex-col gap-3.5">
        <div className="flex items-center justify-between gap-2">
          <h2 id="ctrl-rms-heading" className="text-sm font-semibold text-slate-900">
            3축 진동 RMS 입력
          </h2>
          <span className="text-[11px] font-mono text-slate-500">단위: mm/s</span>
        </div>

        {/* X Axis */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="slider-rms-x" className="font-medium text-slate-700 flex items-center gap-1.5">
              <span className="inline-block w-2.5 h-0.5 bg-blue-600" aria-hidden="true" />
              X-축 (수평 반경)
            </label>
            <span className="font-mono tabular-nums font-semibold text-blue-700">
              {vibrationConfig.manualRms.x.toFixed(2)} mm/s
            </span>
          </div>
          <input
            id="slider-rms-x"
            type="range"
            min={0.2}
            max={9.5}
            step={0.05}
            value={vibrationConfig.manualRms.x}
            onChange={(e) => onManualRmsChange('x', parseFloat(e.target.value))}
            className="lab-slider w-full"
          />
        </div>

        {/* Y Axis */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="slider-rms-y" className="font-medium text-slate-700 flex items-center gap-1.5">
              <span className="inline-block w-2.5 h-0.5 bg-teal-600" aria-hidden="true" />
              Y-축 (수직 반경)
            </label>
            <span className="font-mono tabular-nums font-semibold text-teal-700">
              {vibrationConfig.manualRms.y.toFixed(2)} mm/s
            </span>
          </div>
          <input
            id="slider-rms-y"
            type="range"
            min={0.2}
            max={9.5}
            step={0.05}
            value={vibrationConfig.manualRms.y}
            onChange={(e) => onManualRmsChange('y', parseFloat(e.target.value))}
            className="lab-slider w-full"
          />
        </div>

        {/* Z Axis */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="slider-rms-z" className="font-medium text-slate-700 flex items-center gap-1.5">
              <span className="inline-block w-2.5 h-0.5 bg-amber-600" aria-hidden="true" />
              Z-축 (축방향)
            </label>
            <span className="font-mono tabular-nums font-semibold text-amber-700">
              {vibrationConfig.manualRms.z.toFixed(2)} mm/s
            </span>
          </div>
          <input
            id="slider-rms-z"
            type="range"
            min={0.2}
            max={9.5}
            step={0.05}
            value={vibrationConfig.manualRms.z}
            onChange={(e) => onManualRmsChange('z', parseFloat(e.target.value))}
            className="lab-slider w-full"
          />
        </div>

        {/* Noise Level */}
        <div className="flex flex-col gap-1.5 pt-1">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="slider-noise" className="font-medium text-slate-600">
              센서 노이즈 (σ)
            </label>
            <span className="font-mono tabular-nums text-slate-700">
              {vibrationConfig.noiseLevel.toFixed(2)}
            </span>
          </div>
          <input
            id="slider-noise"
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={vibrationConfig.noiseLevel}
            onChange={(e) => onNoiseChange(parseFloat(e.target.value))}
            className="lab-slider w-full"
          />
        </div>

        {/* RMS Window Size N */}
        <div className="flex items-center justify-between gap-2 pt-1">
          <span className="text-xs text-slate-600 whitespace-nowrap">RMS 윈도우 (N)</span>
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {WINDOW_SIZES.map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => onWindowSizeChange(n)}
                className={`px-2.5 py-1 text-xs font-mono tabular-nums font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  vibrationConfig.windowSize === n
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
      </section>

      <hr className="border-slate-200/80" />

      {/* 4. LSTM Hyperparameters */}
      <section aria-labelledby="ctrl-lstm-heading" className="flex flex-col gap-3.5">
        <h2 id="ctrl-lstm-heading" className="text-sm font-semibold text-slate-900">
          LSTM 모델 파라미터
        </h2>

        {/* Hidden Units H */}
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-slate-600 whitespace-nowrap">은닉 유닛 수 (H)</span>
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {HIDDEN_SIZES.map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => onHiddenSizeChange(h)}
                className={`px-2.5 py-1 text-xs font-mono tabular-nums font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  lstmConfig.hiddenSize === h
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                H={h}
              </button>
            ))}
          </div>
        </div>

        {/* Forget Gate Bias */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="slider-forget-bias" className="font-medium text-slate-700">
              망각 게이트 바이어스 (b_f)
            </label>
            <span className="font-mono tabular-nums font-semibold text-slate-900">
              {lstmConfig.forgetBias >= 0 ? `+${lstmConfig.forgetBias.toFixed(2)}` : lstmConfig.forgetBias.toFixed(2)}
            </span>
          </div>
          <input
            id="slider-forget-bias"
            type="range"
            min={-1.5}
            max={2.5}
            step={0.1}
            value={lstmConfig.forgetBias}
            onChange={(e) => onForgetBiasChange(parseFloat(e.target.value))}
            className="lab-slider w-full"
          />
          <span className="text-[11px] text-slate-500">{memoryDescriptor}</span>
        </div>

        {/* Weight Mode */}
        <div className="flex flex-col gap-1.5">
          <span className="text-xs text-slate-600">가중치 행렬 (W_f, W_i, W_c, W_o)</span>
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => onWeightModeChange('calibrated')}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                lstmConfig.weightMode === 'calibrated'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              사전 학습 가중치
            </button>
            <button
              type="button"
              onClick={() => onWeightModeChange('random')}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                lstmConfig.weightMode === 'random'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              무작위 초기화
            </button>
          </div>
        </div>
      </section>
    </aside>
  );
}
