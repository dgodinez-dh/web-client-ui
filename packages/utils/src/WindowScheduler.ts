type TaskKind = 'timeout' | 'interval' | 'frame';

type TaskCallback = (...args: unknown[]) => void;

interface ScheduledTask {
  kind: TaskKind;
  callback: TaskCallback;
  args: unknown[];
  delay: number;
  /** Epoch ms when a timeout is due, kept so a moved timeout fires on time */
  due: number;
  /** Window whose native timer queue currently holds the task */
  host: Window;
  /** Id returned by the host's native scheduling function */
  nativeId: number;
}

interface NativeTimers {
  setTimeout: (handler: TimerHandler, timeout?: number) => number;
  setInterval: (handler: TimerHandler, timeout?: number) => number;
  clearTimeout: (id?: number) => void;
  clearInterval: (id?: number) => void;
  requestAnimationFrame: (callback: FrameRequestCallback) => number;
  cancelAnimationFrame: (id: number) => void;
}

/**
 * Picks the window that should run timers and animation frames.
 * @param exclude A window that is closing and must not be picked
 */
export type GetHostWindow = (exclude?: Window) => Window;

// Above any id the browser issues, so ids from before install still clear natively
const FIRST_TASK_ID = 1_000_000_000;

function getNativeTimers(win: Window): NativeTimers {
  return {
    setTimeout: win.setTimeout.bind(win),
    setInterval: win.setInterval.bind(win),
    clearTimeout: win.clearTimeout.bind(win),
    clearInterval: win.clearInterval.bind(win),
    requestAnimationFrame: win.requestAnimationFrame.bind(win),
    cancelAnimationFrame: win.cancelAnimationFrame.bind(win),
  };
}

/**
 * Replaces a window's timer and animation frame functions so they run on
 * another window when needed. Browsers throttle timers and stop animation
 * frames in a hidden window. Popouts run their code in the main window, so
 * they would stop updating whenever the main window is hidden.
 *
 * Callers keep the ids returned by the replaced functions. Moving a task to
 * another window changes only its native id.
 */
export class WindowScheduler {
  private readonly mainWindow: Window;

  private readonly getHostWindow: GetHostWindow;

  private readonly native: NativeTimers;

  private readonly hostTimers = new WeakMap<Window, NativeTimers>();

  private readonly tasks = new Map<number, ScheduledTask>();

  private nextId = FIRST_TASK_ID;

  private isInstalled = false;

  constructor(mainWindow: Window, getHostWindow: GetHostWindow) {
    this.mainWindow = mainWindow;
    this.getHostWindow = getHostWindow;
    this.native = getNativeTimers(mainWindow);
  }

  /**
   * Replace the main window's timer and animation frame functions. Must run
   * before other code keeps references to them.
   */
  install(): void {
    if (this.isInstalled) {
      return;
    }
    this.isInstalled = true;
    const { mainWindow, native } = this;

    mainWindow.setTimeout = ((
      handler: TimerHandler,
      delay?: number,
      ...args: unknown[]
    ) =>
      typeof handler === 'function'
        ? this.add('timeout', handler as TaskCallback, delay, args)
        : native.setTimeout(handler, delay)) as Window['setTimeout'];

    mainWindow.setInterval = ((
      handler: TimerHandler,
      delay?: number,
      ...args: unknown[]
    ) =>
      typeof handler === 'function'
        ? this.add('interval', handler as TaskCallback, delay, args)
        : native.setInterval(handler, delay)) as Window['setInterval'];

    mainWindow.clearTimeout = (id?: number) =>
      this.clear(id, native.clearTimeout);
    mainWindow.clearInterval = (id?: number) =>
      this.clear(id, native.clearInterval);

    mainWindow.requestAnimationFrame = (callback: FrameRequestCallback) =>
      this.add('frame', callback as TaskCallback, 0, []);
    mainWindow.cancelAnimationFrame = (id: number) =>
      this.clear(id, native.cancelAnimationFrame);
  }

  /**
   * Move pending tasks to the window `getHostWindow` now picks. Call when
   * window visibility changes, or before a window closes.
   * @param exclude A window that is closing; its tasks always move
   */
  reschedule(exclude?: Window): void {
    const host = this.getHostWindow(exclude);
    this.tasks.forEach((task, id) => {
      if (task.host !== host) {
        this.cancelOnHost(task);
        this.schedule(id, task, host);
      }
    });
  }

  /**
   * Track a new task and schedule it on the current host window.
   * @param kind Which replaced function created the task
   * @param callback Function to call when the task runs
   * @param delay Milliseconds to wait; ignored for frames
   * @param args Arguments passed to timer callbacks
   * @returns Id the caller uses to clear the task
   */
  private add(
    kind: TaskKind,
    callback: TaskCallback,
    delay: number | undefined,
    args: unknown[]
  ): number {
    this.nextId += 1;
    const id = this.nextId;
    // Match native coercion: callers may pass strings, NaN, or negatives
    const normalizedDelay = Math.max(0, Number(delay) || 0);
    this.schedule(
      id,
      {
        kind,
        callback,
        args,
        delay: normalizedDelay,
        due: Date.now() + normalizedDelay,
        host: this.mainWindow,
        nativeId: 0,
      },
      this.getHostWindow()
    );
    return id;
  }

  /**
   * Schedule a task with the host window's native function and record where
   * it is. Cancel it on its previous host first when moving it.
   * @param id Id returned to the caller, unchanged when the task moves
   * @param task Task to schedule
   * @param host Window whose native function runs the task
   */
  private schedule(id: number, task: ScheduledTask, host: Window): void {
    const timers = this.getTimers(host);
    let nativeId: number;
    if (task.kind === 'frame') {
      // Frame timestamps are relative to the host's time origin
      const offset =
        host.performance.timeOrigin - this.mainWindow.performance.timeOrigin;
      nativeId = timers.requestAnimationFrame(time => {
        this.tasks.delete(id);
        task.callback(time + offset);
      });
    } else if (task.kind === 'interval') {
      nativeId = timers.setInterval(
        () => task.callback(...task.args),
        task.delay
      );
    } else {
      nativeId = timers.setTimeout(
        () => {
          this.tasks.delete(id);
          task.callback(...task.args);
        },
        Math.max(0, task.due - Date.now())
      );
    }
    this.tasks.set(id, { ...task, host, nativeId });
  }

  /**
   * @param id Id returned by one of the replaced functions
   * @param clearNative Clears ids issued natively before install
   */
  private clear(
    id: number | undefined,
    clearNative: (nativeId: number) => void
  ): void {
    if (id == null) {
      return;
    }
    const task = this.tasks.get(id);
    if (task == null) {
      clearNative(id);
      return;
    }
    this.tasks.delete(id);
    this.cancelOnHost(task);
  }

  /**
   * Cancel a task's native timer or frame on the window that holds it. Does
   * not remove the task from `tasks`.
   * @param task Task to cancel; its host may already be closed
   */
  private cancelOnHost(task: ScheduledTask): void {
    const { host, kind, nativeId } = task;
    try {
      if (host.closed) {
        return;
      }
      const timers = this.getTimers(host);
      if (kind === 'frame') {
        timers.cancelAnimationFrame(nativeId);
      } else if (kind === 'interval') {
        timers.clearInterval(nativeId);
      } else {
        timers.clearTimeout(nativeId);
      }
    } catch {
      // The host window is being torn down, so its timers won't fire
    }
  }

  /**
   * Native timer functions for a window. The main window's are the ones saved
   * before install, since its own functions are replaced.
   * @param host Window to get the timer functions of
   * @returns Timer functions bound to the window
   */
  private getTimers(host: Window): NativeTimers {
    if (host === this.mainWindow) {
      return this.native;
    }
    let timers = this.hostTimers.get(host);
    if (timers == null) {
      timers = getNativeTimers(host);
      this.hostTimers.set(host, timers);
    }
    return timers;
  }
}

export default WindowScheduler;
