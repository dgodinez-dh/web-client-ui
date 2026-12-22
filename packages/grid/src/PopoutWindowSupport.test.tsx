import React, { createRef } from 'react';
import { fireEvent, render } from '@testing-library/react';
import {
  createTestPopoutWindow,
  removeTestPopoutWindow,
} from '@deephaven/test-utils';
import Grid from './Grid';
import GridTheme, { type GridTheme as GridThemeType } from './GridTheme';
import MockGridModel from './MockGridModel';

/**
 * A grid rendered into a popout window must draw, observe its size, capture
 * the mouse, and set cursors in that window, or it freezes or misbehaves
 * while the main window is hidden.
 */
const theme = { ...GridTheme, autoSizeColumns: false } as GridThemeType;

let popout: Window & typeof globalThis;
let container: HTMLElement;

beforeEach(() => {
  popout = createTestPopoutWindow() as Window & typeof globalThis;
  container = popout.document.createElement('div');
  popout.document.body.appendChild(container);
});

afterEach(() => {
  jest.restoreAllMocks();
  removeTestPopoutWindow(popout);
});

function renderGridInPopout(): {
  grid: Grid;
  canvas: HTMLCanvasElement;
  unmount: () => void;
} {
  const ref = createRef<Grid>();
  const { unmount } = render(
    <Grid model={new MockGridModel()} theme={theme} ref={ref} />,
    { container }
  );
  const grid = ref.current;
  const canvas = container.querySelector('canvas');
  if (grid == null || canvas == null) {
    throw new Error('Grid did not render');
  }
  return { grid, canvas, unmount };
}

it('observes its size with the popout window', () => {
  const PopoutResizeObserver = jest.spyOn(popout, 'ResizeObserver');

  renderGridInPopout();

  expect(PopoutResizeObserver).toHaveBeenCalled();
});

it('requests frames from the popout window', () => {
  const requestFrame = jest
    .spyOn(popout, 'requestAnimationFrame')
    .mockReturnValue(1);
  const cancelFrame = jest
    .spyOn(popout, 'cancelAnimationFrame')
    .mockImplementation(() => undefined);
  const mainRequestFrame = jest.spyOn(window, 'requestAnimationFrame');

  const { grid, unmount } = renderGridInPopout();
  grid.requestUpdateCanvas();
  expect(requestFrame).toHaveBeenCalled();
  expect(mainRequestFrame).not.toHaveBeenCalled();

  unmount();
  expect(cancelFrame).toHaveBeenCalledWith(1);
});

it('captures mouse drags on the popout window', () => {
  const addListener = jest.spyOn(popout, 'addEventListener');
  const removeListener = jest.spyOn(popout, 'removeEventListener');

  const { canvas } = renderGridInPopout();
  fireEvent.mouseDown(canvas, { clientX: 100, clientY: 50 });
  expect(addListener).toHaveBeenCalledWith(
    'mousemove',
    expect.any(Function),
    true
  );

  fireEvent.mouseUp(canvas, { clientX: 100, clientY: 50 });
  expect(removeListener).toHaveBeenCalledWith(
    'mousemove',
    expect.any(Function),
    true
  );
});

it('sets the drag cursor on the popout document', () => {
  const { grid } = renderGridInPopout();

  grid.addDocumentCursor('move');
  expect(popout.document.documentElement).toHaveClass('grid-block-events');
  expect(document.documentElement).not.toHaveClass('grid-block-events');

  grid.removeDocumentCursor();
  expect(popout.document.documentElement).not.toHaveClass('grid-block-events');
});

it('checks focus in the popout document', () => {
  const { grid, canvas } = renderGridInPopout();

  canvas.focus();

  expect(grid.isFocused()).toBe(true);
});

it('scales the canvas for the popout window pixel ratio', () => {
  Object.defineProperty(popout, 'devicePixelRatio', { value: 3 });
  const canvas = popout.document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (context == null) throw new Error('No canvas context');

  expect(Grid.getScale(context)).toBe(3);
});
