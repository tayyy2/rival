export interface GameLoopCallbacks {
  onFrame: (rawDt: number) => void;
  getGlContext: () => WebGL2RenderingContext;
}

/**
 * Manages the render/simulation loop with clamped delta-time and safe GPU-fence
 * pacing when running on software WebGL renderers.
 */
export class GameLoop {
  private frameId = 0;
  private disposed = false;
  private running = false;
  private lastTs = 0;
  private readonly isSoftwareGl: boolean;
  private readonly maxDt: number;
  private readonly cb: GameLoopCallbacks;

  constructor(isSoftwareGl: boolean, cb: GameLoopCallbacks, maxDt = 0.033) {
    this.isSoftwareGl = isSoftwareGl;
    this.cb = cb;
    this.maxDt = maxDt;
  }

  public start(): void {
    if (this.running || this.disposed) return;
    this.running = true;
    this.lastTs = performance.now();
    this.scheduleNext();
  }

  public stop(): void {
    this.running = false;
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
  }

  private scheduleNext(): void {
    if (this.disposed || !this.running) return;
    if (this.isSoftwareGl) this.afterDraw(this.tick);
    else this.frameId = requestAnimationFrame(this.tick);
  }

  private afterDraw(next: () => void): void {
    const gl = this.cb.getGlContext();
    const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed || !this.running) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(next, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed || !this.running) return;
    const now = performance.now();
    const rawDt = Math.min(Math.max((now - this.lastTs) / 1000, 0.001), this.maxDt);
    this.lastTs = now;
    this.cb.onFrame(rawDt);
    this.scheduleNext();
  };
}
