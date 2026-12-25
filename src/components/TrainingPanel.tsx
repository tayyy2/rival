import { useEffect, useRef } from 'react';
import { RotateCcw, Zap } from 'lucide-react';
import { DummyBehaviour, HudSnapshot, ParryVerdict, TrainingHudState } from '../game/types';
import { getTrait } from '../game/combat/traits';
import { bindingLabel, moveList } from './controls';

const DUMMIES: { id: DummyBehaviour; label: string }[] = [
  { id: 'stand', label: 'Stand' },
  { id: 'guard', label: 'Guard' },
  { id: 'attack', label: 'Attack' },
  { id: 'sweep', label: 'Sweep' },
  { id: 'cpu', label: 'CPU' },
];

const VERDICTS: Record<ParryVerdict, { label: string; color: string }> = {
  perfect: { label: 'Perfect', color: '#ffd166' },
  deflect: { label: 'Deflect', color: '#93c5fd' },
  early: { label: 'Too early', color: '#f59e0b' },
  late: { label: 'Too late', color: '#f05d4f' },
  not_ready: { label: 'Not ready', color: '#cbd5e1' },
};

// Visible span of the parry timeline, ms around contact
const SPAN_FROM = -600;
const SPAN_TO = 250;
const spanPct = (ms: number) => ((Math.min(SPAN_TO, Math.max(SPAN_FROM, ms)) - SPAN_FROM) / (SPAN_TO - SPAN_FROM)) * 100;

function ParryTimeline({ t }: { t: TrainingHudState }) {
  const verdict = t.parry && VERDICTS[t.parry.verdict];
  return (
    <div className="border-t border-[#f4efe6]/10 pt-1.5">
      <div className="flex items-baseline justify-between text-[11px] font-semibold">
        <span className="text-[#ede4d4]/65">Parry timing</span>
        {t.parry && verdict ? (
          <span className="tabular-nums" style={{ color: verdict.color }}>
            {verdict.label} {t.parry.ms > 0 ? '+' : ''}
            {t.parry.ms} ms
          </span>
        ) : (
          <span className="text-[#ede4d4]/45">Parry a swing</span>
        )}
      </div>
      <div className="relative mt-1 h-2.5 overflow-hidden rounded-sm bg-[#0f0c0b]">
        <div
          className="absolute inset-y-0 bg-[#60a5fa]/45"
          style={{ left: `${spanPct(-t.parryWindowMs)}%`, right: `${100 - spanPct(-t.perfectMs)}%` }}
        />
        <div
          className="absolute inset-y-0 bg-[#ffd166]/60"
          style={{ left: `${spanPct(-t.perfectMs)}%`, right: `${100 - spanPct(0)}%` }}
        />
        <div className="absolute inset-y-0 w-0.5 bg-[#f4efe6]" style={{ left: `${spanPct(0)}%` }} />
        {t.parry && verdict && (
          <div
            className="absolute inset-y-0 w-1 -translate-x-1/2"
            style={{ left: `${spanPct(t.parry.ms)}%`, backgroundColor: verdict.color, boxShadow: '0 0 0 1px #0f0c0b' }}
          />
        )}
      </div>
      <div className="relative mt-0.5 h-3 text-[9px] font-semibold text-[#ede4d4]/50">
        <span className="absolute left-0">early</span>
        <span className="absolute -translate-x-1/2" style={{ left: `${spanPct(0)}%` }}>
          contact
        </span>
        <span className="absolute right-0">late</span>
      </div>
    </div>
  );
}

interface TrainingPanelProps {
  hud: HudSnapshot;
  training: TrainingHudState;
  onSetDummy: (b: DummyBehaviour) => void;
  onToggleUltimate: () => void;
  onReset: () => void;
}

export function TrainingPanel({ hud, training: t, onSetDummy, onToggleUltimate, onReset }: TrainingPanelProps) {
  // One listener for the panel's lifetime: a re-render caused by the same key press would drop a fresh one
  const actions = useRef({ onSetDummy, onToggleUltimate, onReset });
  actions.current = { onSetDummy, onToggleUltimate, onReset };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const n = /^Digit([1-7])$/.exec(e.code);
      if (!n) return;
      const i = Number(n[1]) - 1;
      if (i < DUMMIES.length) actions.current.onSetDummy(DUMMIES[i].id);
      else if (i === 5) actions.current.onToggleUltimate();
      else actions.current.onReset();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const paused = hud.phase === 'paused';
  const onPad = hud.p1.binding.startsWith('pad');
  const key = (n: number) => !onPad && <span className="text-[9px] font-bold opacity-50">{n}</span>;
  const trait = getTrait(hud.p1.fighterClass);
  const action =
    'flex items-center justify-center gap-1 rounded-md border px-1.5 py-1 text-[11px] font-semibold transition-colors';

  return (
    <div
      data-nav-scope={paused ? '' : undefined}
      className="pointer-events-auto fixed right-4 top-24 z-30 w-[232px] rounded-xl border border-[#d9a552]/35 bg-[#171311]/88 p-2.5 md:right-8"
    >
      <div className="mb-1.5 flex items-baseline justify-between">
        <span className="font-display text-xl font-extrabold italic leading-none text-[#d9a552]">Dummy</span>
        {onPad && (
          <span className="text-[10px] font-semibold text-[#ede4d4]/55">
            {paused ? 'A Select · B Resume' : 'View Next · R3 Reset'}
          </span>
        )}
      </div>

      <div className="grid grid-cols-3 gap-1">
        {DUMMIES.map((d, i) => (
          <button
            key={d.id}
            aria-pressed={t.dummy === d.id}
            onClick={() => onSetDummy(d.id)}
            className={`flex items-center justify-center gap-1 rounded-md border px-1 py-1 text-[11px] font-semibold transition-colors ${
              t.dummy === d.id
                ? 'border-[#d9a552] bg-[#d9a552] text-[#1a1510]'
                : 'border-[#f4efe6]/10 bg-[#211c19] text-[#f4efe6]/85 hover:border-[#d9a552]/60'
            }`}
          >
            {key(i + 1)}
            {d.label}
          </button>
        ))}
      </div>
      <div className="mt-1 grid grid-cols-2 gap-1">
        <button
          aria-pressed={t.fullUltimate}
          onClick={onToggleUltimate}
          className={`${action} ${
            t.fullUltimate
              ? 'border-[#ffd166] bg-[#ffd166]/18 text-[#ffd166]'
              : 'border-[#f4efe6]/10 bg-[#211c19] text-[#f4efe6]/85 hover:border-[#ffd166]/60'
          }`}
        >
          {key(6)}
          <Zap className="h-3 w-3" />
          Full Ult {t.fullUltimate ? 'On' : 'Off'}
        </button>
        <button
          onClick={onReset}
          className={`${action} border-[#f4efe6]/10 bg-[#211c19] text-[#f4efe6]/85 hover:border-[#d9a552]/60`}
        >
          {key(7)}
          <RotateCcw className="h-3 w-3" />
          Reset
        </button>
      </div>

      {t.dummy === 'sweep' && (
        <div className="mt-1 text-[10px] leading-snug text-[#ede4d4]/65">
          {t.sweepMove
            ? `${t.sweepMove}: jump over it, then strike.`
            : `${hud.p2.className} has no low sweep, so it swings normally.`}
        </div>
      )}
      {t.nextSwing && (
        <div className="mt-1.5 flex items-center gap-2 text-[10px] font-bold">
          <span className="w-10 text-[#f4efe6]/85">{t.nextSwing.label}</span>
          <div className="h-1.5 flex-1 overflow-hidden rounded-sm bg-[#0f0c0b]">
            <div
              className="h-full bg-[#f05d4f]"
              style={{ transformOrigin: 'left', transform: `scaleX(${t.nextSwing.ratio})` }}
            />
          </div>
        </div>
      )}

      <div className="mt-2 grid grid-cols-3 gap-1 border-t border-[#f4efe6]/10 pt-1.5">
        {[
          { label: 'Last hit', value: t.lastDamage },
          { label: 'Combo', value: t.comboHits },
          { label: 'Total', value: t.comboDamage },
        ].map((s) => (
          <div key={s.label}>
            <div className="text-[10px] font-semibold text-[#ede4d4]/55">{s.label}</div>
            <div className="font-display tabular-nums text-2xl font-extrabold leading-none text-[#f8f0df]">{s.value}</div>
          </div>
        ))}
      </div>
      <div className="mb-1.5 mt-0.5 h-3.5 truncate text-[10px] font-semibold text-[#d9a552]">{t.lastMove}</div>

      <ParryTimeline t={t} />

      <div className="mt-1.5 border-t border-[#f4efe6]/10 pt-1.5 text-[10px] leading-snug">
        <span className="font-semibold text-[#2de1c2]">{trait.name}</span>
        <span className="text-[#ede4d4]/75"> · {trait.blurb}</span>
      </div>

      <div className="mt-1.5 border-t border-[#f4efe6]/10 pt-1.5">
        <div className="mb-0.5 text-[10px] font-semibold text-[#ede4d4]/55">Moves · {bindingLabel(hud.p1.binding)}</div>
        {moveList(hud.p1.binding).map((m) => (
          <div key={m.name} className="flex justify-between gap-2 whitespace-nowrap text-[10px] leading-[1.45]">
            <span className="text-[#ede4d4]/75">{m.name}</span>
            <span className="font-semibold text-[#f4efe6]">{m.keys}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
