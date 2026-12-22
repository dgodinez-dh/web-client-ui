import {
  type Active,
  type Collision,
  type CollisionDetection,
  type Over,
  closestCenter,
  pointerWithin,
} from '@dnd-kit/core';
import {
  type DraggableLocation,
  isDraggableData,
  isDroppableData,
} from './DndTypes';

/**
 * Check if a collision is with a draggable item rather than a droppable list.
 * @param collision Collision from dnd-kit collision detection
 * @returns True if the collision is with a `Draggable`
 */
function isItemCollision(collision: Collision): boolean {
  return isDraggableData(collision.data?.droppableContainer?.data.current);
}

/**
 * Prefers the item under the pointer, then the list under the pointer.
 * Keyboard drags have no pointer, so they use the closest item.
 */
export const collisionDetection: CollisionDetection = args => {
  if (args.pointerCoordinates == null) {
    const items = args.droppableContainers.filter(container =>
      isDraggableData(container.data.current)
    );
    return closestCenter({
      ...args,
      droppableContainers: items.length > 0 ? items : args.droppableContainers,
    });
  }
  const collisions = pointerWithin(args);
  const itemCollision = collisions.find(isItemCollision);
  return itemCollision != null ? [itemCollision] : collisions;
};

/**
 * Get where a drag started.
 * @param active The item being dragged
 * @returns The item's droppable and index
 */
export function getSource(active: Active): DraggableLocation {
  const data = active.data.current;
  if (!isDraggableData(data)) {
    throw new Error(`Draggable ${active.id} is not in a Droppable`);
  }
  return { droppableId: data.droppableId, index: data.index };
}

/**
 * Get where a drag ends. Within the same list, the index is where the item
 * ends up after it is removed from its old position. In another list, it is
 * the index the item is inserted at.
 * @param active The item being dragged
 * @param over What the item is over
 * @returns The drop location, or null if not over a droppable
 */
export function getDestination(
  active: Active,
  over: Over | null
): DraggableLocation | null {
  if (over == null) {
    return null;
  }
  const source = getSource(active);
  const overData = over.data.current;
  if (isDraggableData(overData)) {
    const { droppableId, index, direction } = overData;
    if (droppableId === source.droppableId) {
      return { droppableId, index };
    }
    const activeRect = active.rect.current.translated;
    if (activeRect == null) {
      return { droppableId, index };
    }
    const isAfter =
      direction === 'horizontal'
        ? activeRect.left + activeRect.width / 2 >
          over.rect.left + over.rect.width / 2
        : activeRect.top + activeRect.height / 2 >
          over.rect.top + over.rect.height / 2;
    return { droppableId, index: isAfter ? index + 1 : index };
  }
  if (isDroppableData(overData)) {
    const { droppableId, itemCount } = overData;
    return {
      droppableId,
      index:
        droppableId === source.droppableId
          ? Math.max(itemCount - 1, 0)
          : itemCount,
    };
  }
  return null;
}
