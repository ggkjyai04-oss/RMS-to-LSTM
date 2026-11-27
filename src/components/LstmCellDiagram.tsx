import { getHiddenUnitRole } from '../simulation/lstmEngine';
import type { GateNodeId, SimulationStep } from '../simulation/types';

interface LstmCellDiagramProps {
  activeStep: SimulationStep;
  selectedGate: GateNodeId;
  onSelectGate: (gate: GateNodeId) => void;
  isRunning: boolean;
}

function mean(arr: number[]): number {
  if (arr.length === 0) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

const GATE_DETAILS: Record<
  GateNodeId,
  {
    title: string;
    symbol: string;
    equation: string;
    range: string;
    description: string;
    accentClass: string;
    barColor: string;
  }
> = {
  forget: {
    title: '망각 게이트 (Forget Gate)',
    symbol: 'f_t',
    equation: 'f_t = σ( W_f · [h_{t-1}, x_t] + b_f )',
    range: '0.00 ~ 1.00',
    description:
      '이전 시점의 셀 상태 C_{t-1} 중 얼마만큼을 유지할지 결정합니다. 1에 가까울수록 과거 진동 이력(예: 누적 베어링 열화)을 오래 보존하고, 0에 가까울수록 과거 상태를 빠르게 잊습니다.',
    accentClass: 'text-blue-700',
    barColor: 'bg-blue-600',
  },
  input: {
    title: '입력 게이트 (Input Gate)',
    symbol: 'i_t',
    equation: 'i_t = σ( W_i · [h_{t-1}, x_t] + b_i )',
    range: '0.00 ~ 1.00',
    description:
      '현재 시점의 3축 RMS 입력에서 생성된 새 정보(C̃_t)를 셀 상태에 얼마나 반영할지 조절합니다. 급격한 진동 상승이나 외란이 들어올 때 열림 정도가 증가합니다.',
    accentClass: 'text-teal-700',
    barColor: 'bg-teal-600',
  },
  candidate: {
    title: '후보 셀 상태 (Candidate Cell)',
    symbol: 'C̃_t',
    equation: 'C̃_t = tanh( W_c · [h_{t-1}, x_t] + b_c )',
    range: '-1.00 ~ +1.00',
    description:
      '현재 3축 RMS 벡터 x_t와 직전 은닉 상태 h_{t-1}을 비선형 tanh로 투영하여, 셀 메모리에 새롭게 기록할 진동 특징 후보 벡터를 생성합니다.',
    accentClass: 'text-indigo-700',
    barColor: 'bg-indigo-600',
  },
  cell: {
    title: '셀 상태 메모리 (Cell State)',
    symbol: 'C_t',
    equation: 'C_t = f_t ⊙ C_{t-1} + i_t ⊙ C̃_t',
    range: '연속 누적 실수',
    description:
      'LSTM 상단을 관통하는 장기 기억 경로입니다. 망각 게이트를 통과한 과거 기억과 입력 게이트를 통과한 현재 진동 정보를 선형 합산하여 기울기 소실 없이 장기 열화 추세를 보존합니다.',
    accentClass: 'text-rose-700',
    barColor: 'bg-rose-600',
  },
  output: {
    title: '출력 게이트 (Output Gate)',
    symbol: 'o_t',
    equation: 'o_t = σ( W_o · [h_{t-1}, x_t] + b_o )',
    range: '0.00 ~ 1.00',
    description:
      '갱신된 장기 메모리 tanh(C_t) 중 현재 시점의 예측 및 상태 진단에 실제로 노출할 성분을 필터링합니다.',
    accentClass: 'text-amber-700',
    barColor: 'bg-amber-600',
  },
  hidden: {
    title: '은닉 상태 출력 (Hidden State)',
    symbol: 'h_t',
    equation: 'h_t = o_t ⊙ tanh( C_t )',
    range: '-1.00 ~ +1.00',
    description:
      '다음 시점의 순환 입력으로 전달되는 동시에, 선형 출력층(W_y)과 Softmax 진단 헤드로 공급되어 다음 스텝 RMS 예측 및 결함 분류를 수행합니다.',
    accentClass: 'text-slate-900',
    barColor: 'bg-slate-800',
  },
};

export function LstmCellDiagram({
  activeStep,
  selectedGate,
  onSelectGate,
  isRunning,
}: LstmCellDiagramProps) {
  const { lstm, rms } = activeStep;

  const meanF = mean(lstm.forgetGate);
  const meanI = mean(lstm.inputGate);
  const meanCand = mean(lstm.candidateCell);
  const meanC = mean(lstm.cellState);
  const meanO = mean(lstm.outputGate);
  const meanH = mean(lstm.hiddenState);

  const selectedMeta = GATE_DETAILS[selectedGate];
  const selectedVector =
    selectedGate === 'forget'
      ? lstm.forgetGate
      : selectedGate === 'input'
      ? lstm.inputGate
      : selectedGate === 'candidate'
      ? lstm.candidateCell
      : selectedGate === 'cell'
      ? lstm.cellState
      : selectedGate === 'output'
      ? lstm.outputGate
      : lstm.hiddenState;

  const isSigned = selectedGate === 'candidate' || selectedGate === 'cell' || selectedGate === 'hidden';
  const maxAbs = Math.max(1, ...selectedVector.map((v) => Math.abs(v)));

  const flowClass = isRunning ? 'signal-flow-line' : '';

  return (
    <section
      id="cell-architecture"
      aria-labelledby="section-cell-heading"
      className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col gap-5 scroll-mt-20"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 id="section-cell-heading" className="text-base font-semibold text-slate-900">
            LSTM 셀 내부 연산 및 신호 흐름도
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            각 게이트 블록을 클릭하면 해당 수식과 은닉 유닛(H={lstm.hiddenState.length})별 실시간 벡터 활성값을 확인할 수 있습니다.
          </p>
        </div>
        <div className="text-xs font-mono tabular-nums text-slate-600 whitespace-nowrap">
          Step t = {activeStep.step} · x_t ∈ ℝ³ → h_t ∈ ℝ^{lstm.hiddenState.length}
        </div>
      </div>

      {/* Interactive SVG Cell Architecture */}
      <div className="w-full overflow-x-auto">
        <svg
          viewBox="0 0 880 340"
          className="w-full min-w-[680px] h-auto select-none"
          role="img"
          aria-label="실시간 LSTM 셀 게이트 아키텍처 다이어그램"
        >
          <defs>
            <marker id="arrow-slate" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#64748B" />
            </marker>
            <marker id="arrow-rose" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#DC2626" />
            </marker>
            <marker id="arrow-blue" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#2563EB" />
            </marker>
          </defs>

          {/* Outer LSTM Cell Boundary */}
          <rect
            x={135}
            y={22}
            width={610}
            height={264}
            rx={16}
            fill="#F8FAFC"
            stroke="#CBD5E1"
            strokeWidth={1.5}
          />
          <text x={155} y={44} className="fill-slate-500 text-[11px] font-semibold">
            LSTM Cell (Time Step t = {activeStep.step})
          </text>

          {/* Cell State Conveyor Line: C_{t-1} -> (x) -> (+) -> C_t */}
          <line x1={38} y1={78} x2={252} y2={78} stroke="#DC2626" strokeWidth={2.5} opacity={0.45} />
          <line
            x1={38}
            y1={78}
            x2={252}
            y2={78}
            stroke="#DC2626"
            strokeWidth={1.5 + meanF * 2.2}
            className={flowClass}
            markerEnd="url(#arrow-rose)"
          />
          <line x1={288} y1={78} x2={456} y2={78} stroke="#DC2626" strokeWidth={2.5} opacity={0.45} />
          <line
            x1={288}
            y1={78}
            x2={456}
            y2={78}
            stroke="#DC2626"
            strokeWidth={1.5 + meanF * 2.2}
            className={flowClass}
            markerEnd="url(#arrow-rose)"
          />
          <line x1={492} y1={78} x2={825} y2={78} stroke="#DC2626" strokeWidth={2.5} opacity={0.45} />
          <line
            x1={492}
            y1={78}
            x2={825}
            y2={78}
            stroke="#DC2626"
            strokeWidth={2 + Math.min(2.2, Math.abs(meanC) * 1.4)}
            className={flowClass}
            markerEnd="url(#arrow-rose)"
          />

          {/* C_{t-1} label */}
          <text x={42} y={66} className="fill-rose-700 text-xs font-mono font-semibold">
            C_&#123;t-1&#125;
          </text>
          <text x={42} y={96} className="fill-slate-500 text-[10px] font-mono">
            μ={mean(lstm.prevCell).toFixed(2)}
          </text>

          {/* C_t output label (Clickable) */}
          <g
            onClick={() => onSelectGate('cell')}
            className="cursor-pointer"
            role="button"
            tabIndex={0}
            onKeyDown={(e) => e.key === 'Enter' && onSelectGate('cell')}
          >
            <rect
              x={768}
              y={54}
              width={96}
              height={48}
              rx={8}
              fill={selectedGate === 'cell' ? '#FEF2F2' : '#FFFFFF'}
              stroke={selectedGate === 'cell' ? '#DC2626' : '#E2E8F0'}
              strokeWidth={selectedGate === 'cell' ? 2 : 1.25}
            />
            <text x={816} y={73} textAnchor="middle" className="fill-rose-700 text-xs font-mono font-semibold">
              C_t
            </text>
            <text x={816} y={91} textAnchor="middle" className="fill-slate-700 text-[11px] font-mono">
              μ={meanC.toFixed(3)}
            </text>
          </g>

          {/* Bottom Concatenation Bus: [h_{t-1}, x_t] */}
          {/* h_{t-1} entry */}
          <line x1={38} y1={248} x2={608} y2={248} stroke="#64748B" strokeWidth={2} />
          <text x={42} y={236} className="fill-slate-700 text-xs font-mono font-semibold">
            h_&#123;t-1&#125;
          </text>
          <text x={42} y={266} className="fill-slate-500 text-[10px] font-mono">
            μ={mean(lstm.prevHidden).toFixed(2)}
          </text>

          {/* x_t (3-Axis RMS) Entry from bottom-left */}
          <path d="M 192 316 L 192 248" fill="none" stroke="#2563EB" strokeWidth={2.5} markerEnd="url(#arrow-blue)" />
          <rect x={108} y={294} width={170} height={38} rx={8} fill="#FFFFFF" stroke="#CBD5E1" strokeWidth={1.25} />
          <text x={193} y={310} textAnchor="middle" className="fill-slate-900 text-[11px] font-semibold">
            입력 x_t (3축 RMS)
          </text>
          <text x={193} y={325} textAnchor="middle" className="fill-blue-700 text-[10px] font-mono">
            [{rms.x.toFixed(1)}, {rms.y.toFixed(1)}, {rms.z.toFixed(1)}] mm/s
          </text>

          {/* Vertical branches from bus to the 4 gates */}
          <line x1={270} y1={248} x2={270} y2={212} stroke="#2563EB" strokeWidth={1.75} />
          <line x1={388} y1={248} x2={388} y2={212} stroke="#0D9488" strokeWidth={1.75} />
          <line x1={474} y1={248} x2={474} y2={212} stroke="#4F46E5" strokeWidth={1.75} />
          <line x1={608} y1={248} x2={608} y2={212} stroke="#D97706" strokeWidth={1.75} />

          {/* Gate 1: Forget Gate (f_t) */}
          <g
            onClick={() => onSelectGate('forget')}
            className="cursor-pointer"
            role="button"
            tabIndex={0}
            onKeyDown={(e) => e.key === 'Enter' && onSelectGate('forget')}
          >
            <rect
              x={226}
              y={156}
              width={88}
              height={56}
              rx={8}
              fill={selectedGate === 'forget' ? '#EFF6FF' : '#FFFFFF'}
              stroke={selectedGate === 'forget' ? '#2563EB' : '#93C5FD'}
              strokeWidth={selectedGate === 'forget' ? 2.2 : 1.4}
            />
            <text x={270} y={175} textAnchor="middle" className="fill-blue-700 text-[11px] font-semibold">
              망각 σ (f_t)
            </text>
            <text x={270} y={193} textAnchor="middle" className="fill-slate-900 text-xs font-mono font-semibold">
              {meanF.toFixed(3)}
            </text>
            {/* Mini fill gauge */}
            <rect x={238} y={200} width={64} height={4} rx={2} fill="#E2E8F0" />
            <rect x={238} y={200} width={Math.max(2, 64 * meanF)} height={4} rx={2} fill="#2563EB" />
          </g>
          {/* Line from f_t up to pointwise multiply on C rail */}
          <line
            x1={270}
            y1={156}
            x2={270}
            y2={98}
            stroke="#2563EB"
            strokeWidth={1.4 + meanF * 2}
            className={flowClass}
          />
          {/* Pointwise Multiply Node (Forget) */}
          <circle cx={270} cy={78} r={16} fill="#FFFFFF" stroke="#DC2626" strokeWidth={1.75} />
          <text x={270} y={83} textAnchor="middle" className="fill-rose-700 text-sm font-mono font-bold">
            ×
          </text>

          {/* Gate 2: Input Gate (i_t) */}
          <g
            onClick={() => onSelectGate('input')}
            className="cursor-pointer"
            role="button"
            tabIndex={0}
            onKeyDown={(e) => e.key === 'Enter' && onSelectGate('input')}
          >
            <rect
              x={344}
              y={156}
              width={88}
              height={56}
              rx={8}
              fill={selectedGate === 'input' ? '#F0FDFA' : '#FFFFFF'}
              stroke={selectedGate === 'input' ? '#0D9488' : '#99F6E4'}
              strokeWidth={selectedGate === 'input' ? 2.2 : 1.4}
            />
            <text x={388} y={175} textAnchor="middle" className="fill-teal-700 text-[11px] font-semibold">
              입력 σ (i_t)
            </text>
            <text x={388} y={193} textAnchor="middle" className="fill-slate-900 text-xs font-mono font-semibold">
              {meanI.toFixed(3)}
            </text>
            <rect x={356} y={200} width={64} height={4} rx={2} fill="#E2E8F0" />
            <rect x={356} y={200} width={Math.max(2, 64 * meanI)} height={4} rx={2} fill="#0D9488" />
          </g>

          {/* Gate 3: Candidate Cell (C~_t) */}
          <g
            onClick={() => onSelectGate('candidate')}
            className="cursor-pointer"
            role="button"
            tabIndex={0}
            onKeyDown={(e) => e.key === 'Enter' && onSelectGate('candidate')}
          >
            <rect
              x={444}
              y={156}
              width={88}
              height={56}
              rx={8}
              fill={selectedGate === 'candidate' ? '#EEF2FF' : '#FFFFFF'}
              stroke={selectedGate === 'candidate' ? '#4F46E5' : '#C7D2FE'}
              strokeWidth={selectedGate === 'candidate' ? 2.2 : 1.4}
            />
            <text x={488} y={175} textAnchor="middle" className="fill-indigo-700 text-[11px] font-semibold">
              후보 tanh (C̃_t)
            </text>
            <text x={488} y={193} textAnchor="middle" className="fill-slate-900 text-xs font-mono font-semibold">
              {meanCand >= 0 ? `+${meanCand.toFixed(3)}` : meanCand.toFixed(3)}
            </text>
            <rect x={456} y={200} width={64} height={4} rx={2} fill="#E2E8F0" />
            <rect
              x={456}
              y={200}
              width={Math.max(2, 64 * ((meanCand + 1) / 2))}
              height={4}
              rx={2}
              fill="#4F46E5"
            />
          </g>

          {/* Combine i_t * C~_t -> + node on Cell State */}
          <path d="M 388 156 L 388 126 L 458 126" fill="none" stroke="#0D9488" strokeWidth={1.4 + meanI * 1.8} className={flowClass} />
          <line x1={474} y1={156} x2={474} y2={140} stroke="#4F46E5" strokeWidth={1.75} />
          <circle cx={474} cy={126} r={13} fill="#FFFFFF" stroke="#0D9488" strokeWidth={1.6} />
          <text x={474} y={130} textAnchor="middle" className="fill-teal-700 text-xs font-mono font-bold">
            ×
          </text>
          <line x1={474} y1={113} x2={474} y2={95} stroke="#DC2626" strokeWidth={1.8} className={flowClass} />

          {/* Pointwise Addition Node (Cell State Update) */}
          <circle cx={474} cy={78} r={16} fill="#FFFFFF" stroke="#DC2626" strokeWidth={1.75} />
          <text x={474} y={83} textAnchor="middle" className="fill-rose-700 text-sm font-mono font-bold">
            +
          </text>

          {/* Gate 4: Output Gate (o_t) */}
          <g
            onClick={() => onSelectGate('output')}
            className="cursor-pointer"
            role="button"
            tabIndex={0}
            onKeyDown={(e) => e.key === 'Enter' && onSelectGate('output')}
          >
            <rect
              x={564}
              y={156}
              width={88}
              height={56}
              rx={8}
              fill={selectedGate === 'output' ? '#FFFBEB' : '#FFFFFF'}
              stroke={selectedGate === 'output' ? '#D97706' : '#FDE68A'}
              strokeWidth={selectedGate === 'output' ? 2.2 : 1.4}
            />
            <text x={608} y={175} textAnchor="middle" className="fill-amber-700 text-[11px] font-semibold">
              출력 σ (o_t)
            </text>
            <text x={608} y={193} textAnchor="middle" className="fill-slate-900 text-xs font-mono font-semibold">
              {meanO.toFixed(3)}
            </text>
            <rect x={576} y={200} width={64} height={4} rx={2} fill="#E2E8F0" />
            <rect x={576} y={200} width={Math.max(2, 64 * meanO)} height={4} rx={2} fill="#D97706" />
          </g>

          {/* Branch down from C_t -> tanh -> pointwise multiply with o_t -> h_t */}
          <line x1={686} y1={78} x2={686} y2={114} stroke="#DC2626" strokeWidth={1.75} />
          <rect x={658} y={114} width={56} height={24} rx={12} fill="#FFFFFF" stroke="#94A3B8" strokeWidth={1.4} />
          <text x={686} y={130} textAnchor="middle" className="fill-slate-700 text-[11px] font-mono font-medium">
            tanh
          </text>
          <line x1={686} y1={138} x2={686} y2={170} stroke="#64748B" strokeWidth={1.75} />

          {/* Output Gate -> multiply */}
          <line x1={652} y1={184} x2={672} y2={184} stroke="#D97706" strokeWidth={1.5 + meanO * 1.6} className={flowClass} />
          <circle cx={686} cy={184} r={14} fill="#FFFFFF" stroke="#0F172A" strokeWidth={1.75} />
          <text x={686} y={189} textAnchor="middle" className="fill-slate-900 text-sm font-mono font-bold">
            ×
          </text>

          {/* h_t Output Path */}
          <line
            x1={700}
            y1={184}
            x2={766}
            y2={184}
            stroke="#0F172A"
            strokeWidth={2}
            className={flowClass}
            markerEnd="url(#arrow-slate)"
          />
          {/* Branch up to Prediction/Classification Readout */}
          <path d="M 730 184 L 730 248 L 766 248" fill="none" stroke="#64748B" strokeWidth={1.5} markerEnd="url(#arrow-slate)" />

          {/* h_t output box (Clickable) */}
          <g
            onClick={() => onSelectGate('hidden')}
            className="cursor-pointer"
            role="button"
            tabIndex={0}
            onKeyDown={(e) => e.key === 'Enter' && onSelectGate('hidden')}
          >
            <rect
              x={768}
              y={158}
              width={96}
              height={52}
              rx={8}
              fill={selectedGate === 'hidden' ? '#F1F5F9' : '#FFFFFF'}
              stroke={selectedGate === 'hidden' ? '#0F172A' : '#CBD5E1'}
              strokeWidth={selectedGate === 'hidden' ? 2.2 : 1.25}
            />
            <text x={816} y={178} textAnchor="middle" className="fill-slate-900 text-xs font-mono font-semibold">
              h_t
            </text>
            <text x={816} y={197} textAnchor="middle" className="fill-slate-700 text-[11px] font-mono">
              μ={meanH.toFixed(3)}
            </text>
          </g>

          {/* Dense Readout box */}
          <rect x={768} y={226} width={96} height={50} rx={8} fill="#FFFFFF" stroke="#E2E8F0" strokeWidth={1.25} />
          <text x={816} y={245} textAnchor="middle" className="fill-slate-600 text-[10px] font-semibold">
            예측 ŷ_&#123;t+1&#125;
          </text>
          <text x={816} y={264} textAnchor="middle" className="fill-rose-700 text-xs font-mono font-semibold">
            {lstm.predictedNextMag.toFixed(2)} mm/s
          </text>
        </svg>
      </div>

      <hr className="border-slate-200/80" />

      {/* Selected Gate Equation & Live Per-Unit Vector Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className={`text-sm font-semibold ${selectedMeta.accentClass}`}>
              {selectedMeta.title}
            </h3>
            <span className="text-[11px] font-mono text-slate-500">범위: {selectedMeta.range}</span>
          </div>
          <div className="font-mono text-xs bg-slate-50 text-slate-900 px-3.5 py-2.5 rounded-lg border border-slate-200/70">
            {selectedMeta.equation}
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">{selectedMeta.description}</p>
        </div>

        <div className="lg:col-span-7 flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-800">
              유닛별 실시간 활성 벡터 ({selectedMeta.symbol})
            </span>
            <span className="font-mono text-[11px] text-slate-500 tabular-nums">
              평균: {mean(selectedVector).toFixed(4)}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-2">
            {selectedVector.map((val, idx) => {
              const pct = isSigned
                ? Math.min(100, (Math.abs(val) / maxAbs) * 100)
                : Math.min(100, Math.max(0, val * 100));
              return (
                <div key={idx} className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-600 truncate pr-2">
                      <span className="font-mono text-slate-400 mr-1">u{idx}</span>
                      {getHiddenUnitRole(idx)}
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900 shrink-0">
                      {val >= 0 && isSigned ? `+${val.toFixed(3)}` : val.toFixed(3)}
                    </span>
                  </div>
                  <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-150 ${
                        isSigned && val < 0 ? 'bg-slate-400' : selectedMeta.barColor
                      }`}
                      style={{ width: `${Math.max(2, pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
