/** Axis that items in a droppable list are laid out along */
export type DragDirection = 'vertical' | 'horizontal';

/** Position of an item in a droppable list */
export interface DraggableLocation {
  /** ID of the droppable list */
  droppableId: string;
  /** Index of the item in the list */
  index: number;
}

/** Passed to `onDragStart` when a drag begins */
export interface DragStart {
  /** ID of the item being dragged */
  draggableId: string;
  /** Where the item was dragged from */
  source: DraggableLocation;
}

/** Passed to `onDragEnd` when a drag is dropped or cancelled */
export interface DropResult extends DragStart {
  /** Where the item was dropped, or null if the drag was cancelled or dropped outside a droppable */
  destination: DraggableLocation | null;
}

/** Data registered with dnd-kit for each draggable */
export interface DraggableData {
  /** ID of the droppable list the item is in */
  droppableId: string;
  /** Index of the item in its list */
  index: number;
  /** Axis of the item's list, used to decide whether a drop goes before or after it */
  direction: DragDirection;
}

/** Data registered with dnd-kit for each droppable list */
export interface DroppableData {
  /** ID of the droppable list */
  droppableId: string;
  /** Number of items in the list, used as the index when dropping on the list itself */
  itemCount: number;
}

/**
 * Check if dnd-kit data belongs to a draggable item.
 * @param data Data from a dnd-kit draggable or droppable
 * @returns True if the data is from a `Draggable`
 */
export function isDraggableData(data: unknown): data is DraggableData {
  return (
    data != null &&
    typeof data === 'object' &&
    typeof (data as DraggableData).index === 'number'
  );
}

/**
 * Check if dnd-kit data belongs to a droppable list.
 * @param data Data from a dnd-kit draggable or droppable
 * @returns True if the data is from a `Droppable`
 */
export function isDroppableData(data: unknown): data is DroppableData {
  return (
    data != null &&
    typeof data === 'object' &&
    typeof (data as DroppableData).itemCount === 'number'
  );
}
