import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { UNSAFE_PortalProvider as PortalProvider } from 'react-aria';
import GoldenLayout from '@deephaven/golden-layout';
import { ContextMenuRoot, SpectrumThemeProvider } from '@deephaven/components';
import { getPopoutWindowService } from '@deephaven/utils';
import LayoutUtils from '../layout/LayoutUtils';
import { LayoutManagerContext } from '../layout/LayoutManagerContext';
import { DashboardIdContext } from '../useDashboardId';
import { FiberProvider } from '../useFiber';
import type PopoutManager from './PopoutManager';
import type { PopoutWindowState } from './PopoutManager';
import useMirroredStyles from './useMirroredStyles';
import './PopoutWindow.css';

// Listeners added before the popout page loads are lost, so poll instead
const LOAD_POLL_MS = 50;

const DEFAULT_TITLE = 'Deephaven';

type PopoutWindowProps = {
  manager: PopoutManager;
  state: PopoutWindowState;
};

/**
 * The element to render into once the popout page has loaded
 * @param popoutWindow The popout window
 * @returns The page's root element, or null if it hasn't loaded yet
 */
function getPopoutRoot(popoutWindow: Window): HTMLElement | null {
  try {
    // The initial about:blank document has no root element
    return popoutWindow.document.readyState === 'complete'
      ? popoutWindow.document.getElementById('root')
      : null;
  } catch {
    return null;
  }
}

/**
 * Title of the first panel in a layout, used as the window title
 * @param layout The popout layout
 * @returns The panel's title, or undefined if the layout has no panels
 */
function getPanelTitle(layout: GoldenLayout): string | undefined {
  const [component] = layout.root.getItemsByType('component');
  return component?.config.title;
}

/**
 * Creates the popout layout in a loaded popout window and renders its panels
 * with the providers they need
 * @param props.manager The popout manager
 * @param props.state State of the popout window
 * @returns The popout's content, or null if its dashboard isn't registered
 */
function PopoutWindowContent({
  manager,
  state,
}: PopoutWindowProps): JSX.Element | null {
  const { id, dashboardId, initialConfig, window: popoutWindow } = state;
  const dashboard = manager.getDashboard(dashboardId);
  const [element, setElement] = useState<HTMLDivElement | null>(null);
  const [layoutChildren, setLayoutChildren] = useState<React.ReactNode>(null);

  useMirroredStyles(popoutWindow.document);

  useEffect(
    function createLayout() {
      if (element == null || dashboard == null) {
        return;
      }
      const { config } = dashboard.layout;
      const layout = new GoldenLayout(
        {
          settings: { ...config.settings, showPopoutIcon: false },
          dimensions: { ...config.dimensions },
          labels: { ...config.labels },
          content: [{ type: 'stack', content: [initialConfig] }],
        },
        element,
        {
          eventHub: dashboard.layout.eventHub,
          parentLayoutManager: dashboard.layout,
        }
      );

      /** Render the panels the layout added or removed */
      function handleReactChildrenChanged(): void {
        setLayoutChildren(layout.getReactChildren());
      }
      /** Update the window title and let the manager save or close it */
      function handleStateChanged(): void {
        popoutWindow.document.title = getPanelTitle(layout) ?? DEFAULT_TITLE;
        manager.handlePopoutLayoutChanged(id);
      }
      /** Fit the layout to the resized window */
      function handleResize(): void {
        layout.updateSize();
      }

      layout.on('reactChildrenChanged', handleReactChildrenChanged);
      layout.on('stateChanged', handleStateChanged);
      layout.on('componentCreated', LayoutUtils.addComponentCssClass);
      popoutWindow.addEventListener('resize', handleResize);

      layout.init();
      manager.setPopoutLayout(id, layout);
      handleReactChildrenChanged();
      handleStateChanged();

      return () => {
        popoutWindow.removeEventListener('resize', handleResize);
        manager.setPopoutLayout(id, null);
        layout.destroy();
      };
    },
    [dashboard, element, id, initialConfig, manager, popoutWindow]
  );

  if (dashboard == null) {
    return null;
  }

  return (
    <PortalProvider getContainer={() => popoutWindow.document.body}>
      <SpectrumThemeProvider isPortal>
        <LayoutManagerContext.Provider value={dashboard.layout}>
          <DashboardIdContext.Provider value={dashboardId}>
            <FiberProvider>
              <div className="popout-window-layout" ref={setElement} />
              {layoutChildren}
            </FiberProvider>
          </DashboardIdContext.Provider>
        </LayoutManagerContext.Provider>
        <ContextMenuRoot />
      </SpectrumThemeProvider>
    </PortalProvider>
  );
}

/**
 * Renders a popout window's panels into it, once its page has loaded
 * @param props.manager The popout manager
 * @param props.state State of the popout window
 * @returns A portal into the popout's root, or null until the page loads
 */
export function PopoutWindow({
  manager,
  state,
}: PopoutWindowProps): JSX.Element | null {
  const { id, window: popoutWindow } = state;
  const [root, setRoot] = useState<HTMLElement | null>(null);

  useEffect(
    function waitForLoad() {
      const interval = setInterval(() => {
        if (popoutWindow.closed) {
          clearInterval(interval);
          manager.handleClosedBeforeLoad(id);
          return;
        }
        const popoutRoot = getPopoutRoot(popoutWindow);
        if (popoutRoot != null) {
          clearInterval(interval);
          popoutRoot.replaceChildren();
          getPopoutWindowService().registerWindow(popoutWindow);
          setRoot(popoutRoot);
        }
      }, LOAD_POLL_MS);
      return () => clearInterval(interval);
    },
    [id, manager, popoutWindow]
  );

  if (root == null) {
    return null;
  }
  return createPortal(
    <PopoutWindowContent manager={manager} state={state} />,
    root
  );
}

export default PopoutWindow;
