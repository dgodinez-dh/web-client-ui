import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { DragDropContext } from './DragDropContext';
import { Draggable } from './Draggable';
import { Droppable } from './Droppable';

const IDS = ['a', 'b'];

function renderList({
  onDragStart = jest.fn(),
  onDragEnd = jest.fn(),
  disableInteractiveElementBlocking = false,
} = {}) {
  return render(
    <DragDropContext onDragStart={onDragStart} onDragEnd={onDragEnd}>
      <Droppable droppableId="list" draggableIds={IDS}>
        {provided => (
          <div ref={provided.innerRef}>
            {IDS.map((id, index) => (
              <Draggable
                key={id}
                draggableId={id}
                index={index}
                disableInteractiveElementBlocking={
                  disableInteractiveElementBlocking
                }
              >
                {(draggableProvided, snapshot) => (
                  <div
                    ref={draggableProvided.innerRef}
                    data-testid={`item-${id}`}
                    data-dragging={snapshot.isDragging}
                    // eslint-disable-next-line react/jsx-props-no-spreading
                    {...draggableProvided.draggableProps}
                    // eslint-disable-next-line react/jsx-props-no-spreading
                    {...draggableProvided.dragHandleProps}
                  >
                    <button type="button">Button {id}</button>
                  </div>
                )}
              </Draggable>
            ))}
          </div>
        )}
      </Droppable>
    </DragDropContext>
  );
}

// The keyboard sensor adds its key listeners after a timeout
async function flushSensor(): Promise<void> {
  await act(
    () =>
      new Promise(resolve => {
        setTimeout(resolve, 0);
      })
  );
}

beforeEach(() => {
  Element.prototype.scrollIntoView = jest.fn();
});

it('reports the drag start and a cancelled drop', async () => {
  const onDragStart = jest.fn();
  const onDragEnd = jest.fn();
  renderList({ onDragStart, onDragEnd });
  const item = screen.getByTestId('item-a');

  fireEvent.keyDown(item, { code: 'Space' });
  await flushSensor();
  expect(onDragStart).toHaveBeenCalledWith({
    draggableId: 'a',
    source: { droppableId: 'list', index: 0 },
  });
  expect(item).toHaveAttribute('data-dragging', 'true');

  fireEvent.keyDown(item, { code: 'Escape' });
  await flushSensor();
  expect(onDragEnd).toHaveBeenCalledWith({
    draggableId: 'a',
    source: { droppableId: 'list', index: 0 },
    destination: null,
  });
});

it('does not start a drag from a button inside the handle', async () => {
  const onDragStart = jest.fn();
  renderList({ onDragStart });

  fireEvent.keyDown(screen.getByText('Button a'), { code: 'Space' });
  await flushSensor();
  expect(onDragStart).not.toHaveBeenCalled();
});

it('starts a drag from a button when blocking is disabled', async () => {
  const onDragStart = jest.fn();
  renderList({ onDragStart, disableInteractiveElementBlocking: true });

  fireEvent.keyDown(screen.getByText('Button a'), { code: 'Space' });
  await flushSensor();
  expect(onDragStart).toHaveBeenCalled();
});

it('throws when a Draggable is outside a Droppable', () => {
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  expect(() =>
    render(
      <DragDropContext onDragEnd={jest.fn()}>
        <Draggable draggableId="a" index={0}>
          {() => null}
        </Draggable>
      </DragDropContext>
    )
  ).toThrow('Draggable must be used within a Droppable');
});
