import { assertNotNull } from './Asserts';
import { WindowScheduler } from './WindowScheduler';

function createWindow(): Window {
  const iframe = document.createElement('iframe');
  document.body.appendChild(iframe);
  const win = iframe.contentWindow;
  assertNotNull(win);
  return win;
}

function wait(ms: number): Promise<void> {
  return new Promise(resolve => {
    setTimeout(resolve, ms);
  });
}

describe('WindowScheduler', () => {
  let mainWindow: Window;
  let popout: Window;
  let host: Window;
  let scheduler: WindowScheduler;

  beforeEach(() => {
    mainWindow = createWindow();
    popout = createWindow();
    host = mainWindow;
    scheduler = new WindowScheduler(mainWindow, exclude =>
      host === exclude ? mainWindow : host
    );
    scheduler.install();
  });

  afterEach(() => {
    document.body.innerHTML = '';
    jest.restoreAllMocks();
  });

  it('runs timeouts with their arguments on the host window', async () => {
    host = popout;
    const popoutSetTimeout = jest.spyOn(popout, 'setTimeout');
    const callback = jest.fn();

    mainWindow.setTimeout(callback, 5, 'a', 1);
    await wait(20);

    expect(popoutSetTimeout).toHaveBeenCalledTimes(1);
    expect(callback).toHaveBeenCalledWith('a', 1);
  });

  it('clears a timeout before it fires', async () => {
    const callback = jest.fn();

    const id = mainWindow.setTimeout(callback, 5);
    mainWindow.clearTimeout(id);
    await wait(20);

    expect(callback).not.toHaveBeenCalled();
  });

  it('moves a pending timeout to the new host and fires it once', async () => {
    const callback = jest.fn();
    mainWindow.setTimeout(callback, 10);
    const popoutSetTimeout = jest.spyOn(popout, 'setTimeout');

    host = popout;
    scheduler.reschedule();
    await wait(30);

    expect(popoutSetTimeout).toHaveBeenCalledTimes(1);
    expect(popoutSetTimeout.mock.calls[0][1]).toBeLessThanOrEqual(10);
    expect(callback).toHaveBeenCalledTimes(1);
  });

  it('clears a timeout after it moved', async () => {
    const callback = jest.fn();
    const id = mainWindow.setTimeout(callback, 10);

    host = popout;
    scheduler.reschedule();
    mainWindow.clearTimeout(id);
    await wait(30);

    expect(callback).not.toHaveBeenCalled();
  });

  it('keeps an interval firing after it moved, until cleared', async () => {
    const callback = jest.fn();
    const id = mainWindow.setInterval(callback, 5);
    await wait(18);
    const countBeforeMove = callback.mock.calls.length;
    expect(countBeforeMove).toBeGreaterThan(0);

    host = popout;
    scheduler.reschedule();
    await wait(18);
    const countAfterMove = callback.mock.calls.length;
    expect(countAfterMove).toBeGreaterThan(countBeforeMove);

    mainWindow.clearInterval(id);
    await wait(18);
    expect(callback).toHaveBeenCalledTimes(countAfterMove);
  });

  it('moves tasks off an excluded window', async () => {
    host = popout;
    const popoutClearTimeout = jest.spyOn(popout, 'clearTimeout');
    const callback = jest.fn();
    mainWindow.setTimeout(callback, 10);

    scheduler.reschedule(popout);
    await wait(30);

    expect(popoutClearTimeout).toHaveBeenCalledTimes(1);
    expect(callback).toHaveBeenCalledTimes(1);
  });

  it('passes frame timestamps relative to the main window time origin', () => {
    host = popout;
    let frameCallback: FrameRequestCallback | undefined;
    jest.spyOn(popout, 'requestAnimationFrame').mockImplementation(cb => {
      frameCallback = cb;
      return 1;
    });
    const callback = jest.fn();

    mainWindow.requestAnimationFrame(callback);
    assertNotNull(frameCallback);
    frameCallback(100);

    expect(callback).toHaveBeenCalledWith(
      100 + popout.performance.timeOrigin - mainWindow.performance.timeOrigin
    );
  });

  it('cancels a frame', () => {
    host = popout;
    jest.spyOn(popout, 'requestAnimationFrame').mockReturnValue(7);
    const popoutCancel = jest
      .spyOn(popout, 'cancelAnimationFrame')
      .mockImplementation(() => undefined);

    const id = mainWindow.requestAnimationFrame(jest.fn());
    mainWindow.cancelAnimationFrame(id);

    expect(popoutCancel).toHaveBeenCalledWith(7);
  });

  it('clears timers created before install', async () => {
    const otherWindow = createWindow();
    const callback = jest.fn();
    const id = otherWindow.setTimeout(callback, 5);
    new WindowScheduler(otherWindow, () => otherWindow).install();

    otherWindow.clearTimeout(id);
    await wait(20);

    expect(callback).not.toHaveBeenCalled();
  });
});
