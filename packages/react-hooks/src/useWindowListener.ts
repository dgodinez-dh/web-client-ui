import { useMemo, useEffect } from 'react';
import { getOwnerWindow } from '@deephaven/utils';

/**
 * Hook to add event listeners to a window.
 * Automatically cleans up on unmount or when dependencies change.
 *
 * @param events Event or array of events to listen for
 * @param callback Event handler function
 * @param options Options to pass to addEventListener
 * @param targetWindow Window to listen on, such as the popout window a
 * component renders in. Defaults to the main window.
 */
export default function useWindowListener(
  events: string | readonly string[],
  callback: (e: Event) => void,
  options?: boolean | AddEventListenerOptions,
  targetWindow: Window = getOwnerWindow()
): void {
  const eventsArray = useMemo(
    () => (typeof events === 'string' ? [events] : events),
    [events]
  );

  useEffect(() => {
    eventsArray.forEach(e =>
      targetWindow.addEventListener(e, callback, options)
    );
    return () =>
      eventsArray.forEach(e =>
        targetWindow.removeEventListener(e, callback, options)
      );
  }, [eventsArray, callback, options, targetWindow]);
}
