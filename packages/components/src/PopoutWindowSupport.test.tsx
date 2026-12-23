import React from 'react';
import { act, fireEvent, render } from '@testing-library/react';
import { UNSAFE_PortalProvider } from 'react-aria';
import {
  createTestPopoutWindow,
  removeTestPopoutWindow,
} from '@deephaven/test-utils';
import { getPopoutWindowService } from '@deephaven/utils';
import CardFlip from './CardFlip';
import { ContextActions, ContextMenuRoot } from './context-actions';
import ContextMenu from './context-actions/ContextMenu';
import { DragDropContext } from './dnd';
import DraggableItemList from './DraggableItemList';
import DragUtils from './DragUtils';
import ItemList from './ItemList';
import LoadingSpinner from './LoadingSpinner';
import { Modal } from './modal';
import OwnerDocumentPortalProvider from './OwnerDocumentPortalProvider';
import { Popper, Tooltip } from './popper';
import TimeSlider from './TimeSlider';

/**
 * Components rendered into a popout window must use that window's document and
 * window, not the main window's. Add a case here when a component listens on,
 * appends to, measures, or focuses through its window or document.
 */
let popout: Window;
let container: HTMLElement;

beforeEach(() => {
  jest.useFakeTimers();
  popout = createTestPopoutWindow();
  container = popout.document.createElement('div');
  popout.document.body.appendChild(container);
});

afterEach(() => {
  jest.runOnlyPendingTimers();
  jest.useRealTimers();
  jest.restoreAllMocks();
  removeTestPopoutWindow(popout);
});

function renderInPopout(ui: React.ReactElement): ReturnType<typeof render> {
  return render(ui, { container });
}

describe('CardFlip', () => {
  it('marks the popout body while flipping', () => {
    renderInPopout(
      <CardFlip isFlipped={false}>
        <div>front</div>
        <div>back</div>
      </CardFlip>
    );
    const front = container.querySelector('.card-flip--front');
    if (front == null) throw new Error('front not found');

    front.dispatchEvent(new Event('transitionstart'));
    expect(popout.document.body).toHaveClass('card-flip--is-flipping');
    expect(document.body).not.toHaveClass('card-flip--is-flipping');

    fireEvent.transitionEnd(front);
    expect(popout.document.body).not.toHaveClass('card-flip--is-flipping');
  });
});

describe('ContextActions', () => {
  it('listens for global actions on the popout body', () => {
    const addListener = jest.spyOn(popout.document.body, 'addEventListener');
    const globalAction = { title: 'Global', action: jest.fn(), isGlobal: true };

    renderInPopout(
      <div>
        <ContextActions actions={[globalAction]} />
      </div>
    );

    expect(addListener).toHaveBeenCalledWith(
      'contextmenu',
      expect.any(Function)
    );
  });
});

describe('ContextMenu', () => {
  function renderMenu(
    props: Partial<React.ComponentProps<typeof ContextMenu>>
  ): ReturnType<typeof render> {
    return renderInPopout(
      <ContextMenu
        top={50}
        left={10}
        updatePosition={jest.fn()}
        actions={[{ title: 'Action', action: jest.fn() }]}
        // eslint-disable-next-line react/jsx-props-no-spreading
        {...props}
      />
    );
  }

  it('listens for resize on the popout window', () => {
    const addListener = jest.spyOn(popout, 'addEventListener');
    const removeListener = jest.spyOn(popout, 'removeEventListener');

    const { unmount } = renderMenu({});
    expect(addListener).toHaveBeenCalledWith('resize', expect.any(Function));

    unmount();
    expect(removeListener).toHaveBeenCalledWith('resize', expect.any(Function));
  });

  it('fits the menu in the popout window', () => {
    Object.defineProperty(popout, 'innerHeight', { value: 100 });
    jest
      .spyOn(
        (popout as Window & typeof globalThis).HTMLElement.prototype,
        'getBoundingClientRect'
      )
      .mockReturnValue({ width: 100, height: 200 } as DOMRect);
    const updatePosition = jest.fn();

    renderMenu({ updatePosition });

    // Doesn't fit below or flipped above, so it is pinned to the bottom edge
    expect(updatePosition).toHaveBeenCalledWith(-100, 10);
  });

  it('returns focus to the popout element focused before it opened', () => {
    const service = getPopoutWindowService();
    service.registerWindow(popout);
    jest.spyOn(document, 'hasFocus').mockReturnValue(false);
    jest.spyOn(popout.document, 'hasFocus').mockReturnValue(true);
    const button = popout.document.createElement('button');
    popout.document.body.appendChild(button);
    button.focus();

    renderMenu({});
    const menu = container.querySelector<HTMLElement>(
      '.context-menu-container'
    );
    if (menu == null) throw new Error('menu not found');
    menu.focus();
    fireEvent.keyDown(menu, { key: 'Escape' });

    expect(popout.document.activeElement).toBe(button);
    service.unregisterWindow(popout);
  });
});

describe('ContextMenuRoot', () => {
  it('re-dispatches a right-click on the blocking layer in the popout', () => {
    const target = popout.document.createElement('div');
    const elementFromPoint = jest.fn(() => target);
    Object.defineProperty(popout.document, 'elementFromPoint', {
      value: elementFromPoint,
    });

    renderInPopout(
      <div>
        <ContextMenuRoot />
        <div data-testid="target">
          <ContextActions actions={[{ title: 'Action', action: jest.fn() }]} />
        </div>
      </div>
    );
    const targetElement = container.querySelector('[data-testid="target"]');
    const root = container.querySelector('.context-menu-root');
    if (targetElement == null || root == null) {
      throw new Error('elements not found');
    }

    fireEvent.contextMenu(targetElement);
    fireEvent.contextMenu(root);

    expect(elementFromPoint).toHaveBeenCalled();
  });
});

describe('DragUtils', () => {
  it('blocks pointer events in the popout document while dragging', () => {
    DragUtils.startDragging(container);
    expect(popout.document.documentElement).toHaveClass(
      'drag-pointer-events-none'
    );
    expect(document.documentElement).not.toHaveClass(
      'drag-pointer-events-none'
    );

    DragUtils.stopDragging(container);
    expect(popout.document.documentElement).not.toHaveClass(
      'drag-pointer-events-none'
    );
  });

  it('defaults to the focused popout document without a node', () => {
    getPopoutWindowService().registerWindow(popout);
    jest.spyOn(document, 'hasFocus').mockReturnValue(false);
    jest.spyOn(popout.document, 'hasFocus').mockReturnValue(true);

    DragUtils.startDragging();
    expect(popout.document.documentElement).toHaveClass(
      'drag-pointer-events-none'
    );
    expect(document.documentElement).not.toHaveClass(
      'drag-pointer-events-none'
    );

    DragUtils.stopDragging();
    expect(popout.document.documentElement).not.toHaveClass(
      'drag-pointer-events-none'
    );
  });
});

describe('DraggableItemList', () => {
  it('drags in the popout and renders the dragged item there', () => {
    const items = ['A', 'B', 'C'];
    const onDragEnd = jest.fn();
    // jsdom doesn't implement scrollIntoView, which dnd-kit calls on drag start
    (popout as Window & typeof globalThis).Element.prototype.scrollIntoView =
      jest.fn();

    renderInPopout(
      <DragDropContext onDragEnd={onDragEnd}>
        <DraggableItemList itemCount={items.length} items={items} />
      </DragDropContext>
    );
    const item = container.querySelector('.draggable-item-list-item');
    if (item == null) throw new Error('item not found');

    fireEvent.keyDown(item, { code: 'Space' });
    act(() => {
      jest.runOnlyPendingTimers();
    });
    expect(
      popout.document.body.querySelector('.draggable-item-list-dragging-item')
    ).not.toBeNull();
    expect(
      document.querySelector('.draggable-item-list-dragging-item')
    ).toBeNull();

    // The keyboard sensor listens on the popout window
    fireEvent.keyDown(item, { code: 'Escape' });
    expect(onDragEnd).toHaveBeenCalledWith(
      expect.objectContaining({ destination: null })
    );
  });
});

describe('ItemList', () => {
  it('listens for the end of a mouse drag on the popout window', () => {
    const addListener = jest.spyOn(popout, 'addEventListener');
    const removeListener = jest.spyOn(popout, 'removeEventListener');
    const items = Array.from({ length: 5 }, (_, i) => ({
      value: i,
      displayValue: `${i}`,
    }));

    const { unmount } = renderInPopout(
      <ItemList itemCount={items.length} items={items} rowHeight={20} />
    );
    const item = container.querySelector('.item-list-item');
    if (item == null) throw new Error('item not found');
    fireEvent.mouseDown(item, { button: 0 });
    expect(addListener).toHaveBeenCalledWith('mouseup', expect.any(Function));

    unmount();
    expect(removeListener).toHaveBeenCalledWith(
      'mouseup',
      expect.any(Function)
    );
  });
});

describe('LoadingSpinner', () => {
  it('syncs animations in the popout document', () => {
    const getAnimations = jest.spyOn(popout.document, 'getAnimations');

    renderInPopout(<LoadingSpinner />);

    expect(getAnimations).toHaveBeenCalled();
  });
});

describe('Modal', () => {
  it('opens in the document of the portal container', () => {
    const toggle = jest.fn();
    render(
      // eslint-disable-next-line react/jsx-pascal-case
      <UNSAFE_PortalProvider getContainer={() => popout.document.body}>
        <Modal isOpen toggle={toggle}>
          <div data-testid="modal-child">content</div>
        </Modal>
      </UNSAFE_PortalProvider>
    );

    expect(
      popout.document.body.querySelector('[data-testid="modal-child"]')
    ).not.toBeNull();

    popout.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(toggle).toHaveBeenCalled();
  });
});

describe('OwnerDocumentPortalProvider', () => {
  it("renders overlays from the main window into the node's document", () => {
    // Content rendered in the main window, as when it is portaled into a popout
    render(
      <OwnerDocumentPortalProvider node={container}>
        <Modal isOpen>
          <div data-testid="modal-child">content</div>
        </Modal>
      </OwnerDocumentPortalProvider>
    );

    expect(
      popout.document.body.querySelector('[data-testid="modal-child"]')
    ).not.toBeNull();
    expect(document.querySelector('[data-testid="modal-child"]')).toBeNull();
  });

  it('renders overlays into the main document without a node', () => {
    render(
      <OwnerDocumentPortalProvider node={null}>
        <Modal isOpen>
          <div data-testid="modal-child">content</div>
        </Modal>
      </OwnerDocumentPortalProvider>
    );

    expect(
      document.querySelector('[data-testid="modal-child"]')
    ).not.toBeNull();
  });
});

describe('Popper', () => {
  it('shows in the popout document', () => {
    const content = <div data-testid="popper-child">content</div>;
    const { rerender } = renderInPopout(
      <Popper isShown={false}>{content}</Popper>
    );
    act(() => {
      rerender(<Popper isShown>{content}</Popper>);
    });
    act(() => {
      jest.advanceTimersByTime(1000);
    });

    expect(
      popout.document.body.querySelector('[data-testid="popper-child"]')
    ).not.toBeNull();
    expect(document.querySelector('[data-testid="popper-child"]')).toBeNull();
  });
});

describe('TimeSlider', () => {
  it('drags in the popout window and cleans up on unmount', () => {
    const addListener = jest.spyOn(popout, 'addEventListener');
    const removeListener = jest.spyOn(popout, 'removeEventListener');

    const { unmount } = renderInPopout(
      <TimeSlider startTime={0} endTime={3600} onChange={jest.fn()} />
    );
    const handle = container.querySelector('.handle');
    if (handle == null) throw new Error('handle not found');
    fireEvent.mouseDown(handle);

    expect(addListener).toHaveBeenCalledWith('mousemove', expect.any(Function));
    expect(popout.document.documentElement).toHaveClass(
      'drag-pointer-events-none'
    );

    unmount();
    expect(removeListener).toHaveBeenCalledWith(
      'mousemove',
      expect.any(Function)
    );
    expect(popout.document.documentElement).not.toHaveClass(
      'drag-pointer-events-none'
    );
  });
});

describe('Tooltip', () => {
  it('listens on the popout window while interactive and shown', () => {
    const addListener = jest.spyOn(popout, 'addEventListener');
    const removeListener = jest.spyOn(popout, 'removeEventListener');

    const { unmount } = renderInPopout(
      <div>
        <Tooltip timeout={0} interactive>
          tip
        </Tooltip>
      </div>
    );
    act(() => {
      jest.advanceTimersByTime(1000);
    });
    expect(addListener).toHaveBeenCalledWith(
      'mousemove',
      expect.any(Function),
      true
    );

    unmount();
    expect(removeListener).toHaveBeenCalledWith(
      'mousemove',
      expect.any(Function),
      true
    );
  });
});
