import { assertNotNull } from './Asserts';
import { PopoutWindowService } from './PopoutWindowService';

function createWindow(): Window {
  const iframe = document.createElement('iframe');
  document.body.appendChild(iframe);
  const win = iframe.contentWindow;
  assertNotNull(win);
  return win;
}

function setVisibility(win: Window, state: DocumentVisibilityState): void {
  Object.defineProperty(win.document, 'visibilityState', {
    configurable: true,
    get: () => state,
  });
  win.document.dispatchEvent(new Event('visibilitychange'));
}

function wait(ms: number): Promise<void> {
  return new Promise(resolve => {
    setTimeout(resolve, ms);
  });
}

describe('PopoutWindowService', () => {
  let mainWindow: Window;
  let popout: Window;
  let service: PopoutWindowService;

  beforeEach(() => {
    mainWindow = createWindow();
    popout = createWindow();
    setVisibility(mainWindow, 'visible');
    setVisibility(popout, 'visible');
    service = new PopoutWindowService(mainWindow);
  });

  afterEach(() => {
    service.unregisterWindow(popout);
    document.body.innerHTML = '';
    jest.restoreAllMocks();
  });

  it('lists the main window first, then registered popouts', () => {
    service.registerWindow(popout);
    service.registerWindow(popout);
    service.registerWindow(mainWindow);

    expect(service.getWindows()).toEqual([mainWindow, popout]);
  });

  describe('getVisibleWindow', () => {
    beforeEach(() => {
      service.registerWindow(popout);
    });

    it('prefers the main window when it is visible', () => {
      expect(service.getVisibleWindow()).toBe(mainWindow);
    });

    it('returns a visible popout when the main window is hidden', () => {
      setVisibility(mainWindow, 'hidden');
      expect(service.getVisibleWindow()).toBe(popout);
    });

    it('skips an excluded popout', () => {
      setVisibility(mainWindow, 'hidden');
      expect(service.getVisibleWindow(popout)).toBe(mainWindow);
    });

    it('falls back to the main window when nothing is visible', () => {
      setVisibility(mainWindow, 'hidden');
      setVisibility(popout, 'hidden');
      expect(service.getVisibleWindow()).toBe(mainWindow);
    });
  });

  it('returns the focused window, falling back to the main window', () => {
    service.registerWindow(popout);
    jest.spyOn(mainWindow.document, 'hasFocus').mockReturnValue(false);
    const popoutHasFocus = jest
      .spyOn(popout.document, 'hasFocus')
      .mockReturnValue(true);

    expect(service.getFocusedWindow()).toBe(popout);

    popoutHasFocus.mockReturnValue(false);
    expect(service.getFocusedWindow()).toBe(mainWindow);
  });

  describe('when installed', () => {
    beforeEach(() => {
      service.install();
      service.registerWindow(popout);
    });

    it('moves timers to a popout when the main window is hidden', async () => {
      const callback = jest.fn();
      mainWindow.setTimeout(callback, 10);
      const popoutSetTimeout = jest.spyOn(popout, 'setTimeout');

      setVisibility(mainWindow, 'hidden');
      await wait(30);

      expect(popoutSetTimeout).toHaveBeenCalledTimes(1);
      expect(callback).toHaveBeenCalledTimes(1);
    });

    it('moves timers off a popout that closes', async () => {
      const popoutClearTimeout = jest.spyOn(popout, 'clearTimeout');
      setVisibility(mainWindow, 'hidden');
      const callback = jest.fn();
      mainWindow.setTimeout(callback, 10);

      popout.dispatchEvent(new Event('pagehide'));
      await wait(30);

      expect(popoutClearTimeout).toHaveBeenCalledTimes(1);
      expect(callback).toHaveBeenCalledTimes(1);
    });
  });

  describe('closed listeners', () => {
    it('notifies when a popout page hides, after unregistering it', () => {
      service.registerWindow(popout);
      const listener = jest.fn(() => {
        expect(service.getWindows()).toEqual([mainWindow]);
      });
      service.addWindowClosedListener(listener);

      popout.dispatchEvent(new Event('pagehide'));
      popout.dispatchEvent(new Event('pagehide'));

      expect(listener).toHaveBeenCalledTimes(1);
      expect(listener).toHaveBeenCalledWith(popout);
    });

    it('notifies when polling finds a closed popout', () => {
      jest.useFakeTimers();
      try {
        const pollingService = new PopoutWindowService(window);
        const closedPopout = {
          closed: false,
          document: { addEventListener: jest.fn() },
          addEventListener: jest.fn(),
        } as unknown as Window;
        const listener = jest.fn();
        pollingService.registerWindow(closedPopout);
        pollingService.addWindowClosedListener(listener);

        jest.advanceTimersByTime(1000);
        expect(listener).not.toHaveBeenCalled();

        Object.assign(closedPopout, { closed: true });
        jest.advanceTimersByTime(1000);
        expect(listener).toHaveBeenCalledWith(closedPopout);
        expect(jest.getTimerCount()).toBe(0);
      } finally {
        jest.useRealTimers();
      }
    });

    it('stops notifying a removed listener', () => {
      service.registerWindow(popout);
      const listener = jest.fn();
      const removeListener = service.addWindowClosedListener(listener);

      removeListener();
      popout.dispatchEvent(new Event('pagehide'));

      expect(listener).not.toHaveBeenCalled();
    });
  });

  it('does not notify closed listeners when a popout is unregistered', () => {
    service.registerWindow(popout);
    const listener = jest.fn();
    service.addWindowClosedListener(listener);

    service.unregisterWindow(popout);
    popout.dispatchEvent(new Event('pagehide'));

    expect(listener).not.toHaveBeenCalled();
    expect(service.getWindows()).toEqual([mainWindow]);
  });
});
