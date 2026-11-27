import { getSeverityMeta } from '../simulation/vibrationEngine';
import type { SimulationStep } from '../simulation/types';

interface KpiSummaryStripProps {
  activeStep: SimulationStep;
  rollingMae: number;
}

const CLASS_LABEL_MAP: Record<'normal' | 'unbalance' | 'misalignment' | 'bearing', string> = {
  normal: '정상 운전 패턴',
  unbalance: '회전체 불평형 감지',
  misalignment: '축 정렬 불량 감지',
  bearing: '베어링 결함 추세',
};

function mean(arr: number[]): number {
  if (arr.length === 0) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function l2Norm(arr: number[]): number {
  return Math.sqrt(arr.reduce((sum, v) => sum + v * v, 0));
}

export function KpiSummaryStrip({ activeStep, rollingMae }: KpiSummaryStripProps) {
  const sev = getSeverityMeta(activeStep.isoSeverity);
  const { rms, rmsMag, lstm } = activeStep;
  const meanF = mean(lstm.forgetGate);
  const meanI = mean(lstm.inputGate);
  const cellNorm = l2Norm(lstm.cellState);

  return (
    <section
      aria-label="핵심 계측 및 LSTM 추론 요약"
      className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
    >
      {/* KPI 1: 3-Axis Composite RMS */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-2">
        <span className="text-xs font-medium text-slate-500">3축 합성 진동 RMS</span>
        <div className="flex items-baseline gap-1.5">
          <span className="text-2xl font-mono tabular-nums font-bold text-slate-900">
            {rmsMag.toFixed(2)}
          </span>
          <span className="text-xs font-mono text-slate-500">mm/s</span>
        </div>
        <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums text-slate-500">
          <span className="text-blue-700">X {rms.x.toFixed(2)}</span>
          <span aria-hidden="true">·</span>
          <span className="text-teal-700">Y {rms.y.toFixed(2)}</span>
          <span aria-hidden="true">·</span>
          <span className="text-amber-700">Z {rms.z.toFixed(2)}</span>
        </div>
      </div>

      {/* KPI 2: LSTM Next-Step RMS Forecast */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-2">
        <span className="text-xs font-medium text-slate-500">LSTM 다음 스텝 예측 ŷ(t+1)</span>
        <div className="flex items-baseline gap-1.5">
          <span className="text-2xl font-mono tabular-nums font-bold text-rose-700">
            {lstm.predictedNextMag.toFixed(2)}
          </span>
          <span className="text-xs font-mono text-slate-500">mm/s</span>
        </div>
        <div className="text-[11px] font-mono tabular-nums text-slate-500">
          최근 평균 오차(MAE): {rollingMae.toFixed(3)} mm/s
        </div>
      </div>

      {/* KPI 3: ISO Severity & LSTM Diagnosis */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-2">
        <span className="text-xs font-medium text-slate-500">설비 상태 및 LSTM 진단</span>
        <div className={`text-lg font-semibold leading-tight ${sev.textClass}`}>
          {sev.glyph} {sev.label}
        </div>
        <div className="text-[11px] text-slate-600 flex items-center gap-1.5">
          <span className="font-medium text-slate-800">{CLASS_LABEL_MAP[lstm.predictedClass]}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            신뢰도 {(lstm.diagnosis[lstm.predictedClass] * 100).toFixed(0)}%
          </span>
        </div>
      </div>

      {/* KPI 4: LSTM Cell Memory Activity */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-2">
        <span className="text-xs font-medium text-slate-500">셀 상태 메모리 ‖C_t‖₂</span>
        <div className="flex items-baseline gap-1.5">
          <span className="text-2xl font-mono tabular-nums font-bold text-slate-900">
            {cellNorm.toFixed(2)}
          </span>
          <span className="text-xs font-mono text-slate-500">H={lstm.hiddenState.length}</span>
        </div>
        <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums text-slate-500">
          <span className="text-blue-700">망각 f̄ {meanF.toFixed(2)}</span>
          <span aria-hidden="true">·</span>
          <span className="text-teal-700">입력 ī {meanI.toFixed(2)}</span>
        </div>
      </div>
    </section>
  );
}
