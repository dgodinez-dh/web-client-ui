import { WindowScheduler } from './WindowScheduler';

export type WindowClosedListener = (win: Window) => void;

// No event fires reliably on every close, so also poll for closed windows
const CLOSED_POLL_INTERVAL_MS = 1000;

function isVisible(win: Window): boolean {
  try {
    return !win.closed && win.document.visibilityState === 'visible';
  } catch {
    return false;
  }
}

function hasFocus(win: Window): boolean {
  try {
    return !win.closed && win.document.hasFocus();
  } catch {
    return false;
  }
}

/**
 * Tracks the main window and the popout windows it renders UI into. Answers
 * what a single element can't: which window is visible or focused, and when
 * a popout closes. Code rendering into a window should still use its own
 * element's `ownerDocument` and `defaultView`.
 *
 * `install` also makes the main window's timers and animation frames run on
 * a visible window, so popouts keep updating while the main window is hidden.
 */
export class PopoutWindowService {
  readonly mainWindow: Window;

  private readonly popouts = new Map<Window, () => void>();

  private readonly closedListeners = new Set<WindowClosedListener>();

  private readonly scheduler: WindowScheduler;

  private closedPollId: number | undefined;

  constructor(mainWindow: Window) {
    this.mainWindow = mainWindow;
    this.scheduler = new WindowScheduler(mainWindow, exclude =>
      this.getVisibleWindow(exclude)
    );
    this.handleVisibilityChange = this.handleVisibilityChange.bind(this);
    this.checkClosed = this.checkClosed.bind(this);
  }

  /**
   * Replace the main window's timer and animation frame functions. Call from
   * the first module an app imports, before other code keeps references to
   * them.
   */
  install(): void {
    this.scheduler.install();
    this.mainWindow.document.addEventListener(
      'visibilitychange',
      this.handleVisibilityChange
    );
  }

  /**
   * Track a popout window. Register once its document has loaded, since
   * listeners on the initial `about:blank` document are lost on navigation.
   * @param win Same-origin window opened by the main window
   */
  registerWindow(win: Window): void {
    if (win === this.mainWindow || this.popouts.has(win)) {
      return;
    }
    const handlePageHide = (): void => this.handleClosed(win);
    win.document.addEventListener(
      'visibilitychange',
      this.handleVisibilityChange
    );
    win.addEventListener('pagehide', handlePageHide);
    this.popouts.set(win, () => {
      try {
        win.document.removeEventListener(
          'visibilitychange',
          this.handleVisibilityChange
        );
        win.removeEventListener('pagehide', handlePageHide);
      } catch {
        // Window already torn down
      }
    });
    this.scheduler.reschedule();
    if (this.closedPollId == null) {
      this.closedPollId = this.mainWindow.setInterval(
        this.checkClosed,
        CLOSED_POLL_INTERVAL_MS
      );
    }
  }

  /**
   * Stop tracking a popout window. Tasks scheduled on it move to another
   * window. Does not notify closed listeners.
   */
  unregisterWindow(win: Window): void {
    const removeListeners = this.popouts.get(win);
    if (removeListeners == null) {
      return;
    }
    this.popouts.delete(win);
    removeListeners();
    this.scheduler.reschedule(win);
    if (this.popouts.size === 0 && this.closedPollId != null) {
      this.mainWindow.clearInterval(this.closedPollId);
      this.closedPollId = undefined;
    }
  }

  /** The main window followed by registered popouts, in registration order */
  getWindows(): Window[] {
    return [this.mainWindow, ...this.popouts.keys()];
  }

  /**
   * The main window if visible, otherwise the first visible popout. Falls
   * back to the main window when none are visible.
   * @param exclude A window to skip, such as one that is closing
   */
  getVisibleWindow(exclude?: Window): Window {
    if (isVisible(this.mainWindow)) {
      return this.mainWindow;
    }
    return (
      [...this.popouts.keys()].find(win => win !== exclude && isVisible(win)) ??
      this.mainWindow
    );
  }

  /**
   * The window that has focus, for APIs that need a focused document such as
   * clipboard writes. Falls back to the main window.
   */
  getFocusedWindow(): Window {
    return this.getWindows().find(hasFocus) ?? this.mainWindow;
  }

  /**
   * Listen for registered popouts closing, including when their page is
   * reloaded or navigated away. The window is unregistered before listeners
   * are called.
   * @returns Function that removes the listener
   */
  addWindowClosedListener(listener: WindowClosedListener): () => void {
    this.closedListeners.add(listener);
    return () => {
      this.closedListeners.delete(listener);
    };
  }

  private handleVisibilityChange(): void {
    this.scheduler.reschedule();
  }

  private handleClosed(win: Window): void {
    if (!this.popouts.has(win)) {
      return;
    }
    this.unregisterWindow(win);
    this.closedListeners.forEach(listener => listener(win));
  }

  private checkClosed(): void {
    [...this.popouts.keys()]
      .filter(win => win.closed)
      .forEach(win => this.handleClosed(win));
  }
}

let service: PopoutWindowService | undefined;

/** The app's popout window service, created on first use */
export function getPopoutWindowService(): PopoutWindowService {
  if (service == null) {
    service = new PopoutWindowService(window);
  }
  return service;
}

export default PopoutWindowService;
