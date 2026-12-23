import type GoldenLayout from '@deephaven/golden-layout';
import type { Container, ReactComponentConfig } from '@deephaven/golden-layout';
import { ToastQueue } from '@deephaven/components';
import { TestUtils } from '@deephaven/test-utils';
import LayoutUtils from './layout/LayoutUtils';
import PopoutManager, { type PopoutDashboard } from './popout/PopoutManager';
import { consumePanelMoving } from './popout/PanelMoves';

/**
 * Panels move between the dashboard and popout windows without closing
 */
const POPOUT_URL = 'http://localhost/popout.html';
const DASHBOARD_ID = 'dashboard';

const PANEL_CONFIG: ReactComponentConfig = {
  type: 'react-component',
  component: 'TestPanel',
  title: 'Test',
  id: 'panel',
  props: { value: 'dehydrated' },
};

let manager: PopoutManager;
let mainLayout: GoldenLayout;
let dashboard: PopoutDashboard;
let popoutWindow: Window;

function makeLayout(contentItems: unknown[] = []): GoldenLayout {
  return TestUtils.createMockProxy<GoldenLayout>({
    root: TestUtils.createMockProxy<GoldenLayout['root']>({ contentItems }),
  });
}

function makeContainer(layout: GoldenLayout): Container {
  return TestUtils.createMockProxy<Container>({
    layoutManager: layout,
    getElement: jest.fn(() => [document.createElement('div')]),
    parent: TestUtils.createMockProxy<Container['parent']>({
      remove: jest.fn(),
    }),
    _config: PANEL_CONFIG,
  } as Partial<Container>);
}

beforeEach(() => {
  manager = new PopoutManager(POPOUT_URL);
  mainLayout = makeLayout();
  dashboard = {
    layout: mainLayout,
    dehydrateComponent: jest.fn((_name, config) => config),
    hydrateComponent: jest.fn((_name, props) => ({
      ...props,
      value: 'hydrated',
    })),
    canPopout: jest.fn(() => true),
  };
  manager.registerDashboard(DASHBOARD_ID, dashboard);
  popoutWindow = TestUtils.createMockProxy<Window>({ close: jest.fn() });
  jest.spyOn(window, 'open').mockReturnValue(popoutWindow);
  jest.spyOn(LayoutUtils, 'openComponent').mockImplementation(() => undefined);
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('PopoutManager', () => {
  it('moves a panel into a new window', () => {
    const listener = jest.fn();
    manager.subscribe(listener);
    const container = makeContainer(mainLayout);

    manager.popOut(container);

    expect(window.open).toHaveBeenCalledWith(
      POPOUT_URL,
      expect.stringMatching(/^deephaven-popout-/),
      expect.stringMatching(/^popup,/)
    );
    expect(container.parent.remove).toHaveBeenCalled();
    expect(consumePanelMoving(container)).toBe(true);
    expect(manager.getWindowStates()).toEqual([
      expect.objectContaining({
        window: popoutWindow,
        dashboardId: DASHBOARD_ID,
        initialConfig: { ...PANEL_CONFIG, props: { value: 'hydrated' } },
      }),
    ]);
    expect(listener).toHaveBeenCalledWith(manager.getWindowStates());
  });

  it('keeps the panel and shows a toast when pop-ups are blocked', () => {
    jest.spyOn(window, 'open').mockReturnValue(null);
    const toast = jest.spyOn(ToastQueue, 'negative');
    const container = makeContainer(mainLayout);

    manager.popOut(container);

    expect(toast).toHaveBeenCalled();
    expect(container.parent.remove).not.toHaveBeenCalled();
    expect(manager.getWindowStates()).toEqual([]);
  });

  it('does not pop out panels that the dashboard blocks', () => {
    jest.mocked(dashboard.canPopout).mockReturnValue(false);
    const container = makeContainer(mainLayout);

    expect(manager.canPopout(container)).toBe(false);
    manager.popOut(container);

    expect(window.open).not.toHaveBeenCalled();
    expect(container.parent.remove).not.toHaveBeenCalled();
  });

  it('does not pop out panels from unregistered layouts', () => {
    const container = makeContainer(makeLayout());

    expect(manager.canPopout(container)).toBe(false);
  });

  it('returns a panel to the dashboard and closes the empty window', () => {
    manager.popOut(makeContainer(mainLayout));
    const [{ id }] = manager.getWindowStates();
    const popoutLayout = makeLayout();
    manager.setPopoutLayout(id, popoutLayout);
    const container = makeContainer(popoutLayout);

    expect(manager.isPopoutLayout(popoutLayout)).toBe(true);
    manager.popIn(container);

    expect(container.parent.remove).toHaveBeenCalled();
    expect(LayoutUtils.openComponent).toHaveBeenCalledWith({
      root: mainLayout.root,
      config: { ...PANEL_CONFIG, props: { value: 'hydrated' } },
    });
    expect(popoutWindow.close).toHaveBeenCalled();
    expect(manager.getWindowStates()).toEqual([]);
  });

  it('keeps a window open while it has panels', () => {
    manager.popOut(makeContainer(mainLayout));
    const [{ id }] = manager.getWindowStates();
    manager.setPopoutLayout(id, makeLayout([{}]));

    manager.closeWindowIfEmpty(id);

    expect(popoutWindow.close).not.toHaveBeenCalled();
  });

  it('returns the panel when the window closes before it loads', () => {
    manager.popOut(makeContainer(mainLayout));
    const [{ id, initialConfig }] = manager.getWindowStates();

    manager.handleClosedBeforeLoad(id);

    expect(LayoutUtils.openComponent).toHaveBeenCalledWith({
      root: mainLayout.root,
      config: initialConfig,
    });
    expect(manager.getWindowStates()).toEqual([]);
  });

  it("closes a dashboard's windows when it unregisters", () => {
    const otherLayout = makeLayout();
    const unregister = manager.registerDashboard('other', {
      ...dashboard,
      layout: otherLayout,
    });
    manager.popOut(makeContainer(otherLayout));

    unregister();

    expect(popoutWindow.close).toHaveBeenCalled();
    expect(manager.getWindowStates()).toEqual([]);
  });

  it('closes all windows when it stops', () => {
    manager.start();
    manager.popOut(makeContainer(mainLayout));

    manager.stop();

    expect(popoutWindow.close).toHaveBeenCalled();
    expect(manager.getWindowStates()).toEqual([]);
  });
});
