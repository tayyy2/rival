import { ReactNode, useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Cpu,
  Dumbbell,
  Gamepad2,
  Home,
  Keyboard,
  Pause,
  Play,
  RotateCcw,
  Swords,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  AiDifficulty,
  CameraStyle,
  DummyBehaviour,
  FIGHTER_CLASSES,
  FIGHTER_PROFILES,
  FighterClass,
  FighterHudState,
  GameMode,
  HudSnapshot,
  STAGE_CONFIGS,
  StageId,
  getUltimateDef,
} from '../game/types';
import { getTrait } from '../game/combat/traits';
import { AWAKEN, FORMS } from '../game/combat/awaken';
import { FLASH } from '../game/combat/movement';
import { ClassDetails, ClassGrid } from './ClassCard';
import { bindingLabel, controlsLine, keysFor } from './controls';
import { TrainingPanel } from './TrainingPanel';

interface GameHudProps {
  hud: HudSnapshot;
  /** A controller was the last thing touched. */
  padActive: boolean;
  onStartMatch: () => void;
  onReturnHome: () => void;
  onResume: () => void;
  onTogglePause: () => void;
  onToggleMute: () => void;
  onSetMode: (m: GameMode) => void;
  onSetDifficulty: (d: AiDifficulty) => void;
  onSetCameraStyle: (c: CameraStyle) => void;
  onSetStage: (s: StageId) => void;
  onSetFighterClass: (slot: 0 | 1, cls: FighterClass) => void;
  onCycleBinding: (slot: 0 | 1) => void;
  onSetDummy: (b: DummyBehaviour) => void;
  onToggleUltimate: () => void;
  onResetTraining: () => void;
}

const STAGES: StageId[] = ['courtyard', 'dusk', 'dawn', 'sky', 'ocean'];
const DIFFICULTIES: AiDifficulty[] = ['rookie', 'master', 'legend'];

const RANK_COLOR: Record<FighterHudState['comboRank'], string> = {
  D: '#cbd5e1',
  C: '#93c5fd',
  B: '#38d6c4',
  A: '#f6c453',
  S: '#f59e0b',
  SS: '#fb7185',
  SSS: '#ffd166',
};

const MODES: { id: GameMode; label: string; Icon: typeof Users }[] = [
  { id: 'local', label: '2P PvP', Icon: Users },
  { id: 'cpu', label: 'vs CPU', Icon: Cpu },
  { id: 'training', label: 'Training', Icon: Dumbbell },
];

function PadHint({ button, children }: { button: string; children: ReactNode }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className="rounded border border-[#ffd166]/60 px-1.5 text-[10px] font-bold leading-4 text-[#ffd166]">{button}</span>
      {children}
    </span>
  );
}

/** Keeps its space while hidden, so a dialog does not jump when the player switches device. */
function PadHints({ visible, back }: { visible: boolean; back: string }) {
  return (
    <div
      className={`mt-4 flex items-center justify-center gap-4 text-[11px] font-semibold text-[#ede4d4]/85 ${
        visible ? '' : 'invisible'
      }`}
    >
      <PadHint button="A">Select</PadHint>
      <PadHint button="B">{back}</PadHint>
    </div>
  );
}

/** Hard edges on purpose: a blurred shadow on text that moves every frame makes the graphics card stall. */
const OUTLINE = '2px 2px 0 rgba(0,0,0,0.75), -1px -1px 0 rgba(0,0,0,0.45), 1px -1px 0 rgba(0,0,0,0.45), -1px 1px 0 rgba(0,0,0,0.45)';
const THIN_OUTLINE = '1px 1px 0 rgba(0,0,0,0.85), -1px 0 0 rgba(0,0,0,0.5)';

export function GameHud({
  hud,
  padActive,
  onStartMatch,
  onReturnHome,
  onResume,
  onTogglePause,
  onToggleMute,
  onSetMode,
  onSetDifficulty,
  onSetCameraStyle,
  onSetStage,
  onSetFighterClass,
  onCycleBinding,
  onSetDummy,
  onToggleUltimate,
  onResetTraining,
}: GameHudProps) {
  const [showControls, setShowControls] = useState(false);

  // ---------------- HOME PAGE ----------------
  if (hud.phase === 'home') {

    return (
      <div
        data-nav-scope=""
        className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-4 md:p-6"
      >
        {/* Top soft scrim for readability while keeping live 3D duelists crystal clear */}
        <div
          className="pointer-events-none fixed inset-0 -z-10"
          style={{
            background:
              'linear-gradient(180deg, rgba(16,13,12,0.58) 0%, rgba(16,13,12,0.06) 35%, rgba(16,13,12,0.06) 65%, rgba(16,13,12,0.72) 100%)',
          }}
        />

        {/* Header: Bespoke SVG Logo + Pad Status + Mute */}
        <div className="flex items-start justify-between gap-4">
          <div>
            <svg
              viewBox="0 0 360 66"
              className="h-11 w-auto md:h-14"
              role="img"
              aria-label="Strikebound"
            >
              <defs>
                <linearGradient id="sbTitleGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#fff8ea" />
                  <stop offset="60%" stopColor="#f0d9b5" />
                  <stop offset="100%" stopColor="#d9a552" />
                </linearGradient>
              </defs>
              <path d="M2 58 L302 58 L328 45" fill="none" stroke="#c99c52" strokeWidth="2.5" strokeLinecap="round" />
              <text
                x="2"
                y="46"
                fill="url(#sbTitleGrad)"
                style={{
                  fontFamily: "'Barlow Condensed', system-ui, sans-serif",
                  fontSize: '54px',
                  fontWeight: 800,
                  fontStyle: 'italic',
                  letterSpacing: '0.03em',
                }}
              >
                STRIKEBOUND
              </text>
            </svg>
            <div className="mt-1 flex items-center gap-2 text-xs font-medium text-[#ede4d4]/80">
              <span>1 vs 1 Ragdoll Duel</span>
              <span aria-hidden="true">·</span>
              <span>Best of 3</span>
              <span aria-hidden="true">·</span>
              <span>Same-Screen PvP, CPU & Training</span>
            </div>
            {/* The licence of the music asks for this line */}
            <div className="text-[10px] text-[#ede4d4]/45">Music: Kevin MacLeod (incompetech.com), CC BY 4.0</div>
          </div>

          <div className="pointer-events-auto flex items-center gap-2.5">
            <div className="flex items-center gap-1.5 rounded-lg border border-[#f4efe6]/15 bg-[#171311]/85 px-3 py-2 text-xs font-medium text-[#f4efe6]">
              <Gamepad2 className={`h-4 w-4 ${hud.gamepadCount > 0 ? 'text-[#2de1c2]' : 'text-[#f4efe6]/45'}`} />
              <span className="tabular-nums">
                {hud.gamepadCount === 0
                  ? 'No Controllers'
                  : hud.gamepadCount === 1
                  ? '1 Controller'
                  : `${hud.gamepadCount} Controllers`}
              </span>
            </div>
            <button
              onClick={onToggleMute}
              aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#f4efe6]/15 bg-[#171311]/85 text-[#f4efe6] transition-colors hover:border-[#d9a552] hover:text-[#d9a552]"
            >
              {hud.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Side Fighter Selectors (Center remains completely open for live 3D arena showcase!) */}
        <div className="my-auto flex items-center justify-between gap-4 py-2">
          {/* P1 Card */}
          <div data-nav-zone="p1" className="pointer-events-auto w-[238px] rounded-xl border border-[#2de1c2]/35 bg-[#171311]/88 p-3 md:w-[clamp(350px,31vw,440px)]">
            <div className="mb-2 flex items-center justify-between">
              <div className="flex items-baseline gap-2">
                <span className="font-display text-2xl font-extrabold italic text-[#2de1c2]">P1</span>
                <span className="text-[10px] font-semibold uppercase tracking-wide text-[#ede4d4]/55">{FIGHTER_CLASSES.length} Warriors</span>
              </div>
              <button
                onClick={() => onCycleBinding(0)}
                title="Click to switch input device"
                className="flex items-center gap-1 rounded-md border border-[#f4efe6]/15 bg-[#241f1c] px-2 py-1 text-[11px] font-semibold text-[#f4efe6] transition-colors hover:border-[#2de1c2]"
              >
                {hud.p1.binding.startsWith('pad') ? (
                  <Gamepad2 className="h-3 w-3 text-[#2de1c2]" />
                ) : (
                  <Keyboard className="h-3 w-3 text-[#2de1c2]" />
                )}
                {bindingLabel(hud.p1.binding)}
              </button>
            </div>

            <ClassGrid
              slot={0}
              selected={hud.p1.fighterClass}
              accent="#2de1c2"
              onSelect={(c) => onSetFighterClass(0, c)}
            />

            <ClassDetails cls={hud.p1.fighterClass} accent="#2de1c2" />
          </div>

          {/* P2 / CPU Card */}
          <div data-nav-zone="p2" className="pointer-events-auto w-[238px] rounded-xl border border-[#f05d4f]/35 bg-[#171311]/88 p-3 md:w-[clamp(350px,31vw,440px)]">
            <div className="mb-2 flex items-center justify-between">
              <div className="flex items-baseline gap-2">
                <span className="font-display text-2xl font-extrabold italic text-[#f05d4f]">
                  {hud.mode === 'cpu' ? 'CPU' : hud.mode === 'training' ? 'DUMMY' : 'P2'}
                </span>
                <span className="text-[10px] font-semibold uppercase tracking-wide text-[#ede4d4]/55">{FIGHTER_CLASSES.length} Warriors</span>
              </div>
              {hud.mode !== 'local' ? (
                <div className="flex items-center gap-1 rounded-md border border-[#f4efe6]/15 bg-[#241f1c] px-2 py-1 text-[11px] font-semibold text-[#f05d4f]">
                  {hud.mode === 'cpu' ? <Cpu className="h-3 w-3" /> : <Dumbbell className="h-3 w-3" />}
                  <span>{hud.mode === 'cpu' ? 'AI Rival' : 'Practice'}</span>
                </div>
              ) : (
                <button
                  onClick={() => onCycleBinding(1)}
                  title="Click to switch input device"
                  className="flex items-center gap-1 rounded-md border border-[#f4efe6]/15 bg-[#241f1c] px-2 py-1 text-[11px] font-semibold text-[#f4efe6] transition-colors hover:border-[#f05d4f]"
                >
                  {hud.p2.binding.startsWith('pad') ? (
                    <Gamepad2 className="h-3 w-3 text-[#f05d4f]" />
                  ) : (
                    <Keyboard className="h-3 w-3 text-[#f05d4f]" />
                  )}
                  {bindingLabel(hud.p2.binding)}
                </button>
              )}
            </div>

            <ClassGrid
              slot={1}
              selected={hud.p2.fighterClass}
              accent="#f05d4f"
              onSelect={(c) => onSetFighterClass(1, c)}
            />

            <ClassDetails cls={hud.p2.fighterClass} accent="#f05d4f" />
            {hud.mode === 'cpu' && (
              <div className="mt-2 border-t border-[#f4efe6]/10 pt-1.5">
                <div className="mb-1 text-[10px] font-semibold text-[#ede4d4]/65">CPU Difficulty</div>
                <div className="grid grid-cols-3 gap-1">
                  {DIFFICULTIES.map((d) => (
                    <button
                      key={d}
                      aria-pressed={hud.difficulty === d}
                      onClick={() => onSetDifficulty(d)}
                      className={`rounded px-1.5 py-1 text-[11px] font-semibold capitalize transition-colors ${
                        hud.difficulty === d
                          ? 'bg-[#d9a552] text-[#1a1510]'
                          : 'bg-[#211c19] text-[#ede4d4]/75 hover:text-[#f4efe6]'
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Bottom Dock: Mode · Stage · Camera · Controls · Start Duel */}
        <div className="flex flex-col items-center gap-2">
          {showControls && (
            <div className="pointer-events-auto grid w-full max-w-5xl grid-cols-1 gap-3 rounded-xl border border-[#f4efe6]/15 bg-[#171311]/94 p-3.5 text-[11px] text-[#ede4d4]/88 sm:grid-cols-3">
              <div>
                <div className="mb-1 font-bold text-[#2de1c2]">Player 1 (Keyboard)</div>
                <div>Move: WASD · Jump: Space · Dodge: LShift (hold = Run)</div>
                <div>Light: F / J / LMB · Heavy: G / K / RMB</div>
                <div>Guard (hold): C / H · Parry: V / L · Ult: R · Transform: C + R</div>
                <div>Blink: C + Move · Throw: C + F · Break throw: V</div>
                <div>Flash escape: LShift while being hit (3 charges)</div>
                <div>Air attack: Space, F / G · Dash attack: Dodge or Run, F / G</div>
                <div>Charge: hold G · Heavy variants: direction + G</div>
              </div>
              <div>
                <div className="mb-1 font-bold text-[#f05d4f]">Player 2 (Keyboard Backup)</div>
                <div>Move: Arrow Keys · Jump: Enter / Num0 · Dodge: RShift (hold = Run)</div>
                <div>Light: I / Num1 · Heavy: O / Num2</div>
                <div>Guard (hold): P / Num3 · Parry: [ / Num5 · Ult: U / Num4 · Transform: P + U</div>
                <div>Blink: P + Move · Throw: P + I · Break throw: [</div>
                <div>Flash escape: RShift while being hit (3 charges)</div>
                <div>Air attack: Enter, I / O · Dash attack: Dodge or Run, I / O</div>
                <div>Charge: hold O · Heavy variants: direction + O</div>
              </div>
              <div>
                <div className="mb-1 font-bold text-[#ffd166]">Controllers (1 or 2 Pads)</div>
                <div>Move: Left Stick / D-pad · Run (hold): RT · Jump: A · Dodge: B</div>
                <div>Light: X · Heavy: Y</div>
                <div>Guard (hold): RB · Parry: LB · Ult: LT · Transform: RB + LT</div>
                <div>Blink: RB + Stick · Throw: RB + X · Break throw: LB</div>
                <div>Flash escape: B while being hit (3 charges)</div>
                <div>Air attack: A, X / Y · Dash attack: Dodge or Run, X / Y</div>
                <div>Charge: hold Y · Heavy variants: direction + Y</div>
              </div>
            </div>
          )}

          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2.5 rounded-xl border border-[#f4efe6]/15 bg-[#171311]/90 px-4 py-2.5 shadow-2xl">
            {/* Mode Switch */}
            <div className="flex items-center gap-1 rounded-lg bg-[#231e1b] p-1">
              {MODES.map(({ id, label, Icon }) => (
                <button
                  key={id}
                  aria-pressed={hud.mode === id}
                  data-nav-default={hud.mode === id ? '' : undefined}
                  onClick={() => onSetMode(id)}
                  className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                    hud.mode === id ? 'bg-[#d9a552] text-[#1a1510]' : 'text-[#ede4d4]/80 hover:text-[#f4efe6]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </button>
              ))}
            </div>

            {/* Stage Selector */}
            <div className="flex items-center gap-1 rounded-lg bg-[#231e1b] p-1">
              {STAGES.map((st) => (
                <button
                  key={st}
                  aria-pressed={hud.stage === st}
                  title={STAGE_CONFIGS[st].name}
                  onClick={() => onSetStage(st)}
                  className={`rounded-md px-2 py-1.5 text-xs font-semibold capitalize transition-colors ${
                    hud.stage === st
                      ? 'bg-[#3c342e] text-[#f8f0df]'
                      : 'text-[#ede4d4]/65 hover:text-[#f4efe6]'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            {/* Camera Style (one player only) */}
            {hud.mode !== 'local' && (
              <button
                onClick={() => onSetCameraStyle(hud.cameraStyle === 'duel' ? 'chase' : 'duel')}
                className="flex items-center gap-1.5 rounded-lg border border-[#f4efe6]/15 bg-[#231e1b] px-3 py-2 text-xs font-semibold text-[#f4efe6] transition-colors hover:border-[#d9a552]"
              >
                <Camera className="h-3.5 w-3.5 text-[#d9a552]" />
                {hud.cameraStyle === 'duel' ? 'Duel Cam' : 'Chase Cam'}
              </button>
            )}

            {/* Controls Drawer Toggle */}
            <button
              data-nav-back={showControls ? '' : undefined}
              onClick={() => setShowControls((v) => !v)}
              className="flex items-center gap-1 rounded-lg border border-[#f4efe6]/15 bg-[#231e1b] px-3 py-2 text-xs font-semibold text-[#ede4d4]/85 transition-colors hover:border-[#f4efe6]/40"
            >
              Controls
              {showControls ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
            </button>

            {/* Primary Start CTA */}
            <button
              data-nav-start=""
              onClick={onStartMatch}
              className="flex items-center gap-2 rounded-lg bg-[#d9a552] px-6 py-2 text-sm font-extrabold text-[#1a1510] shadow-md transition-transform duration-150 hover:scale-[1.03] hover:bg-[#e7b96b] active:scale-[0.98]"
            >
              <Swords className="h-4 w-4" />
              {hud.mode === 'training' ? 'Start Training' : 'Start Duel'}
            </button>
          </div>

          {padActive && (
            <div className="fixed inset-x-0 bottom-0.5 flex items-center justify-center gap-4 text-[11px] font-semibold text-[#ede4d4]/85">
              <PadHint button="A">Select</PadHint>
              {showControls && <PadHint button="B">Close controls</PadHint>}
              <PadHint button="Start">{hud.mode === 'training' ? 'Start training' : 'Start duel'}</PadHint>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ---------------- IN-MATCH 1v1 DUEL HUD ----------------
  const renderFighterBar = (f: FighterHudState, align: 'left' | 'right') => {
    const isRight = align === 'right';
    const hpRatio = Math.max(0, f.hp / f.maxHp);
    const stamRatio = Math.max(0, f.stamina / f.maxStamina);
    const focRatio = Math.max(0, f.focus / f.maxFocus);
    const focusReady = f.focus >= f.maxFocus;
    const awake = f.formRatio > 0;
    const formColor = `#${FORMS[f.fighterClass].color.toString(16).padStart(6, '0')}`;
    const keys = keysFor(f.binding);

    return (
      <div
        className={`max-w-[410px] flex-1 rounded-lg bg-[#171311]/72 px-2.5 pb-1 pt-1.5 ${isRight ? 'text-right' : 'text-left'}`}
      >
        <div className={`mb-1 flex items-center gap-2 ${isRight ? 'flex-row-reverse' : ''}`}>
          <span
            className="font-display text-lg font-extrabold italic leading-none"
            style={{ color: f.accentHex }}
          >
            {f.label}
          </span>
          <span className="text-xs font-semibold text-[#f4efe6]/90">{f.className}</span>
          <span className="text-[11px] text-[#ede4d4]/75">· {hud.training && isRight ? 'Practice' : bindingLabel(f.binding)}</span>
          {/* Round Win Pips */}
          <div className={`flex items-center gap-1 ${isRight ? 'mr-auto' : 'ml-auto'}`}>
            {Array.from({ length: hud.training ? 0 : hud.roundsToWin }).map((_, i) => (
              <span
                key={i}
                className="h-2.5 w-2.5 rounded-sm border border-[#ffd166]/70"
                style={{
                  backgroundColor: i < f.roundsWon ? '#ffd166' : 'rgba(20,16,14,0.75)',
                }}
              />
            ))}
          </div>
        </div>

        {/* Health Bar */}
        <div className="h-3.5 w-full overflow-hidden rounded-sm border border-[#f4efe6]/20 bg-[#0d0a09]">
          <div
            className="h-full transition-transform duration-100"
            style={{
              width: '100%',
              transformOrigin: isRight ? 'right' : 'left',
              transform: `scaleX(${hpRatio})`,
              background: isRight
                ? 'linear-gradient(270deg, #b83025, #f05d4f)'
                : 'linear-gradient(90deg, #169884, #2de1c2)',
            }}
          />
        </div>

        {/* Stamina + Focus row */}
        <div className={`mt-1 flex items-center gap-2 ${isRight ? 'flex-row-reverse' : ''}`}>
          <div className="h-1.5 flex-1 overflow-hidden rounded-sm bg-[#0d0a09]">
            <div
              className="h-full"
              style={{
                width: '100%',
                transformOrigin: isRight ? 'right' : 'left',
                transform: `scaleX(${stamRatio})`,
                backgroundColor: f.exhausted ? '#f59e0b' : f.guarding ? '#60a5fa' : '#e2e8f0',
              }}
            />
          </div>
          <div className="flex gap-1.5" title="Flash escape">
            {Array.from({ length: FLASH.charges }, (_, i) => {
              const fill = i < f.flashCharges ? 1 : i === f.flashCharges ? f.flashProgress : 0;
              return (
                <div key={i} className="h-2.5 w-2.5 rotate-45 overflow-hidden bg-[#0d0a09]">
                  <div className="h-full w-full bg-[#a5e8ff]" style={{ opacity: fill >= 1 ? 1 : fill * 0.45 }} />
                </div>
              );
            })}
          </div>
          <div
            className="relative h-1.5 w-24 overflow-hidden rounded-sm bg-[#0d0a09]"
            style={focusReady ? { boxShadow: '0 0 8px rgba(255,209,102,0.75)' } : undefined}
          >
            <div
              className="h-full"
              style={{
                width: '100%',
                transformOrigin: isRight ? 'right' : 'left',
                transform: `scaleX(${focRatio})`,
                backgroundColor: focusReady ? '#ffd166' : f.formReady ? '#e6b95e' : '#c99c52',
              }}
            />
            {/* From here on the fighter can transform */}
            <div className="absolute inset-y-0 w-px bg-[#f4efe6]/80" style={{ left: `${(AWAKEN.cost / f.maxFocus) * 100}%` }} />
          </div>
        </div>

        <div className={`mt-0.5 flex items-center gap-2 text-[10px] font-semibold ${isRight ? 'flex-row-reverse' : ''}`}>
          <span className="tabular-nums text-[#f4efe6]/80">
            {f.hp}/{f.maxHp}
          </span>
          {f.exhausted && <span className="text-[#f59e0b]">Exhausted</span>}
          {f.guarding && <span className="text-[#60a5fa]">Guard</span>}
          {f.staggered && <span className="text-[#ffd166]">Staggered</span>}
          <span className={`flex gap-2 ${isRight ? 'mr-auto' : 'ml-auto'}`}>
            {f.formReady && f.binding !== 'cpu' && <span className="text-[#f4efe6]">Transform [{keys.guard}+{keys.ultimate}]</span>}
            {focusReady && <span className="text-[#ffd166]">Ultimate{f.binding === 'cpu' ? ' Ready' : ` [${keys.ultimate}]`}</span>}
          </span>
        </div>

        {/* Name and remaining time of the form */}
        {awake && (
          <div className={`mb-0.5 flex items-center gap-2 ${isRight ? 'flex-row-reverse' : ''}`}>
            <span className="font-display text-sm font-extrabold italic leading-none" style={{ color: formColor }}>
              {f.formName}
            </span>
            <div className="h-1.5 flex-1 overflow-hidden rounded-sm bg-[#0d0a09]">
              <div
                className="h-full w-full"
                style={{ transformOrigin: isRight ? 'right' : 'left', transform: `scaleX(${Math.min(1, f.formRatio)})`, backgroundColor: formColor }}
              />
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    // Clicked buttons must not keep the keyboard focus: Enter and Space are fight keys
    <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden" onMouseDown={(e) => e.preventDefault()}>
      {/* Golden parry vignette flash */}
      <div
        className="pointer-events-none fixed inset-0"
        style={{
          background: 'radial-gradient(ellipse at center, transparent 58%, rgba(255, 209, 102, 0.42) 130%)',
          opacity: Math.max(hud.p1.parryFlash, hud.p2.parryFlash),
          willChange: 'opacity',
        }}
      />

      {/* Over the head only while a riposte is open; the user wants no P1/P2 tags there */}
      {[hud.p1, hud.p2].map((f) =>
        f.staggered && f.screenVisible && hud.phase === 'fighting' ? (
          <div
            key={f.id}
            className="pointer-events-none fixed -translate-x-1/2 -translate-y-full text-center"
            style={{ left: f.screenX, top: f.screenY }}
          >
            <div
              className="rounded bg-[#171311]/72 px-1.5 text-[11px] font-bold tracking-wider"
              style={{ color: '#ffd166' }}
            >
              RIPOSTE!
            </div>
          </div>
        ) : null
      )}

      {/* Floating Damage & Parry Callouts */}
      {hud.callouts.map((c) => (
        <div
          key={c.id}
          className="pointer-events-none fixed -translate-x-1/2 -translate-y-1/2 text-center"
          style={{
            left: c.x,
            top: c.y,
            opacity: c.alpha,
            transform: `translate(-50%, -50%) scale(${c.scale})`,
          }}
        >
          <div
            className="font-display tabular-nums text-2xl font-extrabold italic leading-none tracking-wide"
            style={{
              color: c.color,
              textShadow: OUTLINE,
            }}
          >
            {c.text}
          </div>
          {c.sub && (
            <div
              className="mt-0.5 text-[10px] font-bold tracking-wider text-[#f8fafc]"
              style={{ textShadow: THIN_OUTLINE }}
            >
              {c.sub}
            </div>
          )}
        </div>
      ))}

      {/* Classic Top 1v1 Duel Bar */}
      <div className="fixed inset-x-4 top-4 flex items-start justify-center gap-3 md:inset-x-8 md:gap-5">
        {renderFighterBar(hud.p1, 'left')}

        {/* Rounds have no time limit */}
        <div className="flex w-[76px] shrink-0 flex-col items-center rounded-lg border border-[#d9a552]/40 bg-[#171311]/90 py-1.5 text-center">
          <span className="text-[10px] font-semibold tracking-wider text-[#e6c47f]">
            {hud.training ? 'Training' : `R${hud.roundNumber}`}
          </span>
          <span className="font-display tabular-nums text-3xl font-extrabold leading-none text-[#f8f0df]">
            ∞
          </span>
        </div>

        {renderFighterBar(hud.p2, 'right')}

        {/* Tiny top-right utility buttons */}
        <div className="pointer-events-auto absolute right-0 top-0 hidden items-center gap-1.5 lg:flex">
          <button
            onClick={onTogglePause}
            aria-label="Pause"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#f4efe6]/15 bg-[#171311]/82 text-[#f4efe6] hover:border-[#d9a552]"
          >
            <Pause className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={onToggleMute}
            aria-label="Toggle Mute"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#f4efe6]/15 bg-[#171311]/82 text-[#f4efe6] hover:border-[#d9a552]"
          >
            {hud.muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* P1 Combo Counter (Mid-Left) */}
      {hud.p1.comboCount >= 2 && (
        <div className="fixed left-6 top-1/3 -translate-y-1/2">
          <div
            className="font-display text-5xl font-extrabold italic leading-none"
            style={{ color: RANK_COLOR[hud.p1.comboRank], textShadow: OUTLINE }}
          >
            {hud.p1.comboRank}
          </div>
          <div
            className="font-display tabular-nums text-xl font-bold leading-none text-[#f4efe6]"
            style={{ textShadow: THIN_OUTLINE }}
          >
            {hud.p1.comboCount} Hits
          </div>
          <div className="mt-1 h-1 w-24 overflow-hidden rounded-sm bg-[#161311]/75">
            <div
              className="h-full"
              style={{
                width: '100%',
                transformOrigin: 'left',
                transform: `scaleX(${hud.p1.comboTimerRatio})`,
                backgroundColor: RANK_COLOR[hud.p1.comboRank],
              }}
            />
          </div>
        </div>
      )}

      {/* P2 Combo Counter (Mid-Right) */}
      {hud.p2.comboCount >= 2 && !hud.training && (
        <div className="fixed right-6 top-1/3 -translate-y-1/2 text-right">
          <div
            className="font-display text-5xl font-extrabold italic leading-none"
            style={{ color: RANK_COLOR[hud.p2.comboRank], textShadow: OUTLINE }}
          >
            {hud.p2.comboRank}
          </div>
          <div
            className="font-display tabular-nums text-xl font-bold leading-none text-[#f4efe6]"
            style={{ textShadow: THIN_OUTLINE }}
          >
            {hud.p2.comboCount} Hits
          </div>
          <div className="ml-auto mt-1 h-1 w-24 overflow-hidden rounded-sm bg-[#161311]/75">
            <div
              className="h-full"
              style={{
                width: '100%',
                transformOrigin: 'right',
                transform: `scaleX(${hud.p2.comboTimerRatio})`,
                backgroundColor: RANK_COLOR[hud.p2.comboRank],
              }}
            />
          </div>
        </div>
      )}

      {/* Round / Fight / KO Banner */}
      {hud.bannerAlpha > 0.04 && (
        <div
          className="fixed left-1/2 top-1/4 -translate-x-1/2 -translate-y-1/2 text-center"
          style={{ opacity: hud.bannerAlpha }}
        >
          <div
            className="font-display text-6xl font-extrabold italic tracking-wider text-[#fff5df] md:text-7xl"
            style={{ textShadow: OUTLINE }}
          >
            {hud.bannerText}
          </div>
          {hud.bannerSub && (
            <div
              className="mt-1 text-sm font-bold tracking-widest text-[#f6c453]"
              style={{ textShadow: THIN_OUTLINE }}
            >
              {hud.bannerSub}
            </div>
          )}
        </div>
      )}

      {/* Subtle bottom control bar */}
      {hud.phase === 'fighting' && !hud.training && (
        <div className="fixed bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-[#171311]/74 px-4 py-1 text-center text-[11px] text-[#efe6d7]/80">
          {hud.mode === 'local' ? (
            <>
              <div>
                <span className="font-bold text-[#2de1c2]">P1</span> {controlsLine(hud.p1.binding)}
              </div>
              <div>
                <span className="font-bold text-[#f05d4f]">P2</span> {controlsLine(hud.p2.binding)}
              </div>
            </>
          ) : (
            `${controlsLine(hud.p1.binding)} · ${hud.p1.binding.startsWith('pad') ? 'Start' : 'Esc'} Pause`
          )}
        </div>
      )}

      {hud.training && (
        <TrainingPanel
          hud={hud}
          training={hud.training}
          onSetDummy={onSetDummy}
          onToggleUltimate={onToggleUltimate}
          onReset={onResetTraining}
        />
      )}

      {/* Pause Modal */}
      {hud.phase === 'paused' && (
        <div
          data-nav-scope=""
          className="pointer-events-auto fixed inset-0 z-20 flex items-center justify-center bg-[#120f0d]/72 p-4"
        >
          <div className="w-full max-w-sm rounded-xl border border-[#f4efe6]/15 bg-[#1b1714] p-6 text-center shadow-2xl">
            <h2 className="font-display text-4xl font-extrabold italic text-[#f4efe6]">Paused</h2>
            <p className="mt-1 text-xs text-[#ede4d4]/70">
              {hud.training
                ? 'Training'
                : `Round ${hud.roundNumber} · ${hud.p1.label} ${hud.p1.roundsWon} – ${hud.p2.roundsWon} ${hud.p2.label}`}
            </p>
            <div className="mt-5 flex flex-col gap-2.5">
              <button
                data-nav-default=""
                data-nav-back=""
                onClick={onResume}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#d9a552] py-2.5 text-sm font-bold text-[#1a1510] hover:bg-[#e5b869]"
              >
                <Play className="h-4 w-4 fill-current" />
                {hud.training ? 'Resume Training' : 'Resume Duel'}
              </button>
              <button
                onClick={onStartMatch}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#f4efe6]/20 py-2.5 text-sm font-semibold text-[#f4efe6] hover:border-[#f4efe6]/45"
              >
                <RotateCcw className="h-4 w-4" />
                {hud.training ? 'Restart Training' : 'Restart Match'}
              </button>
              <button
                onClick={onReturnHome}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#f4efe6]/15 py-2.5 text-sm font-semibold text-[#ede4d4]/80 hover:border-[#f4efe6]/40"
              >
                <Home className="h-4 w-4" />
                Home Page
              </button>
            </div>
            <PadHints visible={padActive} back="Resume" />
          </div>
        </div>
      )}

      {/* Match End Result Modal */}
      {hud.phase === 'match_end' && (
        <div
          data-nav-scope=""
          data-nav-grace="600"
          className="pointer-events-auto fixed inset-0 z-20 flex items-center justify-center bg-[#120f0d]/74 p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-[#d9a552]/40 bg-[#1b1714] p-7 text-center shadow-2xl">
            <div className="text-xs font-semibold tracking-widest text-[#e6c47f]">Match Complete</div>
            <h2
              className="font-display mt-1 text-5xl font-extrabold italic"
              style={{
                color:
                  hud.stats.winner === 0
                    ? '#2de1c2'
                    : hud.stats.winner === 1
                    ? '#f05d4f'
                    : '#ffd166',
              }}
            >
              {hud.stats.winner === 0
                ? `${hud.p1.label} Wins!`
                : hud.stats.winner === 1
                ? `${hud.p2.label} Wins!`
                : 'Draw'}
            </h2>
            <p className="mt-1 tabular-nums text-xs text-[#ede4d4]/75">
              Final Score {hud.p1.roundsWon} – {hud.p2.roundsWon}
            </p>

            <div className="mt-5 grid grid-cols-3 gap-2 rounded-lg border border-[#f4efe6]/10 bg-[#14110f] p-3.5 text-xs tabular-nums">
              <div className="text-left font-bold text-[#2de1c2]">{hud.p1.label}</div>
              <div className="text-[#ede4d4]/60">Stat</div>
              <div className="text-right font-bold text-[#f05d4f]">{hud.p2.label}</div>

              <div className="text-left font-semibold text-[#f4efe6]">{hud.stats.p1Damage}</div>
              <div className="text-[#ede4d4]/60">Damage</div>
              <div className="text-right font-semibold text-[#f4efe6]">{hud.stats.p2Damage}</div>

              <div className="text-left font-semibold text-[#f4efe6]">{hud.stats.p1Parries}</div>
              <div className="text-[#ede4d4]/60">Parries</div>
              <div className="text-right font-semibold text-[#f4efe6]">{hud.stats.p2Parries}</div>

              <div className="text-left font-semibold text-[#f4efe6]">{hud.stats.p1MaxCombo}</div>
              <div className="text-[#ede4d4]/60">Best Combo</div>
              <div className="text-right font-semibold text-[#f4efe6]">{hud.stats.p2MaxCombo}</div>
            </div>

            <div className="mt-6 flex gap-2.5">
              <button
                data-nav-default=""
                data-nav-start=""
                onClick={onStartMatch}
                className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-[#d9a552] py-3 text-sm font-bold text-[#1a1510] hover:bg-[#e5b869]"
              >
                <RotateCcw className="h-4 w-4" />
                Rematch
              </button>
              <button
                data-nav-back=""
                onClick={onReturnHome}
                className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-[#f4efe6]/20 py-3 text-sm font-semibold text-[#f4efe6] hover:border-[#f4efe6]/45"
              >
                <Home className="h-4 w-4" />
                Home
              </button>
            </div>
            <PadHints visible={padActive} back="Home" />
          </div>
        </div>
      )}
    </div>
  );
}
