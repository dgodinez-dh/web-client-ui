import $ from 'jquery';
import {
  createTestPopoutWindow,
  removeTestPopoutWindow,
} from '@deephaven/test-utils';
import LayoutManager, { type PopoutRequestedEvent } from '../LayoutManager';
import type { Component, Stack } from '../items';
import { EventHub } from '../utils';
import { TestComponent, waitForLayoutInit } from '../test-utils/testUtils';

/**
 * A layout rendered into a popout window must use that window's document and
 * window, not the main window's.
 */
const CONFIG = {
  content: [
    {
      type: 'stack' as const,
      content: [
        { type: 'component' as const, componentName: 'testComponent' },
        { type: 'component' as const, componentName: 'testComponent' },
      ],
    },
  ],
};

let popout: Window;
let layout: LayoutManager | null;

async function createPopoutLayout(
  config: ConstructorParameters<typeof LayoutManager>[0] = CONFIG,
  options?: ConstructorParameters<typeof LayoutManager>[2]
): Promise<LayoutManager> {
  const container = popout.document.createElement('div');
  popout.document.body.appendChild(container);
  const newLayout = new LayoutManager(config, container, options);
  if (options?.parentLayoutManager == null) {
    newLayout.registerComponent('testComponent', TestComponent);
  }
  newLayout.init();
  await waitForLayoutInit(newLayout);
  return newLayout;
}

beforeEach(() => {
  popout = createTestPopoutWindow();
  layout = null;
});

afterEach(() => {
  layout?.destroy();
  jest.restoreAllMocks();
  removeTestPopoutWindow(popout);
});

describe('owner window', () => {
  it('uses the popout document and window', async () => {
    layout = await createPopoutLayout();

    expect(layout.ownerDocument).toBe(popout.document);
    expect(layout.ownerWindow).toBe(popout);
    expect(
      popout.document.body.querySelector('.lm_dropTargetIndicator')
    ).not.toBeNull();
    expect(document.querySelector('.lm_dropTargetIndicator')).toBeNull();
  });

  it('binds window events to the popout window and unbinds them on destroy', async () => {
    layout = await createPopoutLayout();
    const stack = layout.root.contentItems[0] as Stack;
    stack.toggleMaximise();
    expect(stack.isMaximised).toBe(true);

    $(popout).trigger($.Event('keydown', { key: 'Escape' }));
    expect(stack.isMaximised).toBe(false);

    layout.destroy();
    layout = null;
    expect($._data(popout, 'events')?.keydown).toBeUndefined();
  });

  it('starts tab drags from the popout document', async () => {
    layout = await createPopoutLayout();
    const tab = popout.document.querySelector('.lm_tab');
    if (tab == null) throw new Error('tab not found');

    $(tab).trigger($.Event('mousedown', { button: 0, pageX: 0, pageY: 0 }));
    $(popout.document).trigger($.Event('mousemove', { pageX: 50, pageY: 50 }));

    expect(popout.document.body).toHaveClass('lm_dragging');
    expect(document.body).not.toHaveClass('lm_dragging');

    $(popout.document).trigger($.Event('mouseup', { pageX: 50, pageY: 50 }));
    expect(popout.document.body).not.toHaveClass('lm_dragging');
  });
});

describe('options', () => {
  it('looks up components registered with the parent layout', async () => {
    const parent = new LayoutManager(CONFIG, document.createElement('div'));
    parent.registerComponent('testComponent', TestComponent);

    layout = await createPopoutLayout(CONFIG, { parentLayoutManager: parent });

    expect(layout.getComponent('testComponent')).toBe(TestComponent);
    const stack = layout.root.contentItems[0] as Stack;
    expect((stack.contentItems[0] as Component).instance).toBeInstanceOf(
      TestComponent
    );
  });

  it('shares an event hub', async () => {
    const eventHub = new EventHub();
    const listener = jest.fn();
    eventHub.on('test', listener);

    layout = await createPopoutLayout(CONFIG, { eventHub });
    layout.eventHub.emit('test', 1);

    expect(layout.eventHub).toBe(eventHub);
    expect(listener).toHaveBeenCalledWith(1);
  });

  it('is tracked by its parent layout until destroyed', async () => {
    const parent = new LayoutManager(CONFIG, document.createElement('div'));
    parent.registerComponent('testComponent', TestComponent);

    const popoutLayout = await createPopoutLayout(CONFIG, {
      parentLayoutManager: parent,
    });
    expect(parent.childLayoutManagers).toEqual([popoutLayout]);

    popoutLayout.destroy();
    expect(parent.childLayoutManagers).toEqual([]);
  });
});

describe('popout', () => {
  it('emits popoutRequested and keeps the item in the layout', async () => {
    const open = jest.spyOn(window, 'open');
    layout = await createPopoutLayout();
    const onPopoutRequested = jest.fn();
    layout.on('popoutRequested', onPopoutRequested);
    const stack = layout.root.contentItems[0] as Stack;
    const component = stack.contentItems[0];

    component.popout();

    const event: PopoutRequestedEvent = { contentItem: component };
    expect(onPopoutRequested).toHaveBeenCalledWith(event);
    expect(open).not.toHaveBeenCalled();
    expect(stack.contentItems).toContain(component);
  });
});
