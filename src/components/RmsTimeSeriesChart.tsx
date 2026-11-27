import { useMemo, useState } from 'react';
import type { SimulationStep } from '../simulation/types';

interface RmsTimeSeriesChartProps {
  history: SimulationStep[];
  activeStep: SimulationStep;
  windowSize: number;
  onSelectStep: (step: number) => void;
}

const CHART_W = 820;
const CHART_H = 260;
const PAD = { top: 20, right: 24, bottom: 32, left: 48 };

export function RmsTimeSeriesChart({
  history,
  activeStep,
  windowSize,
  onSelectStep,
}: RmsTimeSeriesChartProps) {
  const [showX, setShowX] = useState(true);
  const [showY, setShowY] = useState(true);
  const [showZ, setShowZ] = useState(true);
  const [showMag, setShowMag] = useState(true);
  const [showPred, setShowPred] = useState(true);
  const [showIso, setShowIso] = useState(true);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const visibleHistory = useMemo(() => history.slice(-48), [history]);

  const maxVal = useMemo(() => {
    let peak = 8.5;
    for (const item of visibleHistory) {
      peak = Math.max(
        peak,
        item.rms.x,
        item.rms.y,
        item.rms.z,
        item.rmsMag,
        item.lstm.predictedNextMag
      );
    }
    return Math.ceil(peak / 2) * 2;
  }, [visibleHistory]);

  const innerW = CHART_W - PAD.left - PAD.right;
  const innerH = CHART_H - PAD.top - PAD.bottom;

  const xPos = (idx: number) => {
    const denom = Math.max(1, visibleHistory.length - 1);
    return PAD.left + (idx / denom) * innerW;
  };

  const yPos = (val: number) => {
    const clamped = Math.max(0, Math.min(maxVal, val));
    return PAD.top + innerH - (clamped / maxVal) * innerH;
  };

  const buildPath = (extractor: (item: SimulationStep) => number) => {
    if (visibleHistory.length === 0) return '';
    return visibleHistory
      .map((item, idx) => `${idx === 0 ? 'M' : 'L'} ${xPos(idx).toFixed(1)} ${yPos(extractor(item)).toFixed(1)}`)
      .join(' ');
  };

  // Shift prediction curve by +1 step so predictedNextMag(t-1) aligns directly with actual rmsMag(t)
  const predPath = useMemo(() => {
    if (visibleHistory.length < 2) return '';
    return visibleHistory
      .slice(0, -1)
      .map((item, idx) => {
        const px = xPos(idx + 1);
        const py = yPos(item.lstm.predictedNextMag);
        return `${idx === 0 ? 'M' : 'L'} ${px.toFixed(1)} ${py.toFixed(1)}`;
      })
      .join(' ');
  }, [visibleHistory, maxVal]);

  const yTicks = useMemo(() => {
    const ticks: number[] = [];
    const step = maxVal / 4;
    for (let i = 0; i <= 4; i++) ticks.push(i * step);
    return ticks;
  }, [maxVal]);

  const inspected = hoverIdx !== null && visibleHistory[hoverIdx] ? visibleHistory[hoverIdx] : activeStep;

  // Mini raw waveform plot (N samples -> RMS integration preview)
  const rawW = 360;
  const rawH = 88;
  const rawPeak = useMemo(() => {
    let m = 2.0;
    const { x, y, z } = activeStep.rawWindow;
    for (let i = 0; i < x.length; i++) {
      m = Math.max(m, Math.abs(x[i]), Math.abs(y[i]), Math.abs(z[i]));
    }
    return m * 1.15;
  }, [activeStep]);

  const buildRawPath = (samples: number[]) => {
    if (samples.length < 2) return '';
    const denom = samples.length - 1;
    return samples
      .map((val, i) => {
        const px = (i / denom) * rawW;
        const py = rawH / 2 - (val / rawPeak) * (rawH * 0.44);
        return `${i === 0 ? 'M' : 'L'} ${px.toFixed(1)} ${py.toFixed(1)}`;
      })
      .join(' ');
  };

  const handleSvgMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (visibleHistory.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * CHART_W;
    const clamped = Math.max(PAD.left, Math.min(CHART_W - PAD.right, relX));
    const ratio = (clamped - PAD.left) / innerW;
    const idx = Math.round(ratio * (visibleHistory.length - 1));
    setHoverIdx(Math.max(0, Math.min(visibleHistory.length - 1, idx)));
  };

  const handleSvgClick = () => {
    if (hoverIdx !== null && visibleHistory[hoverIdx]) {
      onSelectStep(visibleHistory[hoverIdx].step);
    }
  };

  return (
    <section
      id="timeseries"
      aria-labelledby="section-timeseries-heading"
      className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col gap-5 scroll-mt-20"
    >
      {/* Header & Channel Toggles */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 id="section-timeseries-heading" className="text-base font-semibold text-slate-900">
            3축 진동 RMS 입력 및 LSTM 예측 시계열
          </h2>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 mt-0.5">
            <span>윈도우 표본 N = {windowSize}</span>
            <span aria-hidden="true">·</span>
            <span>실선: 계측 RMS</span>
            <span aria-hidden="true">·</span>
            <span>점선: LSTM 1-스텝 예측</span>
            <span aria-hidden="true">·</span>
            <span>그래프 클릭 시 해당 시점 고정 탐색</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { label: 'X축', active: showX, toggle: () => setShowX((v) => !v), color: 'bg-blue-600' },
            { label: 'Y축', active: showY, toggle: () => setShowY((v) => !v), color: 'bg-teal-600' },
            { label: 'Z축', active: showZ, toggle: () => setShowZ((v) => !v), color: 'bg-amber-600' },
            { label: '합성 RMS', active: showMag, toggle: () => setShowMag((v) => !v), color: 'bg-slate-800' },
            { label: 'LSTM 예측', active: showPred, toggle: () => setShowPred((v) => !v), color: 'bg-rose-600' },
            { label: 'ISO 기준선', active: showIso, toggle: () => setShowIso((v) => !v), color: 'bg-slate-400' },
          ].map((btn) => (
            <button
              key={btn.label}
              type="button"
              onClick={btn.toggle}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                btn.active
                  ? 'bg-slate-50 border-slate-300 text-slate-900'
                  : 'bg-white border-slate-200 text-slate-400 hover:text-slate-600'
              }`}
            >
              <span className={`w-2.5 h-0.5 ${btn.active ? btn.color : 'bg-slate-300'}`} aria-hidden="true" />
              <span>{btn.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Live Crosshair Readout Ribbon */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2 bg-slate-50 rounded-lg text-xs font-mono tabular-nums">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-700">
          <span className="font-semibold text-slate-900">
            t = {inspected.step} ({inspected.timestampSec.toFixed(2)}s)
          </span>
          <span className="text-blue-700">X: {inspected.rms.x.toFixed(3)}</span>
          <span className="text-teal-700">Y: {inspected.rms.y.toFixed(3)}</span>
          <span className="text-amber-700">Z: {inspected.rms.z.toFixed(3)}</span>
          <span className="text-slate-900 font-semibold">합성: {inspected.rmsMag.toFixed(3)} mm/s</span>
        </div>
        <div className="flex items-center gap-3 text-slate-600">
          <span className="text-rose-700 font-semibold">
            예측 ŷ(t+1): {inspected.lstm.predictedNextMag.toFixed(3)} mm/s
          </span>
          <span aria-hidden="true">·</span>
          <span>오차 |e|: {inspected.predictionErrorMag.toFixed(3)}</span>
        </div>
      </div>

      {/* Main SVG Time-Series Chart */}
      <div className="w-full overflow-hidden">
        <svg
          viewBox={`0 0 ${CHART_W} ${CHART_H}`}
          className="w-full h-auto cursor-crosshair select-none"
          role="img"
          aria-label="3축 진동 RMS 및 LSTM 예측 시계열 차트"
          onMouseMove={handleSvgMouseMove}
          onMouseLeave={() => setHoverIdx(null)}
          onClick={handleSvgClick}
        >
          {/* Horizontal grid lines */}
          {yTicks.map((tick) => {
            const y = yPos(tick);
            return (
              <g key={tick}>
                <line x1={PAD.left} y1={y} x2={CHART_W - PAD.right} y2={y} stroke="#EEF2F6" strokeWidth={1} />
                <text
                  x={PAD.left - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-400 text-[10px] font-mono"
                >
                  {tick.toFixed(1)}
                </text>
              </g>
            );
          })}

          {/* Y axis unit label */}
          <text x={12} y={PAD.top - 6} className="fill-slate-500 text-[10px] font-mono">
            mm/s
          </text>

          {/* ISO 10816-3 reference thresholds */}
          {showIso &&
            [
              { val: 2.2, label: 'ISO B (2.2)', color: '#D97706' },
              { val: 4.5, label: 'ISO C (4.5)', color: '#EA580C' },
              { val: 7.1, label: 'ISO D (7.1)', color: '#DC2626' },
            ]
              .filter((t) => t.val <= maxVal)
              .map((ref) => {
                const y = yPos(ref.val);
                return (
                  <g key={ref.label}>
                    <line
                      x1={PAD.left}
                      y1={y}
                      x2={CHART_W - PAD.right}
                      y2={y}
                      stroke={ref.color}
                      strokeWidth={1}
                      strokeDasharray="3 4"
                      opacity={0.55}
                    />
                    <text
                      x={CHART_W - PAD.right - 2}
                      y={y - 4}
                      textAnchor="end"
                      fill={ref.color}
                      className="text-[9px] font-mono"
                      opacity={0.85}
                    >
                      {ref.label}
                    </text>
                  </g>
                );
              })}

          {/* Shock highlight bands */}
          {visibleHistory.map((item, idx) =>
            item.shockActive ? (
              <rect
                key={`shock-${item.step}`}
                x={xPos(idx) - 6}
                y={PAD.top}
                width={12}
                height={innerH}
                fill="#FEF3C7"
                opacity={0.65}
              />
            ) : null
          )}

          {/* X, Y, Z RMS lines */}
          {showX && (
            <path d={buildPath((d) => d.rms.x)} fill="none" stroke="#2563EB" strokeWidth={1.75} />
          )}
          {showY && (
            <path d={buildPath((d) => d.rms.y)} fill="none" stroke="#0D9488" strokeWidth={1.75} />
          )}
          {showZ && (
            <path d={buildPath((d) => d.rms.z)} fill="none" stroke="#D97706" strokeWidth={1.75} />
          )}

          {/* Total RMS Magnitude */}
          {showMag && (
            <path d={buildPath((d) => d.rmsMag)} fill="none" stroke="#0F172A" strokeWidth={2.2} />
          )}

          {/* LSTM Predicted Next-Step Magnitude (Dashed Crimson) */}
          {showPred && predPath && (
            <path
              d={predPath}
              fill="none"
              stroke="#DC2626"
              strokeWidth={2}
              strokeDasharray="5 4"
            />
          )}

          {/* X-axis baseline & step ticks */}
          <line
            x1={PAD.left}
            y1={CHART_H - PAD.bottom}
            x2={CHART_W - PAD.right}
            y2={CHART_H - PAD.bottom}
            stroke="#CBD5E1"
            strokeWidth={1}
          />
          {visibleHistory.map((item, idx) => {
            if (visibleHistory.length > 10 && idx % 8 !== 0 && idx !== visibleHistory.length - 1) {
              return null;
            }
            return (
              <text
                key={`xtick-${item.step}`}
                x={xPos(idx)}
                y={CHART_H - 10}
                textAnchor="middle"
                className="fill-slate-400 text-[10px] font-mono"
              >
                t={item.step}
              </text>
            );
          })}

          {/* Selected / Active step vertical marker */}
          {(() => {
            const activeIdx = visibleHistory.findIndex((d) => d.step === activeStep.step);
            if (activeIdx === -1) return null;
            const ax = xPos(activeIdx);
            return (
              <g>
                <line
                  x1={ax}
                  y1={PAD.top}
                  x2={ax}
                  y2={CHART_H - PAD.bottom}
                  stroke="#2563EB"
                  strokeWidth={1.25}
                  strokeDasharray="2 2"
                />
                {showMag && (
                  <circle cx={ax} cy={yPos(activeStep.rmsMag)} r={4} fill="#0F172A" stroke="#FFFFFF" strokeWidth={1.5} />
                )}
              </g>
            );
          })()}

          {/* Hover crosshair */}
          {hoverIdx !== null && visibleHistory[hoverIdx] && (
            <g>
              <line
                x1={xPos(hoverIdx)}
                y1={PAD.top}
                x2={xPos(hoverIdx)}
                y2={CHART_H - PAD.bottom}
                stroke="#64748B"
                strokeWidth={1}
              />
              {showX && (
                <circle
                  cx={xPos(hoverIdx)}
                  cy={yPos(visibleHistory[hoverIdx].rms.x)}
                  r={3.5}
                  fill="#2563EB"
                  stroke="#FFFFFF"
                  strokeWidth={1.2}
                />
              )}
              {showY && (
                <circle
                  cx={xPos(hoverIdx)}
                  cy={yPos(visibleHistory[hoverIdx].rms.y)}
                  r={3.5}
                  fill="#0D9488"
                  stroke="#FFFFFF"
                  strokeWidth={1.2}
                />
              )}
              {showZ && (
                <circle
                  cx={xPos(hoverIdx)}
                  cy={yPos(visibleHistory[hoverIdx].rms.z)}
                  r={3.5}
                  fill="#D97706"
                  stroke="#FFFFFF"
                  strokeWidth={1.2}
                />
              )}
            </g>
          )}
        </svg>
      </div>

      <hr className="border-slate-200/80" />

      {/* Raw 3-Axis Waveform -> RMS Extraction Bridge */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
        <div className="md:col-span-7 flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-800">
              원시 3축 가속·속도 파형 윈도우 (Step t={activeStep.step}, N={activeStep.rawWindow.x.length})
            </span>
            <span className="font-mono text-[11px] text-slate-500">
              Peak ±{rawPeak.toFixed(1)} mm/s
            </span>
          </div>
          <svg
            viewBox={`0 0 ${rawW} ${rawH}`}
            className="w-full h-[88px] bg-slate-50 rounded-lg border border-slate-200/70"
            role="img"
            aria-label="현재 윈도우의 원시 3축 진동 파형"
          >
            <line x1={0} y1={rawH / 2} x2={rawW} y2={rawH / 2} stroke="#CBD5E1" strokeWidth={1} strokeDasharray="3 3" />
            <path d={buildRawPath(activeStep.rawWindow.x)} fill="none" stroke="#2563EB" strokeWidth={1.5} opacity={0.9} />
            <path d={buildRawPath(activeStep.rawWindow.y)} fill="none" stroke="#0D9488" strokeWidth={1.4} opacity={0.85} />
            <path d={buildRawPath(activeStep.rawWindow.z)} fill="none" stroke="#D97706" strokeWidth={1.4} opacity={0.85} />
          </svg>
        </div>

        <div className="md:col-span-5 flex flex-col gap-2 text-xs">
          <div className="font-semibold text-slate-800">실효값(RMS) 정규화 입력 벡터 x_t</div>
          <div className="font-mono text-[11px] text-slate-600 bg-slate-50 px-3 py-2 rounded-lg leading-relaxed">
            <div>RMS_k = √( (1/N) · Σ a_k[n]² )</div>
            <div className="mt-1 text-slate-900 font-medium tabular-nums">
              x_t = [{activeStep.lstm.inputNorm[0].toFixed(3)}, {activeStep.lstm.inputNorm[1].toFixed(3)},{' '}
              {activeStep.lstm.inputNorm[2].toFixed(3)}]ᵀ
            </div>
          </div>
          <p className="text-[11px] text-slate-500 leading-relaxed">
            각 축의 원시 파형 윈도우에서 계산된 실효값(mm/s)은 기준 스케일(8.0 mm/s)로 정규화되어 LSTM 셀의 3차원 입력 벡터로 전달됩니다.
          </p>
        </div>
      </div>
    </section>
  );
}
