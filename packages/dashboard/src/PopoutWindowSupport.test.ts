import type GoldenLayout from '@deephaven/golden-layout';
import type {
  Container,
  ItemConfig,
  ReactComponentConfig,
} from '@deephaven/golden-layout';
import { ToastQueue } from '@deephaven/components';
import { TestUtils } from '@deephaven/test-utils';
import LayoutUtils from './layout/LayoutUtils';
import PopoutManager, { type PopoutDashboard } from './popout/PopoutManager';
import { consumePanelMoving } from './popout/PanelMoves';
import PopoutEvent from './popout/PopoutEvent';
import { getPopoutTitle } from './popout/PopoutWindow';

/**
 * Panels move between the dashboard and popout windows without closing
 */
const POPOUT_URL = 'http://localhost/popout.html';
const DASHBOARD_ID = 'dashboard';

const FETCH = jest.fn();

const PANEL_CONFIG: ReactComponentConfig = {
  type: 'react-component',
  component: 'TestPanel',
  title: 'Test',
  id: 'panel',
  props: { value: 'live', fetch: FETCH },
};

/** The panel's config after a move: dehydrated state plus its live props */
const MOVED_CONFIG: ReactComponentConfig = {
  ...PANEL_CONFIG,
  props: { value: 'dehydrated', fetch: FETCH },
};

let manager: PopoutManager;
let mainLayout: GoldenLayout;
let dashboard: PopoutDashboard;
let popoutWindow: Window;

function makeLayout(
  contentItems: unknown[] = [],
  content: ItemConfig[] = []
): GoldenLayout {
  return TestUtils.createMockProxy<GoldenLayout>({
    root: TestUtils.createMockProxy<GoldenLayout['root']>({ contentItems }),
    eventHub: TestUtils.createMockProxy<GoldenLayout['eventHub']>({
      emit: jest.fn(),
    }),
    toConfig: jest.fn(() => ({ content })) as GoldenLayout['toConfig'],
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
    dehydrateComponent: jest.fn((_name, config) => ({
      ...config,
      props: { value: 'dehydrated' },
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
        initialConfig: MOVED_CONFIG,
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
      config: MOVED_CONFIG,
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

describe('PopoutManager saved layouts', () => {
  const MAIN_STACK: ItemConfig = { type: 'stack', content: [] };

  it('keeps the layout when no panels are popped out', () => {
    const content = [MAIN_STACK];

    expect(manager.getMergedLayoutContent(DASHBOARD_ID, content)).toBe(content);
  });

  it('adds a loading popout panel to a new row', () => {
    manager.popOut(makeContainer(mainLayout));

    expect(manager.getMergedLayoutContent(DASHBOARD_ID, [MAIN_STACK])).toEqual([
      {
        type: 'row',
        content: [MAIN_STACK, { type: 'stack', content: [MOVED_CONFIG] }],
      },
    ]);
  });

  it('adds loaded popout layouts to the top row', () => {
    manager.popOut(makeContainer(mainLayout));
    const [{ id }] = manager.getWindowStates();
    const popoutStack: ItemConfig = { type: 'stack', content: [PANEL_CONFIG] };
    manager.setPopoutLayout(id, makeLayout([{}], [popoutStack]));
    const row: ItemConfig = {
      type: 'row',
      content: [
        { ...MAIN_STACK, width: 50 },
        { ...MAIN_STACK, width: 50 },
      ],
    };

    expect(manager.getMergedLayoutContent(DASHBOARD_ID, [row])).toEqual([
      {
        ...row,
        content: [...(row.content ?? []), { ...popoutStack, width: 50 }],
      },
    ]);
  });

  it('uses the popout layout when the dashboard is empty', () => {
    manager.popOut(makeContainer(mainLayout));

    expect(manager.getMergedLayoutContent(DASHBOARD_ID, [])).toEqual([
      { type: 'stack', content: [MOVED_CONFIG] },
    ]);
  });

  it('only adds the popouts of the given dashboard', () => {
    manager.popOut(makeContainer(mainLayout));
    const content = [MAIN_STACK];

    expect(manager.getMergedLayoutContent('other', content)).toBe(content);
  });

  it('notifies the dashboard when its popout panels change', () => {
    manager.popOut(makeContainer(mainLayout));
    const [{ id }] = manager.getWindowStates();
    manager.setPopoutLayout(id, makeLayout([{}]));
    manager.handlePopoutLayoutChanged(id);
    manager.closeWindow(id);

    expect(mainLayout.eventHub.emit).toHaveBeenCalledTimes(3);
    expect(mainLayout.eventHub.emit).toHaveBeenCalledWith(
      PopoutEvent.LAYOUT_CHANGED
    );
  });

  it('does not notify the dashboard when it stops', () => {
    manager.popOut(makeContainer(mainLayout));
    jest.mocked(mainLayout.eventHub.emit).mockClear();

    manager.stop();

    expect(mainLayout.eventHub.emit).not.toHaveBeenCalled();
  });
});

describe('getPopoutTitle', () => {
  it.each([
    ['Code Studio', 'Table', 'Code Studio – Table'],
    [undefined, 'Table', 'Table'],
    ['Code Studio', undefined, 'Code Studio'],
    [undefined, undefined, 'Deephaven'],
    ['', '', 'Deephaven'],
  ])('titles %p and %p give %p', (dashboardTitle, panelTitle, expected) => {
    expect(getPopoutTitle(dashboardTitle, panelTitle)).toBe(expected);
  });
});
