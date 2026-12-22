import type { Container } from '@deephaven/golden-layout';

// Panels unmount when they move between layouts, but a move isn't a close
const movingContainers = new WeakSet<Container>();

/**
 * Mark a panel as moving to another layout, so its unmount isn't treated as
 * the user closing it.
 * @param container Container of the panel being moved
 */
export function markPanelMoving(container: Container): void {
  movingContainers.add(container);
}

/**
 * Check whether a panel is unmounting because it moved, and clear the mark.
 * @param container Container of the unmounting panel
 * @returns True if the panel moved to another layout
 */
export function consumePanelMoving(container: Container): boolean {
  return movingContainers.delete(container);
}
