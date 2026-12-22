import React from 'react';
import { fireEvent, render } from '@testing-library/react';
import {
  createTestPopoutWindow,
  removeTestPopoutWindow,
} from '@deephaven/test-utils';
import ColumnHeaderGroup from './ColumnHeaderGroup';
import VisibilityOrderingGroup from './sidebar/visibility-ordering-builder/VisibilityOrderingGroup';

/**
 * iris-grid UI rendered into a popout window must use that window's document
 * and window, not the main window's.
 */
let popout: Window;
let container: HTMLElement;

beforeEach(() => {
  popout = createTestPopoutWindow();
  container = popout.document.createElement('div');
  popout.document.body.appendChild(container);
});

afterEach(() => {
  jest.restoreAllMocks();
  removeTestPopoutWindow(popout);
});

describe('VisibilityOrderingGroup', () => {
  it('closes the color input on clicks in the popout window', () => {
    const addListener = jest.spyOn(popout, 'addEventListener');
    const removeListener = jest.spyOn(popout, 'removeEventListener');
    const group = new ColumnHeaderGroup({
      name: 'Group',
      children: ['A'],
      depth: 1,
      childIndexes: [0],
    });

    const { unmount } = render(
      <VisibilityOrderingGroup
        group={group}
        onDelete={jest.fn()}
        onColorChange={jest.fn()}
        onNameChange={jest.fn()}
        validateName={() => ''}
      />,
      { container }
    );
    const setColorButton = container.querySelector(
      'button[aria-label="Set color"]'
    );
    if (setColorButton == null) throw new Error('Set color button not found');
    fireEvent.click(setColorButton);

    expect(addListener).toHaveBeenCalledWith(
      'click',
      expect.any(Function),
      true
    );

    unmount();
    expect(removeListener).toHaveBeenCalledWith(
      'click',
      expect.any(Function),
      true
    );
  });
});
