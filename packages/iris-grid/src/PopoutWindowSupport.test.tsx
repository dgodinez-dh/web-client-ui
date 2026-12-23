import React from 'react';
import { fireEvent, render } from '@testing-library/react';
import type * as monaco from 'monaco-editor';
import {
  createTestPopoutWindow,
  removeTestPopoutWindow,
  TestUtils,
} from '@deephaven/test-utils';
import ColumnHeaderGroup from './ColumnHeaderGroup';
import VisibilityOrderingGroup from './sidebar/visibility-ordering-builder/VisibilityOrderingGroup';
import InputEditor from './sidebar/InputEditor';

const mockEditor =
  TestUtils.createMockProxy<monaco.editor.IStandaloneCodeEditor>({
    focus: jest.fn(),
    setPosition: jest.fn(),
    getModel: jest.fn(() =>
      TestUtils.createMockProxy<monaco.editor.ITextModel>({
        getValue: () => '',
        getFullModelRange: () =>
          ({
            getEndPosition: () => ({ lineNumber: 1, column: 1 }),
          }) as monaco.Range,
      })
    ),
  });

jest.mock('@deephaven/console', () => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires, global-require
  const { useEffect, useRef } = require('react');
  return {
    Editor: ({
      onEditorInitialized,
    }: {
      onEditorInitialized: (editor: unknown) => void;
    }) => {
      const ref = useRef(null);
      useEffect(() => {
        jest.mocked(mockEditor.getDomNode).mockReturnValue(ref.current);
        onEditorInitialized(mockEditor);
      }, [onEditorInitialized]);
      return (
        <div ref={ref}>
          <textarea />
        </div>
      );
    },
  };
});

/**
 * iris-grid UI rendered into a popout window must use that window's document
 * and window, not the main window's.
 */
let popout: Window;
let container: HTMLElement;

beforeEach(() => {
  jest.clearAllMocks();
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

describe('InputEditor', () => {
  it('focuses its text area directly when clicked in a popout window', () => {
    render(<InputEditor />, { container });
    const wrapper = container.querySelector('.input-editor-wrapper');
    const textArea = container.querySelector('textarea');
    if (wrapper == null || textArea == null) {
      throw new Error('Editor not found');
    }

    fireEvent.pointerDown(wrapper);

    expect(popout.document.activeElement).toBe(textArea);
    expect(mockEditor.setPosition).toHaveBeenCalledWith({
      lineNumber: 1,
      column: 1,
    });
    expect(mockEditor.focus).not.toHaveBeenCalled();
  });

  it('lets Monaco handle clicks in the main window', () => {
    const mainContainer = document.createElement('div');
    document.body.appendChild(mainContainer);
    render(<InputEditor />, { container: mainContainer });
    const wrapper = mainContainer.querySelector('.input-editor-wrapper');
    if (wrapper == null) throw new Error('Editor not found');

    fireEvent.pointerDown(wrapper);

    expect(mockEditor.setPosition).not.toHaveBeenCalled();
    mainContainer.remove();
  });
});
