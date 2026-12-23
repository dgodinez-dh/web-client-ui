import { nanoid } from 'nanoid';
import type GoldenLayout from '@deephaven/golden-layout';
import type {
  Container,
  ItemConfig,
  ReactComponentConfig,
} from '@deephaven/golden-layout';
import { ToastQueue } from '@deephaven/components';
import Log from '@deephaven/log';
import { getPopoutWindowService } from '@deephaven/utils';
import LayoutUtils, { isReactComponentConfig } from '../layout/LayoutUtils';
import type { PanelDehydraterFunction } from '../PanelManager';
import { markPanelMoving } from './PanelMoves';
import PopoutEvent from './PopoutEvent';

const log = Log.module('PopoutManager');

const BLOCKED_MESSAGE =
  'Pop-ups are blocked for this site. Allow pop-ups to pop out panels.';

const TOAST_TIMEOUT_MS = 5000;

/** What the popout manager needs from each dashboard */
export type PopoutDashboard = {
  layout: GoldenLayout;
  dehydrateComponent: PanelDehydraterFunction;
  canPopout: (componentName: string) => boolean;
};

export type PopoutWindowState = {
  id: string;
  window: Window;
  dashboardId: string;
  /** Config of the panel the window shows when it opens */
  initialConfig: ReactComponentConfig;
};

type WindowStatesListener = (
  windowStates: readonly PopoutWindowState[]
) => void;

/**
 * Screen position and size of a panel, used to open its window in the same
 * place
 * @param container The panel's container
 * @returns `window.open` features for the panel's bounds
 */
function getScreenBounds(container: Container): string {
  const element = container.getElement()[0];
  const ownerWindow = element.ownerDocument.defaultView;
  const rect = element.getBoundingClientRect();
  if (ownerWindow == null) {
    return `width=${rect.width},height=${rect.height}`;
  }
  const left = Math.round(ownerWindow.screenX + rect.left);
  const top = Math.round(ownerWindow.screenY + rect.top);
  return `left=${left},top=${top},width=${Math.round(
    rect.width
  )},height=${Math.round(rect.height)}`;
}

/**
 * Remove a panel from its layout without closing it
 * @param dashboard The dashboard that owns the panel
 * @param container The panel's container
 * @returns Config to add the panel to another layout
 */
function takePanel(
  dashboard: PopoutDashboard,
  container: Container
): ReactComponentConfig | null {
  const config = LayoutUtils.getComponentConfigFromContainer(container);
  if (config == null || !isReactComponentConfig(config)) {
    return null;
  }
  const dehydratedConfig = dashboard.dehydrateComponent(
    config.component,
    config
  );
  if (dehydratedConfig == null) {
    return null;
  }
  markPanelMoving(container);
  container.parent.remove();
  // Keep the live props, since some can't be rebuilt from the dehydrated
  // config, such as `fetch` for a chart made from a table without a variable
  return {
    ...dehydratedConfig,
    props: { ...config.props, ...dehydratedConfig.props },
  };
}

/**
 * Copy an item without its width, so its row sizes it
 * @param item The item
 * @returns The copy
 */
function withoutWidth(item: ItemConfig): ItemConfig {
  const copy = { ...item };
  delete copy.width;
  return copy;
}

/**
 * Add popout layouts to a dashboard's layout as extra items in its top row
 * @param content The dashboard layout's content
 * @param popoutContent The content of each popout layout
 * @returns Content with a single root item, since a layout root allows one
 */
function mergeLayoutContent(
  content: ItemConfig[],
  popoutContent: ItemConfig[]
): ItemConfig[] {
  if (popoutContent.length === 0) {
    return content;
  }
  const [first] = content;
  if (content.length === 1 && first.type === 'row') {
    const rowContent = first.content ?? [];
    // Golden-layout scales row widths to fit, so match the average item
    const width = 100 / Math.max(rowContent.length, 1);
    return [
      {
        ...first,
        content: [
          ...rowContent,
          ...popoutContent.map(item => ({ ...item, width })),
        ],
      },
    ];
  }
  const items = [...content, ...popoutContent];
  if (items.length === 1) {
    return items;
  }
  return [{ type: 'row', content: items.map(withoutWidth) }];
}

/**
 * Moves dashboard panels into popout windows and back. The main window keeps
 * running the panels and renders them into each popout through a portal, into
 * a popout layout that shares the dashboard's event hub and components.
 */
export class PopoutManager {
  private readonly popoutUrl: string;

  private readonly dashboards = new Map<string, PopoutDashboard>();

  private windowStates: readonly PopoutWindowState[] = [];

  /** Popout layouts, by window ID */
  private readonly popoutLayouts = new Map<string, GoldenLayout>();

  private readonly listeners = new Set<WindowStatesListener>();

  private removeClosedListener?: () => void;

  /**
   * @param popoutUrl URL of the page popout windows open, `popout.html`
   */
  constructor(popoutUrl: string) {
    this.popoutUrl = popoutUrl;
    this.handleWindowClosed = this.handleWindowClosed.bind(this);
    this.subscribe = this.subscribe.bind(this);
    this.getWindowStates = this.getWindowStates.bind(this);
  }

  /** Start tracking popout windows closing */
  start(): void {
    this.removeClosedListener =
      getPopoutWindowService().addWindowClosedListener(this.handleWindowClosed);
  }

  /** Stop tracking popout windows and close them */
  stop(): void {
    this.removeClosedListener?.();
    this.removeClosedListener = undefined;
    this.closeAll();
  }

  /**
   * Let panels in a dashboard pop out
   * @param dashboardId ID of the dashboard
   * @param dashboard The dashboard's layout and panel functions
   * @returns Function that unregisters the dashboard and closes its windows
   */
  registerDashboard(
    dashboardId: string,
    dashboard: PopoutDashboard
  ): () => void {
    this.dashboards.set(dashboardId, dashboard);
    return () => {
      if (this.dashboards.get(dashboardId) !== dashboard) {
        return;
      }
      this.dashboards.delete(dashboardId);
      this.windowStates
        .filter(state => state.dashboardId === dashboardId)
        .forEach(state => this.closeWindow(state.id));
    };
  }

  /**
   * Get a registered dashboard
   * @param dashboardId ID of the dashboard
   * @returns The dashboard, or undefined if it isn't registered
   */
  getDashboard(dashboardId: string): PopoutDashboard | undefined {
    return this.dashboards.get(dashboardId);
  }

  /**
   * Get the state of each open popout window
   * @returns State of each open window
   */
  getWindowStates(): readonly PopoutWindowState[] {
    return this.windowStates;
  }

  /**
   * Listen for windows opening and closing
   * @param listener Called with the state of each open window when they change
   * @returns Function that removes the listener
   */
  subscribe(listener: WindowStatesListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /**
   * Called by the popout window when its layout is created or destroyed
   * @param windowId ID of the window
   * @param layout The window's layout, or null when it is destroyed
   */
  setPopoutLayout(windowId: string, layout: GoldenLayout | null): void {
    if (layout == null) {
      this.popoutLayouts.delete(windowId);
    } else {
      this.popoutLayouts.set(windowId, layout);
    }
  }

  /**
   * Whether a layout is in a popout window
   * @param layout Layout to check
   * @returns True if the layout is a popout layout
   */
  isPopoutLayout(layout: GoldenLayout): boolean {
    return [...this.popoutLayouts.values()].includes(layout);
  }

  /**
   * Whether a panel can pop out from its dashboard
   * @param container Container of the panel
   * @returns True if the panel's dashboard allows it to pop out
   */
  canPopout(container: Container): boolean {
    const dashboard = this.getMainDashboard(container.layoutManager);
    const config = LayoutUtils.getComponentConfigFromContainer(container);
    return (
      dashboard != null &&
      config != null &&
      isReactComponentConfig(config) &&
      dashboard.canPopout(config.component)
    );
  }

  /**
   * Move a panel from its dashboard into a new window. Shows a toast if the
   * browser blocks the window.
   * @param container Container of the panel
   */
  popOut(container: Container): void {
    const dashboardId = this.getDashboardIdForMainLayout(
      container.layoutManager
    );
    const dashboard =
      dashboardId == null ? undefined : this.dashboards.get(dashboardId);
    if (
      dashboardId == null ||
      dashboard == null ||
      !this.canPopout(container)
    ) {
      log.warn('Panel cannot pop out', container);
      return;
    }

    const id = nanoid();
    const popoutWindow = window.open(
      this.popoutUrl,
      `deephaven-popout-${id}`,
      `popup,${getScreenBounds(container)}`
    );
    if (popoutWindow == null) {
      ToastQueue.negative(BLOCKED_MESSAGE, { timeout: TOAST_TIMEOUT_MS });
      return;
    }

    const initialConfig = takePanel(dashboard, container);
    if (initialConfig == null) {
      popoutWindow.close();
      return;
    }

    this.setWindowStates([
      ...this.windowStates,
      { id, window: popoutWindow, dashboardId, initialConfig },
    ]);
    this.notifyLayoutChanged(dashboardId);
  }

  /**
   * Move a panel from a popout window back to its dashboard. Closes the window
   * if it has no panels left.
   * @param container Container of the panel
   */
  popIn(container: Container): void {
    const windowId = this.getWindowIdForLayout(container.layoutManager);
    const state = this.windowStates.find(({ id }) => id === windowId);
    const dashboard =
      state == null ? undefined : this.dashboards.get(state.dashboardId);
    if (windowId == null || dashboard == null) {
      log.warn('Panel is not in a popout window', container);
      return;
    }

    const config = takePanel(dashboard, container);
    if (config == null) {
      return;
    }
    LayoutUtils.openComponent({ root: dashboard.layout.root, config });
    this.closeWindowIfEmpty(windowId);
  }

  /**
   * Called by the popout window when its layout changes
   * @param windowId ID of the window
   */
  handlePopoutLayoutChanged(windowId: string): void {
    const state = this.windowStates.find(({ id }) => id === windowId);
    if (state == null) {
      return;
    }
    this.notifyLayoutChanged(state.dashboardId);
    this.closeWindowIfEmpty(windowId);
  }

  /**
   * Add the panels in a dashboard's popout windows to its layout, so saving
   * the layout keeps them. They reopen in the dashboard, since browsers only
   * open windows when the user clicks.
   * @param dashboardId ID of the dashboard
   * @param content The dashboard layout's content
   * @returns The content with the popout panels added
   */
  getMergedLayoutContent(
    dashboardId: string,
    content: ItemConfig[]
  ): ItemConfig[] {
    const popoutContent = this.windowStates
      .filter(state => state.dashboardId === dashboardId)
      .flatMap((state): ItemConfig[] => {
        const popoutLayout = this.popoutLayouts.get(state.id);
        // The window hasn't loaded yet
        if (popoutLayout == null) {
          return [{ type: 'stack', content: [state.initialConfig] }];
        }
        return popoutLayout.toConfig().content;
      });
    return mergeLayoutContent(content, popoutContent);
  }

  /**
   * Close a window if its layout has no panels left
   * @param windowId ID of the window
   */
  closeWindowIfEmpty(windowId: string): void {
    const layout = this.popoutLayouts.get(windowId);
    if (layout != null && layout.root.contentItems.length === 0) {
      this.closeWindow(windowId);
    }
  }

  /**
   * Close a window. Panels still in it close and go to their dashboard's
   * closed panels.
   * @param windowId ID of the window
   */
  closeWindow(windowId: string): void {
    const state = this.windowStates.find(({ id }) => id === windowId);
    if (state == null) {
      return;
    }
    getPopoutWindowService().unregisterWindow(state.window);
    this.setWindowStates(this.windowStates.filter(({ id }) => id !== windowId));
    state.window.close();
    this.notifyLayoutChanged(state.dashboardId);
  }

  /**
   * Return the panel of a window that closed before it loaded, since it never
   * rendered there
   * @param windowId ID of the window
   */
  handleClosedBeforeLoad(windowId: string): void {
    const state = this.windowStates.find(({ id }) => id === windowId);
    if (state == null) {
      return;
    }
    this.setWindowStates(this.windowStates.filter(({ id }) => id !== windowId));
    const dashboard = this.dashboards.get(state.dashboardId);
    if (dashboard != null) {
      LayoutUtils.openComponent({
        root: dashboard.layout.root,
        config: state.initialConfig,
      });
    }
    this.notifyLayoutChanged(state.dashboardId);
  }

  /**
   * Close all popout windows. Doesn't notify dashboards, so the main window
   * unloading doesn't save layouts without the popout panels.
   */
  private closeAll(): void {
    const { windowStates } = this;
    this.setWindowStates([]);
    windowStates.forEach(state => {
      getPopoutWindowService().unregisterWindow(state.window);
      state.window.close();
    });
  }

  /**
   * The user closed or reloaded a popout, so its panels close
   * @param win The window that closed
   */
  private handleWindowClosed(win: Window): void {
    const state = this.windowStates.find(({ window }) => window === win);
    if (state == null) {
      return;
    }
    this.setWindowStates(
      this.windowStates.filter(({ window }) => window !== win)
    );
    this.notifyLayoutChanged(state.dashboardId);
  }

  /**
   * Tell a dashboard its popout panels changed, so it saves its layout
   * @param dashboardId ID of the dashboard
   */
  private notifyLayoutChanged(dashboardId: string): void {
    this.dashboards
      .get(dashboardId)
      ?.layout.eventHub.emit(PopoutEvent.LAYOUT_CHANGED);
  }

  /**
   * Get the dashboard whose main layout is the given layout
   * @param layout Layout to look up
   * @returns The dashboard, or undefined if the layout isn't a main layout
   */
  private getMainDashboard(layout: GoldenLayout): PopoutDashboard | undefined {
    const dashboardId = this.getDashboardIdForMainLayout(layout);
    return dashboardId == null ? undefined : this.dashboards.get(dashboardId);
  }

  /**
   * Get the ID of the dashboard whose main layout is the given layout
   * @param layout Layout to look up
   * @returns The dashboard ID, or undefined if the layout isn't a main layout
   */
  private getDashboardIdForMainLayout(
    layout: GoldenLayout
  ): string | undefined {
    return [...this.dashboards].find(
      ([, dashboard]) => dashboard.layout === layout
    )?.[0];
  }

  /**
   * Get the ID of the window that shows the given popout layout
   * @param layout Layout to look up
   * @returns The window ID, or undefined if the layout isn't a popout layout
   */
  private getWindowIdForLayout(layout: GoldenLayout): string | undefined {
    return [...this.popoutLayouts].find(
      ([, popoutLayout]) => popoutLayout === layout
    )?.[0];
  }

  /**
   * Update the state of the open windows and notify listeners
   * @param windowStates State of each open window
   */
  private setWindowStates(windowStates: readonly PopoutWindowState[]): void {
    this.windowStates = windowStates;
    this.listeners.forEach(listener => listener(windowStates));
  }
}

export default PopoutManager;
