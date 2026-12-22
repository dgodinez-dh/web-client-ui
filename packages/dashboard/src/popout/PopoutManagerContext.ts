import { createContext, useContext } from 'react';
import type PopoutManager from './PopoutManager';

/** The app's popout manager. Null when the app doesn't support popouts. */
export const PopoutManagerContext = createContext<PopoutManager | null>(null);

/**
 * Gets the app's popout manager
 * @returns The popout manager, or null when the app doesn't support popouts
 */
export function usePopoutManager(): PopoutManager | null {
  return useContext(PopoutManagerContext);
}

export default PopoutManagerContext;
