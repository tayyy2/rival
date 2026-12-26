import { useEffect, useRef } from 'react';
import { Shuffle } from 'lucide-react';
import { getTrait } from '../game/combat/traits';
import { FIGHTER_GROUPS, fightersIn } from '../game/fighterGroups';
import { FIGHTER_CLASSES, FIGHTER_PROFILES, FighterClass, getUltimateDef } from '../game/types';

type Stat = [label: string, value: (c: FighterClass) => number];

const STATS: Stat[] = [
  ['Speed', (c) => FIGHTER_PROFILES[c].speedMul],
  ['Power', (c) => FIGHTER_PROFILES[c].damageMul * FIGHTER_PROFILES[c].poiseMul],
  ['Defence', (c) => FIGHTER_PROFILES[c].maxHp * (1 + (1 - (getTrait(c).blockCost ?? 1)) * 0.3)],
  ['Reach', (c) => FIGHTER_PROFILES[c].rangeMul],
];

/** Every stat runs from the weakest to the strongest fighter, so the bars show how they differ from each other. */
const RANGES = STATS.map(([, value]) => {
  const all = FIGHTER_CLASSES.map(value);
  return [Math.min(...all), Math.max(...all)] as const;
});

const ORDER = FIGHTER_GROUPS.flatMap(fightersIn);

interface ClassGridProps {
  /** 0 = P1 colours, 1 = P2 colours. */
  slot: 0 | 1;
  selected: FighterClass;
  accent: string;
  onSelect: (c: FighterClass) => void;
}

/** The mouse has to lie still on a picture this long (ms) to choose it, so crossing the grid changes nothing. */
const MOUSE_REST = 120;

/** Every fighter on one page, kept together by kind of weapon. Pointing at one chooses it; Random waits for a press. */
export function ClassGrid({ slot, selected, accent, onSelect }: ClassGridProps) {
  const rest = useRef(0);
  useEffect(() => () => window.clearTimeout(rest.current), []);

  const pick = (c: FighterClass) => {
    window.clearTimeout(rest.current);
    if (c !== selected) onSelect(c);
  };
  const point = (c: FighterClass) => {
    window.clearTimeout(rest.current);
    if (c !== selected) rest.current = window.setTimeout(() => onSelect(c), MOUSE_REST);
  };
  const pickRandom = () => {
    const others = FIGHTER_CLASSES.filter((c) => c !== selected);
    onSelect(others[Math.floor(Math.random() * others.length)]);
  };
  const tile = 'class-tile relative aspect-[7/8] rounded border-2';
  return (
    <div className="mb-2 grid grid-cols-6 gap-[3px] md:grid-cols-9" onMouseLeave={() => window.clearTimeout(rest.current)}>
      {ORDER.map((c) => {
        const active = selected === c;
        const { name } = FIGHTER_PROFILES[c];
        return (
          <button
            key={c}
            aria-label={name}
            aria-pressed={active}
            data-name={name}
            data-nav-pick=""
            onClick={() => pick(c)}
            onMouseMove={(e) => {
              if (e.movementX || e.movementY) point(c);
            }}
            className={`${tile} ${active ? 'z-10' : 'border-[#f4efe6]/15 hover:border-[#f4efe6]/70'}`}
            style={active ? { borderColor: accent, boxShadow: `0 0 10px ${accent}99` } : undefined}
          >
            <img
              src={`/assets/portraits/${c}_${slot}.webp`}
              alt=""
              draggable={false}
              className={`h-full w-full rounded-[2px] object-cover ${active ? '' : 'brightness-[.82]'}`}
            />
          </button>
        );
      })}
      <button
        aria-label="Random"
        data-name="Random"
        onClick={pickRandom}
        className={`${tile} flex items-center justify-center border-[#f4efe6]/15 bg-[#211c19] hover:border-[#f4efe6]/70`}
      >
        <Shuffle className="h-4 w-4 text-[#d9a552]" />
      </button>
    </div>
  );
}

export function ClassDetails({ cls, accent }: { cls: FighterClass; accent: string }) {
  const prof = FIGHTER_PROFILES[cls];
  const trait = getTrait(cls);
  return (
    <div className="border-t border-[#f4efe6]/10 pt-1.5">
      <div className="flex items-baseline justify-between gap-2 font-semibold">
        <span className="truncate text-[11px] text-[#ede4d4]/75">
          <span className="font-display mr-1.5 text-xl font-extrabold italic leading-none" style={{ color: accent }}>
            {prof.name}
          </span>
          {prof.role}
        </span>
        <span className="shrink-0 text-[10px] tabular-nums" style={{ color: accent }}>
          {prof.maxHp} HP
        </span>
      </div>
      <div className="truncate text-[10px] text-[#ede4d4]/70">
        {prof.weapon} · Ult: {getUltimateDef(cls).name}
      </div>
      <dl className="mt-1.5 grid grid-cols-[auto_1fr] items-center gap-x-2 gap-y-1">
        {STATS.map(([label, value], i) => {
          const [low, high] = RANGES[i];
          const share = 0.18 + 0.82 * ((value(cls) - low) / (high - low));
          return (
            <div key={label} className="contents">
              <dt className="text-[10px] text-[#ede4d4]/75">{label}</dt>
              <dd className="h-1.5 overflow-hidden rounded-full bg-[#f4efe6]/12">
                <div className="h-full rounded-full transition-[width] duration-300" style={{ width: `${share * 100}%`, backgroundColor: accent }} />
              </dd>
            </div>
          );
        })}
      </dl>
      <p className="mt-1.5 text-[11px] leading-snug text-[#ede4d4]/85">
        <span className="font-bold text-[#ffd166]">{trait.name}.</span> {trait.blurb}
      </p>
    </div>
  );
}
