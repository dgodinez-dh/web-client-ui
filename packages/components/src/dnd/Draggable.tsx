import React, { useContext, useMemo } from 'react';
import { type DraggableSyntheticListeners } from '@dnd-kit/core';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { isElement } from '@deephaven/utils';
import { type DraggableData } from './DndTypes';
import { DroppableContext } from './Droppable';

const INTERACTIVE_SELECTOR =
  'button, input, textarea, select, option, [contenteditable="true"]';

export type DragHandleProps = Omit<
  React.HTMLAttributes<HTMLElement>,
  'children' | 'dangerouslySetInnerHTML'
>;

export interface DraggableProvided {
  innerRef: (element: HTMLElement | null) => void;
  /** Props for the element that moves */
  draggableProps: { style: React.CSSProperties };
  /** Props for the element the user drags by */
  dragHandleProps: DragHandleProps;
}

export interface DraggableStateSnapshot {
  isDragging: boolean;
}

export interface DraggableProps {
  /** Unique ID within the `DragDropContext` */
  draggableId: string;
  /** Index of the item in its `Droppable` */
  index: number;
  isDragDisabled?: boolean;
  /** Allow drags to start from buttons and inputs inside the drag handle */
  disableInteractiveElementBlocking?: boolean;
  children: (
    provided: DraggableProvided,
    snapshot: DraggableStateSnapshot
  ) => React.ReactNode;
}

function isInteractiveTarget(event: React.SyntheticEvent): boolean {
  const { target, currentTarget } = event;
  if (!isElement(target)) {
    return false;
  }
  const interactive = target.closest(INTERACTIVE_SELECTOR);
  return (
    interactive != null &&
    interactive !== currentTarget &&
    currentTarget.contains(interactive)
  );
}

/**
 * An item that can be dragged. Must be used within a `Droppable`.
 */
export function Draggable({
  draggableId,
  index,
  isDragDisabled = false,
  disableInteractiveElementBlocking = false,
  children,
}: DraggableProps): JSX.Element {
  const droppable = useContext(DroppableContext);
  if (droppable == null) {
    throw new Error('Draggable must be used within a Droppable');
  }
  const { droppableId, direction, isDropDisabled } = droppable;

  const data: DraggableData = useMemo(
    () => ({ droppableId, index, direction }),
    [droppableId, index, direction]
  );
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: draggableId,
    data,
    disabled: { draggable: isDragDisabled, droppable: isDropDisabled },
  });

  const dragHandleProps: DragHandleProps = useMemo(() => {
    if (listeners == null || disableInteractiveElementBlocking) {
      return { ...attributes, ...listeners };
    }
    const blockingListeners: NonNullable<DraggableSyntheticListeners> = {};
    Object.entries(listeners).forEach(([name, listener]) => {
      blockingListeners[name] = (event: React.SyntheticEvent) => {
        if (!isInteractiveTarget(event)) {
          listener(event);
        }
      };
    });
    return { ...attributes, ...blockingListeners };
  }, [attributes, listeners, disableInteractiveElementBlocking]);

  const style = useMemo(
    () => ({
      // Keep items in line with the list they are in
      transform: CSS.Translate.toString(
        transform == null
          ? null
          : {
              ...transform,
              x: direction === 'horizontal' ? transform.x : 0,
              y: direction === 'vertical' ? transform.y : 0,
            }
      ),
      transition,
    }),
    [direction, transform, transition]
  );

  return (
    <>
      {children(
        { innerRef: setNodeRef, draggableProps: { style }, dragHandleProps },
        { isDragging }
      )}
    </>
  );
}

export default Draggable;
