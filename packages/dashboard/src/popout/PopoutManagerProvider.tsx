import React, { useEffect, useMemo, useState } from 'react';
import { getPopoutWindowService } from '@deephaven/utils';
import PopoutManager from './PopoutManager';
import { PopoutManagerContext } from './PopoutManagerContext';
import PopoutWindow from './PopoutWindow';

export type PopoutManagerProviderProps = {
  /** URL of the page popout windows open */
  popoutUrl: string;
  children?: React.ReactNode;
};

/**
 * Lets panels in the dashboards below pop out into separate browser windows,
 * and renders those windows.
 */
export function PopoutManagerProvider({
  popoutUrl,
  children,
}: PopoutManagerProviderProps): JSX.Element {
  const manager = useMemo(() => new PopoutManager(popoutUrl), [popoutUrl]);
  const [windowStates, setWindowStates] = useState(manager.getWindowStates());

  useEffect(
    function startManager() {
      setWindowStates(manager.getWindowStates());
      const unsubscribe = manager.subscribe(setWindowStates);
      manager.start();
      // Popouts can't outlive the main window, which runs their panels
      const { mainWindow } = getPopoutWindowService();
      const handlePageHide = (): void => manager.stop();
      mainWindow.addEventListener('pagehide', handlePageHide);
      return () => {
        mainWindow.removeEventListener('pagehide', handlePageHide);
        unsubscribe();
        manager.stop();
      };
    },
    [manager]
  );

  return (
    <PopoutManagerContext.Provider value={manager}>
      {children}
      {windowStates.map(state => (
        <PopoutWindow key={state.id} manager={manager} state={state} />
      ))}
    </PopoutManagerContext.Provider>
  );
}

export default PopoutManagerProvider;
