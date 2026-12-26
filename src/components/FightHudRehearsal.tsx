import { useEffect, useState } from 'react';
import { FighterHudState, HudSnapshot } from '../game/types';
import { GameHud } from './GameHud';

const STEPS = 24;
const STEP_MS = 60;
const nothing = () => {};

const busy = (f: FighterHudState, k: number): FighterHudState => ({
  ...f,
  hp: Math.round(f.maxHp * (1 - k * 0.6)),
  stamina: f.maxStamina * (1 - k),
  focus: k > 0.5 ? f.maxFocus : f.maxFocus * k,
  formName: 'White Crane',
  formRatio: k > 0.3 && k < 0.7 ? 1 - k : 0,
  formReady: k <= 0.3 || k >= 0.7,
  flashCharges: 2,
  flashProgress: k,
  exhausted: k > 0.6,
  guarding: k > 0.3,
  staggered: true,
  roundsWon: 1,
  comboCount: 3,
  comboRank: 'B',
  comboTimerRatio: 1 - k,
  parryFlash: 0.5,
  screenX: 400 + f.id * 200,
  screenY: 300,
  screenVisible: true,
});

/**
 * Shows the fight display once, all but invisible, behind the first menu. A browser that has never drawn it before
 * stops the picture for a fifth of a second at every new kind of text or bar, which would otherwise happen mid-fight.
 */
export function FightHudRehearsal({ hud }: { hud: HudSnapshot }) {
  const [step, setStep] = useState(0);
  const done = step >= STEPS || hud.phase !== 'home';
  useEffect(() => {
    if (done) return;
    const timer = setTimeout(() => setStep(step + 1), STEP_MS);
    return () => clearTimeout(timer);
  }, [step, done]);
  if (done) return null;

  const k = step / STEPS;
  const fight: HudSnapshot = {
    ...hud,
    phase: 'fighting',
    p1: busy(hud.p1, k),
    p2: busy(hud.p2, k),
    callouts: ['17', 'GUARD BREAK'].map((text, i) => ({
      id: i, x: 300 + i * 400, y: 260, text, sub: 'COUNTER', color: i ? '#f05d4f' : '#fb923c', scale: 0.8 + k * 0.6, alpha: 1 - k * 0.8,
    })),
    bannerText: k < 0.5 ? 'Round 1' : 'Fight!',
    bannerSub: 'Ready',
    bannerAlpha: 1 - k * 0.8,
    training: null,
  };
  return (
    <div inert aria-hidden="true" style={{ opacity: 0.01 }}>
      <GameHud
        hud={fight}
        padActive={false}
        onStartMatch={nothing}
        onReturnHome={nothing}
        onResume={nothing}
        onTogglePause={nothing}
        onToggleMute={nothing}
        onSetMode={nothing}
        onSetDifficulty={nothing}
        onSetCameraStyle={nothing}
        onSetStage={nothing}
        onSetFighterClass={nothing}
        onCycleBinding={nothing}
        onSetDummy={nothing}
        onToggleUltimate={nothing}
        onResetTraining={nothing}
      />
    </div>
  );
}
