import { getHiddenUnitRole } from '../simulation/lstmEngine';
import type { GateNodeId, SimulationStep } from '../simulation/types';

interface GateMatrixAndDiagnosisProps {
  activeStep: SimulationStep;
  history: SimulationStep[];
  selectedGate: GateNodeId;
  onSelectGate: (gate: GateNodeId) => void;
}

function getSigmoidCellBg(val: number): string {
  // Clean calibrated day-mode blue/teal opacity ramp
  const clamped = Math.max(0, Math.min(1, val));
  const alpha = (0.06 + clamped * 0.32).toFixed(2);
  return `rgba(37, 99, 235, ${alpha})`;
}

function getSignedCellBg(val: number): string {
  const clamped = Math.max(-1.5, Math.min(1.5, val)) / 1.5;
  const alpha = (0.05 + Math.abs(clamped) * 0.32).toFixed(2);
  return clamped >= 0 ? `rgba(13, 148, 136, ${alpha})` : `rgba(220, 38, 38, ${alpha})`;
}

function mean(arr: number[]): number {
  if (arr.length === 0) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

const CLASS_ITEMS: Array<{
  key: 'normal' | 'unbalance' | 'misalignment' | 'bearing';
  label: string;
  barClass: string;
  textClass: string;
}> = [
  { key: 'normal', label: '정상 운전', barClass: 'bg-emerald-600', textClass: 'text-emerald-700' },
  { key: 'unbalance', label: '회전체 불평형 (X·Y 우세)', barClass: 'bg-blue-600', textClass: 'text-blue-700' },
  { key: 'misalignment', label: '축 정렬 불량 (Z축 우세)', barClass: 'bg-amber-600', textClass: 'text-amber-700' },
  { key: 'bearing', label: '베어링 결함 (고에너지·열화)', barClass: 'bg-rose-600', textClass: 'text-rose-700' },
];

export function GateMatrixAndDiagnosis({
  activeStep,
  history,
  selectedGate,
  onSelectGate,
}: GateMatrixAndDiagnosisProps) {
  const { lstm } = activeStep;
  const H = lstm.hiddenState.length;

  const recentHistory = history.slice(-36);
  const sparkW = 380;
  const sparkH = 104;

  const buildGateSpark = (extractor: (s: SimulationStep) => number) => {
    if (recentHistory.length < 2) return '';
    const denom = recentHistory.length - 1;
    return recentHistory
      .map((item, idx) => {
        const x = 6 + (idx / denom) * (sparkW - 12);
        const v = Math.max(0, Math.min(1, extractor(item)));
        const y = sparkH - 14 - v * (sparkH - 26);
        return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');
  };

  const columns: Array<{ id: GateNodeId; label: string; signed: boolean; values: number[] }> = [
    { id: 'forget', label: 'f_t', signed: false, values: lstm.forgetGate },
    { id: 'input', label: 'i_t', signed: false, values: lstm.inputGate },
    { id: 'candidate', label: 'C̃_t', signed: true, values: lstm.candidateCell },
    { id: 'cell', label: 'C_t', signed: true, values: lstm.cellState },
    { id: 'output', label: 'o_t', signed: false, values: lstm.outputGate },
    { id: 'hidden', label: 'h_t', signed: true, values: lstm.hiddenState },
  ];

  return (
    <section
      id="gate-matrix"
      aria-labelledby="section-matrix-heading"
      className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch scroll-mt-20"
    >
      {/* Left: Hidden Unit Gate Activation Heatmap Matrix */}
      <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 id="section-matrix-heading" className="text-base font-semibold text-slate-900">
              은닉 유닛별 게이트 활성 행렬 (Heatmap)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              열 헤더를 클릭하면 위 LSTM 셀 구조도에서 해당 게이트가 강조됩니다.
            </p>
          </div>
          <div className="flex items-center gap-3 text-[11px] font-mono text-slate-500 whitespace-nowrap">
            <span>σ: 0 → 1</span>
            <span aria-hidden="true">·</span>
            <span>tanh/C: − ↔ +</span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-separate border-spacing-1 text-xs">
            <thead>
              <tr>
                <th className="text-left font-medium text-slate-500 pb-1.5 pr-2 whitespace-nowrap">
                  은닉 유닛
                </th>
                {columns.map((col) => {
                  const isSel = selectedGate === col.id;
                  return (
                    <th key={col.id} className="pb-1.5 text-center">
                      <button
                        type="button"
                        onClick={() => onSelectGate(col.id)}
                        className={`w-full py-1 px-2 font-mono font-semibold rounded-md transition-colors cursor-pointer ${
                          isSel
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {col.label}
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: H }).map((_, u) => (
                <tr key={u}>
                  <td className="py-1.5 pr-3 whitespace-nowrap">
                    <span className="font-mono text-slate-400 mr-1.5">h{u}</span>
                    <span className="text-slate-700 font-medium">{getHiddenUnitRole(u)}</span>
                  </td>
                  {columns.map((col) => {
                    const val = col.values[u] ?? 0;
                    const bg = col.signed ? getSignedCellBg(val) : getSigmoidCellBg(val);
                    return (
                      <td
                        key={`${u}-${col.id}`}
                        style={{ backgroundColor: bg }}
                        className="text-center font-mono tabular-nums text-[11px] font-medium text-slate-900 py-2 px-1.5 rounded-sm"
                      >
                        {col.signed && val >= 0 ? `+${val.toFixed(2)}` : val.toFixed(2)}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Right: Softmax Fault Classification & Gate Mean Trend */}
      <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col justify-between gap-5">
        <div className="flex flex-col gap-3.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900">LSTM 상태 진단 확률 (Softmax)</h2>
            <span className="text-xs font-mono tabular-nums text-slate-600">
              이상 지수 {(lstm.anomalyScore * 100).toFixed(1)}%
            </span>
          </div>

          <div className="flex flex-col gap-3">
            {CLASS_ITEMS.map((item) => {
              const prob = lstm.diagnosis[item.key];
              const pct = prob * 100;
              const isWinner = lstm.predictedClass === item.key;
              return (
                <div key={item.key} className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className={isWinner ? `font-semibold ${item.textClass}` : 'text-slate-600'}>
                      {isWinner ? `▸ ${item.label}` : item.label}
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900">
                      {pct.toFixed(1)}%
                    </span>
                  </div>
                  <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-150 ${item.barClass}`}
                      style={{ width: `${Math.max(1.5, pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <hr className="border-slate-200/80" />

        {/* Gate Mean Dynamics Sparkline */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-800">게이트 평균 활성 추이 (0.0 ~ 1.0)</span>
            <div className="flex items-center gap-2.5 text-[11px] font-mono">
              <span className="text-blue-700">f̄:{mean(lstm.forgetGate).toFixed(2)}</span>
              <span className="text-teal-700">ī:{mean(lstm.inputGate).toFixed(2)}</span>
              <span className="text-amber-700">ō:{mean(lstm.outputGate).toFixed(2)}</span>
            </div>
          </div>

          <svg
            viewBox={`0 0 ${sparkW} ${sparkH}`}
            className="w-full h-[104px] bg-slate-50 rounded-lg border border-slate-200/70"
            role="img"
            aria-label="망각, 입력, 출력 게이트 평균 추이 그래프"
          >
            <line x1={6} y1={12} x2={sparkW - 6} y2={12} stroke="#E2E8F0" strokeWidth={1} strokeDasharray="2 3" />
            <line x1={6} y1={sparkH / 2} x2={sparkW - 6} y2={sparkH / 2} stroke="#E2E8F0" strokeWidth={1} strokeDasharray="2 3" />
            <line x1={6} y1={sparkH - 14} x2={sparkW - 6} y2={sparkH - 14} stroke="#CBD5E1" strokeWidth={1} />
            <path d={buildGateSpark((s) => mean(s.lstm.forgetGate))} fill="none" stroke="#2563EB" strokeWidth={1.8} />
            <path d={buildGateSpark((s) => mean(s.lstm.inputGate))} fill="none" stroke="#0D9488" strokeWidth={1.8} />
            <path d={buildGateSpark((s) => mean(s.lstm.outputGate))} fill="none" stroke="#D97706" strokeWidth={1.8} />
          </svg>
        </div>
      </div>
    </section>
  );
}
