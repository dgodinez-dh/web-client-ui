import {
  createTestPopoutWindow,
  removeTestPopoutWindow,
} from '@deephaven/test-utils';
import { getPopoutWindowService } from '@deephaven/utils';
import FilterSetManager from './panels/FilterSetManager';
import NotebookPanel from './panels/NotebookPanel';

/**
 * Panels rendered into a popout window must use that window's document and
 * window, not the main window's.
 */
let popout: Window;

beforeEach(() => {
  popout = createTestPopoutWindow();
  getPopoutWindowService().registerWindow(popout);
});

afterEach(() => {
  jest.restoreAllMocks();
  getPopoutWindowService().unregisterWindow(popout);
  removeTestPopoutWindow(popout);
  document.body.innerHTML = '';
});

describe('FilterSetManager', () => {
  it('flashes the focused popout window', () => {
    jest.spyOn(document, 'hasFocus').mockReturnValue(false);
    jest.spyOn(popout.document, 'hasFocus').mockReturnValue(true);

    FilterSetManager.animateScreenFlash();

    expect(
      popout.document.body.querySelector('.screen-flash-overlay')
    ).not.toBeNull();
    expect(document.querySelector('.screen-flash-overlay')).toBeNull();
  });
});

describe('NotebookPanel', () => {
  it('counts unsaved notebooks in popout windows', () => {
    const unsaved = popout.document.createElement('div');
    unsaved.className = `${NotebookPanel.UNSAVED_INDICATOR_CLASS_NAME} ${NotebookPanel.UNSAVED_STATUS_CLASS_NAME}`;
    popout.document.body.appendChild(unsaved);
    document.body.appendChild(unsaved.cloneNode());

    expect(NotebookPanel.unsavedNotebookCount()).toBe(2);
  });
});
