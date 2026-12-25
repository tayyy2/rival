import { useEffect, useState } from 'react';
import { Shuffle } from 'lucide-react';
import { getTrait } from '../game/combat/traits';
import { FIGHTER_GROUPS, GROUP_OF, fightersIn } from '../game/fighterGroups';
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

interface ClassGridProps {
  /** 0 = P1 colours, 1 = P2 colours. */
  slot: 0 | 1;
  selected: FighterClass;
  accent: string;
  onSelect: (c: FighterClass) => void;
}

export function ClassGrid({ slot, selected, accent, onSelect }: ClassGridProps) {
  const [group, setGroup] = useState(GROUP_OF[selected]);
  // A random pick or a rematch may land in another group
  useEffect(() => setGroup(GROUP_OF[selected]), [selected]);

  const pickRandom = () => {
    const others = FIGHTER_CLASSES.filter((c) => c !== selected);
    onSelect(others[Math.floor(Math.random() * others.length)]);
  };
  const tile = 'class-tile relative aspect-[6/7] rounded-md border-2 transition-[border-color,transform] hover:z-10 hover:scale-105';
  return (
    <>
      <div className="mb-1.5 flex flex-wrap justify-between gap-1" role="group" aria-label="Fighter category">
        {FIGHTER_GROUPS.map((g) => (
          <button
            key={g}
            aria-pressed={group === g}
            onClick={() => setGroup(g)}
            className={`rounded px-1.5 py-1 text-[11px] font-semibold leading-none transition-colors ${
              group === g ? 'text-[#1a1510]' : 'bg-[#211c19] text-[#ede4d4]/75 hover:text-[#f4efe6]'
            }`}
            style={group === g ? { backgroundColor: accent } : undefined}
          >
            {g}
          </button>
        ))}
      </div>
      {/* Every group takes the same two rows, so the card keeps its height; the others stay loaded but hidden */}
      {FIGHTER_GROUPS.map((g) => (
        <div key={g} className={group === g ? 'mb-2 grid grid-cols-5 grid-rows-2 gap-1' : 'hidden'}>
          {fightersIn(g).map((c) => {
            const active = selected === c;
            const { name } = FIGHTER_PROFILES[c];
            return (
              <button
                key={c}
                aria-label={name}
                aria-pressed={active}
                data-name={name}
                onClick={() => onSelect(c)}
                className={`${tile} ${active ? 'z-10' : 'border-[#f4efe6]/15 hover:border-[#f4efe6]/70'}`}
                style={active ? { borderColor: accent, boxShadow: `0 0 10px ${accent}99` } : undefined}
              >
                <img
                  src={`/assets/portraits/${c}_${slot}.webp`}
                  alt=""
                  draggable={false}
                  className={`h-full w-full rounded-[4px] object-cover ${active ? '' : 'brightness-[.82]'}`}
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
            <Shuffle className="h-5 w-5 text-[#d9a552]" />
          </button>
        </div>
      ))}
    </>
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
