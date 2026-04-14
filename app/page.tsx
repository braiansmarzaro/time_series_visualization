'use client';

import { useRef, useEffect, useState, useCallback, useMemo } from 'react';

/* ─── canvas constants ─────────────────────────────────────────────────── */
const W = 900;   // internal canvas width  (px)
const H = 180;   // internal canvas height (px)
const MID = H / 2;
const SCALE = H * 0.38; // pixels per unit  →  ±1 unit = ±68 px from centre

const BG = '#0f0f23';
const GRID_MAIN = '#2a2a4a';
const GRID_SUB  = '#1a1a35';

/* ─── helpers ──────────────────────────────────────────────────────────── */
const toY  = (v: number) => MID - v * SCALE;
const toV  = (y: number) => (MID - y) / SCALE;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function drawGrid(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, W, H);

  // vertical lines (10 divisions)
  ctx.strokeStyle = GRID_SUB;
  ctx.lineWidth = 1;
  for (let x = 0; x <= W; x += W / 10) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
  }

  // horizontal guides
  for (const v of [-1, -0.5, 0.5, 1]) {
    ctx.strokeStyle = GRID_SUB;
    ctx.beginPath(); ctx.moveTo(0, toY(v)); ctx.lineTo(W, toY(v)); ctx.stroke();
  }

  // centre (zero) line
  ctx.strokeStyle = GRID_MAIN;
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(0, MID); ctx.lineTo(W, MID); ctx.stroke();

  // y-axis labels
  ctx.fillStyle = '#555577';
  ctx.font = '10px monospace';
  for (const v of [-1, -0.5, 0, 0.5, 1]) {
    ctx.fillText(v.toFixed(1), 4, toY(v) - 3);
  }
}

function drawLine(ctx: CanvasRenderingContext2D, values: number[], color: string, lineWidth = 2) {
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  for (let x = 0; x < values.length; x++) {
    const y = toY(values[x]);
    if (x === 0) { ctx.moveTo(x, y); } else { ctx.lineTo(x, y); }
  }
  ctx.stroke();
}

/* ─── DrawableCanvas ───────────────────────────────────────────────────── */
interface DrawableCanvasProps {
  values: number[];
  onChange: (v: number[]) => void;
  color: string;
  label: string;
}

function DrawableCanvas({ values, onChange, color, label }: DrawableCanvasProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const lastX = useRef<number | null>(null);
  const lastY = useRef<number | null>(null);

  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    drawGrid(ctx);
    drawLine(ctx, values, color, 2.5);
    ctx.fillStyle = color;
    ctx.font = 'bold 12px monospace';
    ctx.fillText(label, 10, 20);
    ctx.fillStyle = '#555577';
    ctx.font = '11px monospace';
    ctx.fillText('draw freely →', W - 100, 20);
  }, [values, color, label]);

  const getPos = useCallback((e: React.MouseEvent | React.TouchEvent) => {
    const canvas = ref.current!;
    const rect = canvas.getBoundingClientRect();
    const sx = W / rect.width;
    const sy = H / rect.height;
    let clientX: number, clientY: number;
    if ('touches' in e) {
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else {
      clientX = e.clientX;
      clientY = e.clientY;
    }
    return {
      x: Math.round((clientX - rect.left) * sx),
      y: (clientY - rect.top) * sy,
    };
  }, []);

  const applyDraw = useCallback((x: number, y: number, prev: number[]) => {
    const next = [...prev];
    const x0 = lastX.current ?? x;
    const y0 = lastY.current ?? y;
    const steps = Math.abs(x - x0);
    if (steps === 0) {
      if (x >= 0 && x < W) next[x] = clamp(toV(y), -1.2, 1.2);
    } else {
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const xi = Math.round(x0 + (x - x0) * t);
        const yi = y0 + (y - y0) * t;
        if (xi >= 0 && xi < W) next[xi] = clamp(toV(yi), -1.2, 1.2);
      }
    }
    lastX.current = x;
    lastY.current = y;
    return next;
  }, []);

  const onDown = useCallback((e: React.MouseEvent) => {
    drawing.current = true;
    const { x, y } = getPos(e);
    lastX.current = null; lastY.current = null;
    onChange(applyDraw(x, y, values));
  }, [values, onChange, getPos, applyDraw]);

  const onMove = useCallback((e: React.MouseEvent) => {
    if (!drawing.current) return;
    const { x, y } = getPos(e);
    onChange(applyDraw(x, y, values));
  }, [values, onChange, getPos, applyDraw]);

  const onUp = useCallback(() => { drawing.current = false; }, []);

  return (
    <canvas
      ref={ref}
      width={W}
      height={H}
      className="w-full rounded-lg cursor-crosshair select-none"
      onMouseDown={onDown}
      onMouseMove={onMove}
      onMouseUp={onUp}
      onMouseLeave={onUp}
    />
  );
}

/* ─── ReadonlyCanvas ───────────────────────────────────────────────────── */
interface Series { values: number[]; color: string; label: string; width?: number }

function ReadonlyCanvas({ series }: { series: Series[] }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    drawGrid(ctx);
    series.forEach((s) => drawLine(ctx, s.values, s.color, s.width ?? 2));

    // legend
    let lx = 10;
    ctx.font = 'bold 12px monospace';
    series.forEach((s) => {
      ctx.fillStyle = s.color;
      ctx.fillText(s.label, lx, 20);
      lx += ctx.measureText(s.label).width + 18;
    });
  }, [series]);

  return <canvas ref={ref} width={W} height={H} className="w-full rounded-lg" />;
}

/* ─── seasonal computation ─────────────────────────────────────────────── */
function computeSeasonal(
  type: 'sine' | 'sawtooth',
  amplitude: number,
  cycles: number,
  phase: number,
): number[] {
  return Array.from({ length: W }, (_, i) => {
    const t = (i / W) * cycles * Math.PI * 2 + phase;
    if (type === 'sine') {
      return amplitude * Math.sin(t);
    } else {
      const norm = (((i / W) * cycles + phase / (Math.PI * 2)) % 1 + 1) % 1;
      return amplitude * (2 * norm - 1);
    }
  });
}

/* ─── Panel wrapper ────────────────────────────────────────────────────── */
function Panel({ title, color, children }: { title: string; color: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border p-4 flex flex-col gap-3" style={{ borderColor: color + '44', background: '#12122299' }}>
      <h2 className="text-lg font-bold font-mono" style={{ color }}>{title}</h2>
      {children}
    </div>
  );
}

/* ─── Main page ────────────────────────────────────────────────────────── */
export default function Home() {
  const [trend,    setTrend]    = useState<number[]>(() => new Array(W).fill(0));
  const [residual, setResidual] = useState<number[]>(() => new Array(W).fill(0));

  const [seasonType, setSeasonType] = useState<'sine' | 'sawtooth'>('sine');
  const [amplitude,  setAmplitude]  = useState(0.35);
  const [cycles,     setCycles]     = useState(4);
  const [phase,      setPhase]      = useState(0);

  const seasonal = useMemo(
    () => computeSeasonal(seasonType, amplitude, cycles, phase),
    [seasonType, amplitude, cycles, phase],
  );

  const final = useMemo(
    () => Array.from({ length: W }, (_, i) => trend[i] + seasonal[i] + residual[i]),
    [trend, seasonal, residual],
  );

  const finalSeries = useMemo<Series[]>(() => [
    { values: trend,    color: '#60a5fa55', label: 'T(t)', width: 1.5 },
    { values: seasonal, color: '#4ade8055', label: 'S(t)', width: 1.5 },
    { values: residual, color: '#fb923c55', label: 'R(t)', width: 1.5 },
    { values: final,    color: '#e879f9',   label: 'Y(t)', width: 3   },
  ], [trend, seasonal, residual, final]);

  const seasonalSeries = useMemo<Series[]>(() => [
    { values: seasonal, color: '#4ade80', label: 'S(t)', width: 2.5 },
  ], [seasonal]);

  return (
    <main className="min-h-screen" style={{ background: BG, color: '#dde' }}>
      <div className="max-w-5xl mx-auto px-4 py-8 flex flex-col gap-6">

        {/* header */}
        <div className="text-center">
          <h1 className="text-3xl font-bold font-mono mb-1" style={{ color: '#c8b8ff' }}>
            Time Series Decomposition
          </h1>
          <p className="font-mono text-sm" style={{ color: '#7777aa' }}>
            Y(t) = T(t) &nbsp;+&nbsp; S(t) &nbsp;+&nbsp; R(t)
          </p>
        </div>

        {/* ── Trend ─────────────────────────────────────────── */}
        <Panel title="① Trend  T(t)" color="#60a5fa">
          <p className="text-xs font-mono" style={{ color: '#8888bb' }}>
            Hand-draw the long-term direction of the series.
          </p>
          <DrawableCanvas
            values={trend}
            onChange={setTrend}
            color="#60a5fa"
            label="T(t) — trend"
          />
          <div className="flex gap-3">
            <button
              onClick={() => setTrend(new Array(W).fill(0))}
              className="px-3 py-1 rounded font-mono text-sm"
              style={{ background: '#60a5fa22', border: '1px solid #60a5fa66', color: '#60a5fa' }}
            >
              Clear trend
            </button>
          </div>
        </Panel>

        {/* ── Seasonal ──────────────────────────────────────── */}
        <Panel title="② Seasonal  S(t)" color="#4ade80">
          <p className="text-xs font-mono" style={{ color: '#8888bb' }}>
            Choose the seasonal pattern and adjust its parameters.
          </p>

          {/* type buttons */}
          <div className="flex gap-3 flex-wrap">
            {(['sine', 'sawtooth'] as const).map((t) => (
              <button
                key={t}
                onClick={() => setSeasonType(t)}
                className="px-4 py-1.5 rounded font-mono text-sm capitalize transition-all"
                style={{
                  background:    seasonType === t ? '#4ade8033' : 'transparent',
                  border:        `1px solid ${seasonType === t ? '#4ade80' : '#4ade8044'}`,
                  color:         seasonType === t ? '#4ade80' : '#6677aa',
                  fontWeight:    seasonType === t ? 700 : 400,
                }}
              >
                {t === 'sine' ? '〜 Sine' : '⊿ Sawtooth'}
              </button>
            ))}
          </div>

          {/* sliders */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {[
              { label: 'Amplitude', value: amplitude, setter: setAmplitude, min: 0, max: 1,    step: 0.01 },
              { label: 'Cycles',    value: cycles,    setter: setCycles,    min: 1, max: 24,   step: 0.5  },
              { label: 'Phase',     value: phase,     setter: setPhase,     min: 0, max: 6.28, step: 0.05 },
            ].map(({ label, value, setter, min, max, step }) => (
              <div key={label} className="flex flex-col gap-1">
                <label className="font-mono text-xs" style={{ color: '#8888bb' }}>
                  {label}: <span style={{ color: '#4ade80' }}>{value.toFixed(label === 'Cycles' ? 1 : 2)}</span>
                </label>
                <input
                  type="range" min={min} max={max} step={step} value={value}
                  onChange={(e) => setter(+e.target.value)}
                  className="w-full accent-green-400"
                />
              </div>
            ))}
          </div>

          <ReadonlyCanvas series={seasonalSeries} />
        </Panel>

        {/* ── Residual ──────────────────────────────────────── */}
        <Panel title="③ Residual  R(t)" color="#fb923c">
          <p className="text-xs font-mono" style={{ color: '#8888bb' }}>
            Hand-draw irregular noise or unexplained variation.
          </p>
          <DrawableCanvas
            values={residual}
            onChange={setResidual}
            color="#fb923c"
            label="R(t) — residual"
          />
          <div className="flex gap-3">
            <button
              onClick={() => setResidual(new Array(W).fill(0))}
              className="px-3 py-1 rounded font-mono text-sm"
              style={{ background: '#fb923c22', border: '1px solid #fb923c66', color: '#fb923c' }}
            >
              Clear residual
            </button>
          </div>
        </Panel>

        {/* ── Final ─────────────────────────────────────────── */}
        <Panel title="④ Final  Y(t) = T(t) + S(t) + R(t)" color="#e879f9">
          <p className="text-xs font-mono" style={{ color: '#8888bb' }}>
            Composed signal showing all three components and their sum.
          </p>
          <ReadonlyCanvas series={finalSeries} />
          <div className="flex gap-6 flex-wrap">
            {[
              { label: 'T(t) trend',    color: '#60a5fa' },
              { label: 'S(t) seasonal', color: '#4ade80' },
              { label: 'R(t) residual', color: '#fb923c' },
              { label: 'Y(t) total',    color: '#e879f9' },
            ].map(({ label, color }) => (
              <span key={label} className="font-mono text-xs flex items-center gap-1.5">
                <span className="inline-block w-5 h-1 rounded" style={{ background: color }} />
                {label}
              </span>
            ))}
          </div>
          <button
            onClick={() => { setTrend(new Array(W).fill(0)); setResidual(new Array(W).fill(0)); setAmplitude(0.35); setCycles(4); setPhase(0); setSeasonType('sine'); }}
            className="self-start px-3 py-1 rounded font-mono text-sm"
            style={{ background: '#e879f922', border: '1px solid #e879f966', color: '#e879f9' }}
          >
            Reset all
          </button>
        </Panel>

      </div>
    </main>
  );
}
