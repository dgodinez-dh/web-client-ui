import React, { createContext, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  DragOverlay,
  type UniqueIdentifier,
  useDndContext,
  useDroppable,
} from '@dnd-kit/core';
import {
  SortableContext,
  horizontalListSortingStrategy,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { getOwnerDocument } from '@deephaven/utils';
import {
  type DragDirection,
  type DroppableData,
  isDraggableData,
} from './DndTypes';

export interface DroppableContextValue {
  droppableId: string;
  direction: DragDirection;
  isDropDisabled: boolean;
}

export const DroppableContext = createContext<DroppableContextValue | null>(
  null
);

export interface DroppableProvided {
  innerRef: (element: HTMLElement | null) => void;
}

export interface DroppableStateSnapshot {
  /** True while an item is dragged over this droppable */
  isDraggingOver: boolean;
  /** ID of the item being dragged from this droppable */
  draggingFromThisWith: string | null;
  /** ID of the item being dragged over this droppable */
  draggingOverWith: string | null;
}

export interface DroppableProps {
  droppableId: string;
  /** IDs of the `Draggable` items in this droppable, in order */
  draggableIds?: readonly string[];
  direction?: DragDirection;
  isDropDisabled?: boolean;
  /**
   * Render the dragged item in an overlay instead of moving the item itself.
   * Needed for virtualized lists, which unmount items that scroll out of view.
   */
  renderClone?: (draggableId: string, index: number) => React.ReactNode;
  children: (
    provided: DroppableProvided,
    snapshot: DroppableStateSnapshot
  ) => React.ReactNode;
}

const EMPTY_IDS: readonly string[] = [];

/**
 * A list that `Draggable` items can be reordered in and dropped into.
 * Must be used within a `DragDropContext`.
 */
export function Droppable({
  droppableId,
  draggableIds = EMPTY_IDS,
  direction = 'vertical',
  isDropDisabled = false,
  renderClone,
  children,
}: DroppableProps): JSX.Element {
  const data: DroppableData = useMemo(
    () => ({ droppableId, itemCount: draggableIds.length }),
    [droppableId, draggableIds.length]
  );
  const { node, setNodeRef } = useDroppable({
    // Prefixed so it can't clash with a draggable ID
    id: `droppable:${droppableId}`,
    data,
    disabled: isDropDisabled,
  });
  const { active, over } = useDndContext();

  const activeData = active?.data.current;
  const draggingFromThisWith =
    active != null &&
    isDraggableData(activeData) &&
    activeData.droppableId === droppableId
      ? `${active.id}`
      : null;
  const overData = over?.data.current as { droppableId?: string } | undefined;
  const draggingOverWith =
    active != null && overData?.droppableId === droppableId
      ? `${active.id}`
      : null;

  const contextValue = useMemo(
    () => ({ droppableId, direction, isDropDisabled }),
    [droppableId, direction, isDropDisabled]
  );

  return (
    <DroppableContext.Provider value={contextValue}>
      <SortableContext
        id={droppableId}
        items={draggableIds as UniqueIdentifier[]}
        strategy={
          direction === 'horizontal'
            ? horizontalListSortingStrategy
            : verticalListSortingStrategy
        }
      >
        {children(
          { innerRef: setNodeRef },
          {
            isDraggingOver: draggingOverWith != null,
            draggingFromThisWith,
            draggingOverWith,
          }
        )}
      </SortableContext>
      {renderClone != null &&
        draggingFromThisWith != null &&
        isDraggableData(activeData) &&
        node.current != null &&
        // Portal to the body so the overlay isn't clipped or offset by the list
        createPortal(
          <DragOverlay dropAnimation={null}>
            {renderClone(draggingFromThisWith, activeData.index)}
          </DragOverlay>,
          getOwnerDocument(node.current).body
        )}
    </DroppableContext.Provider>
  );
}

export default Droppable;
