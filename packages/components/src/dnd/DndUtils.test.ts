import { type Active, type ClientRect, type Over } from '@dnd-kit/core';
import { type DraggableData, type DroppableData } from './DndTypes';
import { getDestination, getSource } from './DndUtils';

function makeRect(top: number, height = 10): ClientRect {
  return { top, left: 0, width: 100, height, bottom: top + height, right: 100 };
}

function makeActive(data: DraggableData, translatedTop: number): Active {
  return {
    id: 'active',
    data: { current: data },
    rect: {
      current: { initial: makeRect(0), translated: makeRect(translatedTop) },
    },
  } as Active;
}

function makeOver(data: DraggableData | DroppableData, top = 0): Over {
  return {
    id: 'over',
    data: { current: data },
    rect: makeRect(top),
    disabled: false,
  };
}

const SOURCE: DraggableData = {
  droppableId: 'a',
  index: 1,
  direction: 'vertical',
};

describe('getSource', () => {
  it('returns the droppable and index of the dragged item', () => {
    expect(getSource(makeActive(SOURCE, 0))).toEqual({
      droppableId: 'a',
      index: 1,
    });
  });

  it('throws for a draggable outside a droppable', () => {
    expect(() => getSource({ ...makeActive(SOURCE, 0), data: {} })).toThrow();
  });
});

describe('getDestination', () => {
  it('returns null when not over anything', () => {
    expect(getDestination(makeActive(SOURCE, 0), null)).toBeNull();
  });

  it('returns the hovered index within the same list', () => {
    const over = makeOver({ ...SOURCE, index: 4 });
    expect(getDestination(makeActive(SOURCE, 100), over)).toEqual({
      droppableId: 'a',
      index: 4,
    });
  });

  it.each([
    ['above the middle of', 7, 4],
    ['below the middle of', 13, 5],
  ])(
    'inserts in another list when %s the hovered item',
    (_, activeTop, expected) => {
      const over = makeOver({ ...SOURCE, droppableId: 'b', index: 4 }, 10);
      expect(getDestination(makeActive(SOURCE, activeTop), over)).toEqual({
        droppableId: 'b',
        index: expected,
      });
    }
  );

  it('compares horizontal positions in horizontal lists', () => {
    const over = makeOver(
      { droppableId: 'b', index: 2, direction: 'horizontal' },
      // Below the active item, which would mean before in a vertical list
      100
    );
    expect(getDestination(makeActive(SOURCE, 0), over)).toEqual({
      droppableId: 'b',
      index: 2,
    });
  });

  it('appends to another list when over its empty space', () => {
    const over = makeOver({ droppableId: 'b', itemCount: 3 });
    expect(getDestination(makeActive(SOURCE, 0), over)).toEqual({
      droppableId: 'b',
      index: 3,
    });
  });

  it('moves to the end when over the empty space of the same list', () => {
    const over = makeOver({ droppableId: 'a', itemCount: 3 });
    expect(getDestination(makeActive(SOURCE, 0), over)).toEqual({
      droppableId: 'a',
      index: 2,
    });
  });
});
