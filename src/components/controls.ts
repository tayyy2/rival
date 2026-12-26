import { InputBinding } from '../game/types';

interface DeviceKeys {
  move: string;
  light: string;
  heavy: string;
  guard: string;
  parry: string;
  jump: string;
  dodge: string;
  run: string;
  ultimate: string;
}

const PAD_KEYS: DeviceKeys = {
  move: 'Stick',
  light: 'X',
  heavy: 'Y',
  guard: 'RB',
  parry: 'LB',
  jump: 'A',
  dodge: 'B',
  run: 'RT',
  ultimate: 'LT',
};

const KBM_KEYS: DeviceKeys = {
  move: 'WASD',
  light: 'F',
  heavy: 'G',
  guard: 'C',
  parry: 'V',
  jump: 'Space',
  dodge: 'LShift',
  run: 'LShift',
  ultimate: 'R',
};

const ARROW_KEYS: DeviceKeys = {
  move: 'Arrows',
  light: 'I',
  heavy: 'O',
  guard: 'P',
  parry: '[',
  jump: 'Enter',
  dodge: 'RShift',
  run: 'RShift',
  ultimate: 'U',
};

export function keysFor(binding: InputBinding): DeviceKeys {
  if (binding === 'pad0' || binding === 'pad1') return PAD_KEYS;
  return binding === 'arrows' ? ARROW_KEYS : KBM_KEYS;
}

export function bindingLabel(b: InputBinding): string {
  switch (b) {
    case 'kbm':
      return 'WASD + F/G/C';
    case 'arrows':
      return 'Arrows + I/O/P';
    case 'pad0':
      return 'Controller 1';
    case 'pad1':
      return 'Controller 2';
    case 'cpu':
      return 'CPU AI';
  }
}

/** One-line reminder for the bottom of the screen. */
export function controlsLine(binding: InputBinding): string {
  const k = keysFor(binding);
  return [
    `${k.move} Move`,
    `${k.light} Light`,
    `${k.heavy} Heavy`,
    `${k.guard} Guard (+Move Blink, +${k.light} Throw)`,
    `${k.parry} Parry`,
    `${k.jump} Jump`,
    k.run === k.dodge ? `${k.dodge} Dodge (hold Run, when hit Flash)` : `${k.dodge} Dodge (when hit Flash) · ${k.run} Run`,
    `${k.ultimate} Ultimate (+${k.guard} Transform)`,
  ].join(' · ');
}

export function moveList(binding: InputBinding): { name: string; keys: string }[] {
  const k = keysFor(binding);
  const { light: l, heavy: h } = k;
  return [
    { name: 'Combo', keys: `${l} ${l} ${l}` },
    { name: 'Heavy finisher', keys: `${l} ${l} ${h}` },
    { name: 'Rising strike', keys: `${l} ${h}` },
    { name: 'Dash attack', keys: `${k.run === k.dodge ? k.dodge : `${k.run} / ${k.dodge}`}, ${l}` },
    { name: 'Running smash', keys: `${k.run === k.dodge ? k.dodge : k.run}, ${h}` },
    { name: 'Charged heavy', keys: `hold ${h} (full charge breaks guard)` },
    { name: 'Drive / spring back / circle', keys: `${k.move} toward / away / side + ${h}` },
    { name: 'Air attack', keys: `${k.jump}, ${l} / ${h}` },
    { name: 'Leap strike', keys: `${k.jump} over a swing, ${l}` },
    { name: 'Throw', keys: `${k.guard} + ${l}` },
    { name: 'Break a throw', keys: `${k.parry} when grabbed` },
    { name: 'Blink', keys: `${k.guard} + ${k.move}` },
    { name: 'Flash escape (3)', keys: `${k.dodge} while being hit` },
    { name: 'Parry, riposte', keys: `${k.parry}, ${h}` },
    { name: 'Guard · Run', keys: `hold ${k.guard} · hold ${k.run}` },
    { name: 'Ultimate', keys: k.ultimate },
    { name: 'Transform (half meter)', keys: `${k.guard} + ${k.ultimate}` },
  ];
}
