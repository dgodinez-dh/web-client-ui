import React, { useCallback } from 'react';
import {
  DndContext,
  type DragCancelEvent,
  type DragEndEvent,
  type DragStartEvent,
  KeyboardSensor,
  MeasuringStrategy,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { type DragStart, type DropResult } from './DndTypes';
import { collisionDetection, getDestination, getSource } from './DndUtils';

// Enter is left out of start so it can still select items in lists
const KEYBOARD_CODES = {
  start: ['Space'],
  cancel: ['Escape'],
  end: ['Space', 'Enter'],
};

const POINTER_ACTIVATION_CONSTRAINT = { distance: 5 };

// Virtualized lists mount items while dragging, so keep measuring them
const MEASURING = {
  droppable: { strategy: MeasuringStrategy.Always },
};

export interface DragDropContextProps {
  onDragStart?: (start: DragStart) => void;
  /** Called when a drag is dropped or cancelled */
  onDragEnd: (result: DropResult) => void;
  children?: React.ReactNode;
}

/**
 * Context for dragging `Draggable` items between `Droppable` lists.
 * Works in popout windows, unlike libraries that listen on the global window.
 */
export function DragDropContext({
  onDragStart,
  onDragEnd,
  children,
}: DragDropContextProps): JSX.Element {
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: POINTER_ACTIVATION_CONSTRAINT,
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      keyboardCodes: KEYBOARD_CODES,
    })
  );

  const handleDragStart = useCallback(
    ({ active }: DragStartEvent) => {
      onDragStart?.({
        draggableId: `${active.id}`,
        source: getSource(active),
      });
    },
    [onDragStart]
  );

  const handleDragEnd = useCallback(
    ({ active, over }: DragEndEvent) => {
      onDragEnd({
        draggableId: `${active.id}`,
        source: getSource(active),
        destination: getDestination(active, over),
      });
    },
    [onDragEnd]
  );

  const handleDragCancel = useCallback(
    ({ active }: DragCancelEvent) => {
      onDragEnd({
        draggableId: `${active.id}`,
        source: getSource(active),
        destination: null,
      });
    },
    [onDragEnd]
  );

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collisionDetection}
      measuring={MEASURING}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={handleDragCancel}
    >
      {children}
    </DndContext>
  );
}

export default DragDropContext;
