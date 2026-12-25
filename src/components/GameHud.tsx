import { useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Cpu,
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
  FIGHTER_CLASSES,
  FIGHTER_PROFILES,
  FighterClass,
  FighterHudState,
  GameMode,
  HudSnapshot,
  InputBinding,
  STAGE_CONFIGS,
  StageId,
  getUltimateDef,
} from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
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
}

const CLASSES: FighterClass[] = FIGHTER_CLASSES;
const STAGES: StageId[] = ['courtyard', 'dusk', 'dawn'];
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

function bindingLabel(b: InputBinding): string {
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

export function GameHud({
  hud,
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
}: GameHudProps) {
  const [showControls, setShowControls] = useState(false);

  // ---------------- HOME PAGE ----------------
  if (hud.phase === 'home') {
    const p1Prof = FIGHTER_PROFILES[hud.p1.fighterClass];
    const p2Prof = FIGHTER_PROFILES[hud.p2.fighterClass];

    return (
      <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-4 md:p-6">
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
              <span>Same-Screen PvP & CPU</span>
            </div>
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
          <div className="pointer-events-auto w-[238px] rounded-xl border border-[#2de1c2]/35 bg-[#171311]/88 p-3 md:w-[264px]">
            <div className="mb-2 flex items-center justify-between">
              <div className="flex items-baseline gap-2">
                <span className="font-display text-2xl font-extrabold italic text-[#2de1c2]">P1</span>
                <span className="text-[10px] font-semibold uppercase tracking-wide text-[#ede4d4]/55">10 Warriors</span>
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

            <div className="mb-2 grid grid-cols-2 gap-1">
              {CLASSES.map((c) => {
                const active = hud.p1.fighterClass === c;
                const prof = FIGHTER_PROFILES[c];
                return (
                  <button
                    key={c}
                    onClick={() => onSetFighterClass(0, c)}
                    className={`flex items-center gap-1.5 rounded-md px-2 py-1 text-left text-[11px] font-semibold transition-colors ${
                      active
                        ? 'bg-[#2de1c2] text-[#111518]'
                        : 'border border-[#f4efe6]/10 bg-[#211c19] text-[#f4efe6]/85 hover:border-[#2de1c2]/50'
                    }`}
                  >
                    <span
                      className="h-1.5 w-1.5 shrink-0 rounded-full"
                      style={{ backgroundColor: active ? '#111518' : prof.accentHex }}
                    />
                    <span className="truncate">{prof.name}</span>
                  </button>
                );
              })}
            </div>

            <div className="border-t border-[#f4efe6]/10 pt-1.5">
              <div className="flex items-center justify-between text-[11px] font-semibold text-[#f4efe6]">
                <span className="truncate pr-1">{p1Prof.weapon}</span>
                <span className="shrink-0 tabular-nums text-[#2de1c2]">{p1Prof.maxHp} HP</span>
              </div>
              <div className="mt-0.5 text-[10px] font-semibold text-[#d9a552]">
                ULT: {getUltimateDef(hud.p1.fighterClass).name}
              </div>
              <p className="mt-0.5 text-[10px] leading-snug text-[#ede4d4]/70">{p1Prof.description}</p>
            </div>
          </div>

          {/* P2 / CPU Card */}
          <div className="pointer-events-auto w-[238px] rounded-xl border border-[#f05d4f]/35 bg-[#171311]/88 p-3 md:w-[264px]">
            <div className="mb-2 flex items-center justify-between">
              <div className="flex items-baseline gap-2">
                <span className="font-display text-2xl font-extrabold italic text-[#f05d4f]">
                  {hud.mode === 'cpu' ? 'CPU' : 'P2'}
                </span>
                <span className="text-[10px] font-semibold uppercase tracking-wide text-[#ede4d4]/55">10 Warriors</span>
              </div>
              {hud.mode === 'cpu' ? (
                <div className="flex items-center gap-1 rounded-md border border-[#f4efe6]/15 bg-[#241f1c] px-2 py-1 text-[11px] font-semibold text-[#f05d4f]">
                  <Cpu className="h-3 w-3" />
                  <span>AI Rival</span>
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

            <div className="mb-2 grid grid-cols-2 gap-1">
              {CLASSES.map((c) => {
                const active = hud.p2.fighterClass === c;
                const prof = FIGHTER_PROFILES[c];
                return (
                  <button
                    key={c}
                    onClick={() => onSetFighterClass(1, c)}
                    className={`flex items-center gap-1.5 rounded-md px-2 py-1 text-left text-[11px] font-semibold transition-colors ${
                      active
                        ? 'bg-[#f05d4f] text-[#fff8f5]'
                        : 'border border-[#f4efe6]/10 bg-[#211c19] text-[#f4efe6]/85 hover:border-[#f05d4f]/50'
                    }`}
                  >
                    <span
                      className="h-1.5 w-1.5 shrink-0 rounded-full"
                      style={{ backgroundColor: active ? '#fff8f5' : prof.accentHex }}
                    />
                    <span className="truncate">{prof.name}</span>
                  </button>
                );
              })}
            </div>

            {hud.mode === 'cpu' ? (
              <div className="border-t border-[#f4efe6]/10 pt-1.5">
                <div className="mb-1 text-[10px] font-semibold text-[#ede4d4]/65">CPU Difficulty</div>
                <div className="grid grid-cols-3 gap-1">
                  {DIFFICULTIES.map((d) => (
                    <button
                      key={d}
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
            ) : (
              <div className="border-t border-[#f4efe6]/10 pt-1.5">
                <div className="flex items-center justify-between text-[11px] font-semibold text-[#f4efe6]">
                  <span className="truncate pr-1">{p2Prof.weapon}</span>
                  <span className="shrink-0 tabular-nums text-[#f05d4f]">{p2Prof.maxHp} HP</span>
                </div>
                <div className="mt-0.5 text-[10px] font-semibold text-[#d9a552]">
                  ULT: {getUltimateDef(hud.p2.fighterClass).name}
                </div>
                <p className="mt-0.5 text-[10px] leading-snug text-[#ede4d4]/70">{p2Prof.description}</p>
              </div>
            )}
          </div>
        </div>

        {/* Bottom Dock: Mode · Stage · Camera · Controls · Start Duel */}
        <div className="flex flex-col items-center gap-2">
          {showControls && (
            <div className="pointer-events-auto grid w-full max-w-3xl grid-cols-1 gap-3 rounded-xl border border-[#f4efe6]/15 bg-[#171311]/94 p-3.5 text-[11px] text-[#ede4d4]/88 sm:grid-cols-3">
              <div>
                <div className="mb-1 font-bold text-[#2de1c2]">Player 1 (Keyboard)</div>
                <div>Move: WASD · Dodge: Space</div>
                <div>Light: F / J / LMB · Heavy: G / K / RMB</div>
                <div>Guard & Parry: C / H · Ult: R</div>
              </div>
              <div>
                <div className="mb-1 font-bold text-[#f05d4f]">Player 2 (Keyboard Backup)</div>
                <div>Move: Arrow Keys · Dodge: Enter / RShift</div>
                <div>Light: I / Num1 · Heavy: O / Num2</div>
                <div>Guard & Parry: P / Num3 · Ult: U / Num4</div>
              </div>
              <div>
                <div className="mb-1 font-bold text-[#ffd166]">Controllers (1 or 2 Pads)</div>
                <div>Move: Left Stick · Dodge: A / B</div>
                <div>Light: X · Heavy: Y / RT</div>
                <div>Guard & Parry: LB / LT · Ult: RB</div>
              </div>
            </div>
          )}

          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2.5 rounded-xl border border-[#f4efe6]/15 bg-[#171311]/90 px-4 py-2.5 shadow-2xl">
            {/* Mode Switch */}
            <div className="flex items-center gap-1 rounded-lg bg-[#231e1b] p-1">
              <button
                onClick={() => onSetMode('local')}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  hud.mode === 'local' ? 'bg-[#d9a552] text-[#1a1510]' : 'text-[#ede4d4]/80 hover:text-[#f4efe6]'
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                2P PvP
              </button>
              <button
                onClick={() => onSetMode('cpu')}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  hud.mode === 'cpu' ? 'bg-[#d9a552] text-[#1a1510]' : 'text-[#ede4d4]/80 hover:text-[#f4efe6]'
                }`}
              >
                <Cpu className="h-3.5 w-3.5" />
                vs CPU
              </button>
            </div>

            {/* Stage Selector */}
            <div className="flex items-center gap-1 rounded-lg bg-[#231e1b] p-1">
              {STAGES.map((st) => (
                <button
                  key={st}
                  onClick={() => onSetStage(st)}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    hud.stage === st
                      ? 'bg-[#3c342e] text-[#f8f0df]'
                      : 'text-[#ede4d4]/65 hover:text-[#f4efe6]'
                  }`}
                >
                  {STAGE_CONFIGS[st].name.split(' ')[1]}
                </button>
              ))}
            </div>

            {/* Camera Style (only relevant in 1P vs CPU) */}
            {hud.mode === 'cpu' && (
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
              onClick={() => setShowControls((v) => !v)}
              className="flex items-center gap-1 rounded-lg border border-[#f4efe6]/15 bg-[#231e1b] px-3 py-2 text-xs font-semibold text-[#ede4d4]/85 transition-colors hover:border-[#f4efe6]/40"
            >
              Controls
              {showControls ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
            </button>

            {/* Primary Start CTA */}
            <button
              onClick={onStartMatch}
              className="flex items-center gap-2 rounded-lg bg-[#d9a552] px-6 py-2 text-sm font-extrabold text-[#1a1510] shadow-md transition-transform duration-150 hover:scale-[1.03] hover:bg-[#e7b96b] active:scale-[0.98]"
            >
              <Swords className="h-4 w-4" />
              Start Duel
            </button>
          </div>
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

    return (
      <div className={`flex-1 max-w-[390px] ${isRight ? 'text-right' : 'text-left'}`}>
        <div className={`mb-1 flex items-center gap-2 ${isRight ? 'flex-row-reverse' : ''}`}>
          <span
            className="font-display text-lg font-extrabold italic leading-none"
            style={{ color: f.accentHex }}
          >
            {f.label}
          </span>
          <span className="text-xs font-semibold text-[#f4efe6]/90">{f.className}</span>
          <span className="text-[11px] text-[#ede4d4]/60">· {bindingLabel(f.binding)}</span>
          {/* Round Win Pips */}
          <div className={`flex items-center gap-1 ${isRight ? 'mr-auto' : 'ml-auto'}`}>
            {Array.from({ length: hud.roundsToWin }).map((_, i) => (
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
        <div className="h-3.5 w-full overflow-hidden rounded-sm border border-[#f4efe6]/20 bg-[#171311]/90">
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
          <div className="h-1.5 flex-1 overflow-hidden rounded-sm bg-[#171311]/88">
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
          <div
            className="h-1.5 w-24 overflow-hidden rounded-sm bg-[#171311]/88"
            style={focusReady ? { boxShadow: '0 0 8px rgba(255,209,102,0.75)' } : undefined}
          >
            <div
              className="h-full"
              style={{
                width: '100%',
                transformOrigin: isRight ? 'right' : 'left',
                transform: `scaleX(${focRatio})`,
                backgroundColor: focusReady ? '#ffd166' : '#c99c52',
              }}
            />
          </div>
        </div>

        <div className={`mt-0.5 flex items-center gap-2 text-[10px] font-semibold ${isRight ? 'flex-row-reverse' : ''}`}>
          <span className="tabular-nums text-[#f4efe6]/80">
            {f.hp}/{f.maxHp}
          </span>
          {f.exhausted && <span className="text-[#f59e0b]">Exhausted</span>}
          {f.guarding && <span className="text-[#60a5fa]">Guard</span>}
          {f.staggered && <span className="text-[#ffd166]">Staggered</span>}
          {focusReady && (
            <span className={`text-[#ffd166] ${isRight ? 'mr-auto' : 'ml-auto'}`}>
              Ultimate Ready [{f.binding.startsWith('pad') ? 'RB' : f.binding === 'arrows' ? 'U' : 'R'}]
            </span>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
      {/* Golden parry vignette flash */}
      {(hud.p1.parryFlash > 0.05 || hud.p2.parryFlash > 0.05) && (
        <div
          className="pointer-events-none fixed inset-0"
          style={{
            boxShadow: `inset 0 0 110px rgba(255, 209, 102, ${Math.max(hud.p1.parryFlash, hud.p2.parryFlash) * 0.4})`,
          }}
        />
      )}

      {/* World-projected subtle P1/P2 head markers */}
      {[hud.p1, hud.p2].map((f) =>
        f.screenVisible && hud.phase === 'fighting' ? (
          <div
            key={f.id}
            className="pointer-events-none fixed -translate-x-1/2 -translate-y-full text-center"
            style={{ left: f.screenX, top: f.screenY }}
          >
            <div
              className="text-[10px] font-bold tracking-wider"
              style={{
                color: f.staggered ? '#ffd166' : f.accentHex,
                textShadow: '0 1px 4px rgba(0,0,0,0.9)',
              }}
            >
              {f.staggered ? 'RIPOSTE!' : f.label}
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
              textShadow: '0 2px 6px rgba(0,0,0,0.8)',
            }}
          >
            {c.text}
          </div>
          {c.sub && (
            <div
              className="mt-0.5 text-[10px] font-bold tracking-wider text-[#f8fafc]"
              style={{ textShadow: '0 1px 4px rgba(0,0,0,0.85)' }}
            >
              {c.sub}
            </div>
          )}
        </div>
      ))}

      {/* Classic Top 1v1 Duel Bar */}
      <div className="fixed inset-x-4 top-4 flex items-start justify-center gap-3 md:inset-x-8 md:gap-5">
        {renderFighterBar(hud.p1, 'left')}

        {/* Round Timer Core */}
        <div className="flex w-[76px] shrink-0 flex-col items-center rounded-lg border border-[#d9a552]/40 bg-[#171311]/90 py-1.5 text-center">
          <span className="text-[10px] font-semibold tracking-wider text-[#e6c47f]">
            R{hud.roundNumber}
          </span>
          <span className="font-display tabular-nums text-3xl font-extrabold leading-none text-[#f8f0df]">
            {hud.roundTimer}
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
            style={{ color: RANK_COLOR[hud.p1.comboRank], textShadow: '0 4px 12px rgba(0,0,0,0.65)' }}
          >
            {hud.p1.comboRank}
          </div>
          <div className="font-display tabular-nums text-xl font-bold leading-none text-[#f4efe6]">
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
      {hud.p2.comboCount >= 2 && (
        <div className="fixed right-6 top-1/3 -translate-y-1/2 text-right">
          <div
            className="font-display text-5xl font-extrabold italic leading-none"
            style={{ color: RANK_COLOR[hud.p2.comboRank], textShadow: '0 4px 12px rgba(0,0,0,0.65)' }}
          >
            {hud.p2.comboRank}
          </div>
          <div className="font-display tabular-nums text-xl font-bold leading-none text-[#f4efe6]">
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
            style={{ textShadow: '0 6px 22px rgba(0,0,0,0.72)' }}
          >
            {hud.bannerText}
          </div>
          {hud.bannerSub && (
            <div
              className="mt-1 text-sm font-bold tracking-widest text-[#f6c453]"
              style={{ textShadow: '0 2px 10px rgba(0,0,0,0.85)' }}
            >
              {hud.bannerSub}
            </div>
          )}
        </div>
      )}

      {/* Subtle bottom control bar */}
      {hud.phase === 'fighting' && (
        <div className="fixed bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-[#171311]/74 px-4 py-1 text-[11px] text-[#efe6d7]/80">
          {hud.mode === 'local'
            ? 'P1: WASD · F/G Light/Hvy · C Guard/Parry · Space Dodge · R Ult   |   P2: Arrows · I/O · P · Enter · U  (Pad: LS · X/Y · LB · A · RB)'
            : 'WASD / LS Move · F/J/X Light · G/K/Y Heavy · C/H/LB Guard & Parry · Space/A Dodge · R/RB Ultimate · Esc Pause'}
        </div>
      )}

      {/* Pause Modal */}
      {hud.phase === 'paused' && (
        <div className="pointer-events-auto fixed inset-0 z-20 flex items-center justify-center bg-[#120f0d]/72 p-4">
          <div className="w-full max-w-sm rounded-xl border border-[#f4efe6]/15 bg-[#1b1714] p-6 text-center shadow-2xl">
            <h2 className="font-display text-4xl font-extrabold italic text-[#f4efe6]">Paused</h2>
            <p className="mt-1 text-xs text-[#ede4d4]/70">
              Round {hud.roundNumber} · {hud.p1.label} {hud.p1.roundsWon} – {hud.p2.roundsWon} {hud.p2.label}
            </p>
            <div className="mt-5 flex flex-col gap-2.5">
              <button
                onClick={onResume}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#d9a552] py-2.5 text-sm font-bold text-[#1a1510] hover:bg-[#e5b869]"
              >
                <Play className="h-4 w-4 fill-current" />
                Resume Duel
              </button>
              <button
                onClick={onStartMatch}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#f4efe6]/20 py-2.5 text-sm font-semibold text-[#f4efe6] hover:border-[#f4efe6]/45"
              >
                <RotateCcw className="h-4 w-4" />
                Restart Match
              </button>
              <button
                onClick={onReturnHome}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#f4efe6]/15 py-2.5 text-sm font-semibold text-[#ede4d4]/80 hover:border-[#f4efe6]/40"
              >
                <Home className="h-4 w-4" />
                Home Page
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Match End Result Modal */}
      {hud.phase === 'match_end' && (
        <div className="pointer-events-auto fixed inset-0 z-20 flex items-center justify-center bg-[#120f0d]/74 p-4">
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
                onClick={onStartMatch}
                className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-[#d9a552] py-3 text-sm font-bold text-[#1a1510] hover:bg-[#e5b869]"
              >
                <RotateCcw className="h-4 w-4" />
                Rematch
              </button>
              <button
                onClick={onReturnHome}
                className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-[#f4efe6]/20 py-3 text-sm font-semibold text-[#f4efe6] hover:border-[#f4efe6]/45"
              >
                <Home className="h-4 w-4" />
                Home
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
