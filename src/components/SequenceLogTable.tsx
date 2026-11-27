import { getSeverityMeta } from '../simulation/vibrationEngine';
import type { SimulationStep } from '../simulation/types';

interface SequenceLogTableProps {
  history: SimulationStep[];
  inspectedStepNumber: number | null;
  onSelectStep: (step: number) => void;
  onReturnLive: () => void;
}

function mean(arr: number[]): number {
  if (arr.length === 0) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

export function SequenceLogTable({
  history,
  inspectedStepNumber,
  onSelectStep,
  onReturnLive,
}: SequenceLogTableProps) {
  const rows = [...history].reverse().slice(0, 14);

  return (
    <section
      id="sequence-log"
      aria-labelledby="section-log-heading"
      className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col gap-4 scroll-mt-20"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 id="section-log-heading" className="text-base font-semibold text-slate-900">
            시퀀스 연산 로그
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            행을 선택하면 해당 타임스텝의 RMS 입력과 LSTM 내부 셀 상태를 고정하여 검토할 수 있습니다.
          </p>
        </div>

        {inspectedStepNumber !== null && (
          <button
            type="button"
            onClick={onReturnLive}
            className="px-3.5 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            실시간 추적 복귀 (고정됨: t={inspectedStepNumber})
          </button>
        )}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-slate-500 font-medium">
              <th className="py-2.5 pr-3 whitespace-nowrap">스텝</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">RMS_X</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">RMS_Y</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">RMS_Z</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">합성 RMS</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">예측 ŷ(t+1)</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">평균 f_t</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">평균 i_t</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">평균 C_t</th>
              <th className="py-2.5 pl-3 text-right whitespace-nowrap">ISO 판정</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
            {rows.map((row) => {
              const sev = getSeverityMeta(row.isoSeverity);
              const isSelected = inspectedStepNumber === row.step;
              return (
                <tr
                  key={row.step}
                  onClick={() => onSelectStep(row.step)}
                  className={`cursor-pointer transition-colors ${
                    isSelected ? 'bg-blue-50/80' : 'hover:bg-slate-50'
                  }`}
                >
                  <td className="py-2.5 pr-3 font-semibold text-slate-900 whitespace-nowrap">
                    t={row.step}
                    {row.shockActive && (
                      <span className="ml-1.5 font-sans text-[11px] font-medium text-amber-700">
                        충격
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-right text-blue-700">{row.rms.x.toFixed(3)}</td>
                  <td className="py-2.5 px-3 text-right text-teal-700">{row.rms.y.toFixed(3)}</td>
                  <td className="py-2.5 px-3 text-right text-amber-700">{row.rms.z.toFixed(3)}</td>
                  <td className="py-2.5 px-3 text-right font-semibold text-slate-900">
                    {row.rmsMag.toFixed(3)}
                  </td>
                  <td className="py-2.5 px-3 text-right text-rose-700">
                    {row.lstm.predictedNextMag.toFixed(3)}
                  </td>
                  <td className="py-2.5 px-3 text-right text-slate-700">
                    {mean(row.lstm.forgetGate).toFixed(3)}
                  </td>
                  <td className="py-2.5 px-3 text-right text-slate-700">
                    {mean(row.lstm.inputGate).toFixed(3)}
                  </td>
                  <td className="py-2.5 px-3 text-right text-slate-700">
                    {mean(row.lstm.cellState).toFixed(3)}
                  </td>
                  <td className={`py-2.5 pl-3 text-right font-sans font-medium whitespace-nowrap ${sev.textClass}`}>
                    {sev.glyph} {sev.label}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
