import { useEffect, useRef, useState } from 'react';
import { StrikeboundEngine } from './game/core/engine';
import { FighterHudState, HudSnapshot } from './game/types';
import { FightHudRehearsal } from './components/FightHudRehearsal';
import { GameHud } from './components/GameHud';
import { usePadNav } from './components/usePadNav';

const makeInitialFighter = (id: 0 | 1): FighterHudState => ({
  id,
  label: id === 0 ? 'P1' : 'P2',
  fighterClass: id === 0 ? 'ronin' : 'vanguard',
  className: id === 0 ? 'Ronin' : 'Vanguard',
  accentHex: id === 0 ? '#2de1c2' : '#f05d4f',
  binding: id === 0 ? 'kbm' : 'arrows',
  hp: id === 0 ? 220 : 205,
  maxHp: id === 0 ? 220 : 205,
  stamina: 100,
  maxStamina: 100,
  posture: 100,
  maxPosture: 100,
  focus: 0,
  formName: '',
  formRatio: 0,
  formReady: false,
  maxFocus: 100,
  flashCharges: 3,
  flashProgress: 0,
  exhausted: false,
  guarding: false,
  staggered: false,
  roundsWon: 0,
  comboCount: 0,
  comboTimerRatio: 0,
  comboRank: 'D',
  lastMoveName: '',
  parryFlash: 0,
  riposteReady: false,
  screenX: 0,
  screenY: 0,
  screenVisible: false,
});

const INITIAL_HUD: HudSnapshot = {
  phase: 'home',
  mode: 'local',
  difficulty: 'master',
  cameraStyle: 'duel',
  stage: 'courtyard',
  roundNumber: 1,
  roundsToWin: 2,
  p1: makeInitialFighter(0),
  p2: makeInitialFighter(1),
  gamepadCount: 0,
  muted: false,
  callouts: [],
  bannerText: '',
  bannerSub: '',
  bannerAlpha: 0,
  stats: {
    p1Damage: 0,
    p2Damage: 0,
    p1Parries: 0,
    p2Parries: 0,
    p1MaxCombo: 0,
    p2MaxCombo: 0,
    winner: 'draw',
  },
  training: null,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<StrikeboundEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const engine = new StrikeboundEngine(el, (snap) => {
      setHud(snap);
    });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const padActive = usePadNav({
    hud,
    onDevice: (d) => engineRef.current?.useDevice(d),
    onCycleDummy: () => engineRef.current?.cycleDummy(),
    onResetTraining: () => engineRef.current?.resetTraining(),
  });

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#181615]">
      <div
        ref={mountRef}
        className="h-full w-full"
        onClick={() => {
          if (hud.phase === 'fighting' && hud.cameraStyle === 'chase' && hud.mode !== 'local') {
            engineRef.current?.requestPointerLock();
          }
        }}
      />
      <FightHudRehearsal hud={hud} />
      <GameHud
        hud={hud}
        padActive={padActive}
        onStartMatch={() => engineRef.current?.startMatch()}
        onReturnHome={() => engineRef.current?.returnHome()}
        onResume={() => engineRef.current?.togglePause()}
        onTogglePause={() => engineRef.current?.togglePause()}
        onToggleMute={() => engineRef.current?.toggleMute()}
        onSetMode={(m) => engineRef.current?.setMode(m)}
        onSetDifficulty={(d) => engineRef.current?.setDifficulty(d)}
        onSetCameraStyle={(c) => engineRef.current?.setCameraStyle(c)}
        onSetStage={(s) => engineRef.current?.setStage(s)}
        onSetFighterClass={(slot, cls) => engineRef.current?.setFighterClass(slot, cls)}
        onCycleBinding={(slot) => engineRef.current?.cycleBinding(slot)}
        onSetDummy={(b) => engineRef.current?.setDummy(b)}
        onToggleUltimate={() => engineRef.current?.toggleFullUltimate()}
        onResetTraining={() => engineRef.current?.resetTraining()}
      />
    </div>
  );
}
