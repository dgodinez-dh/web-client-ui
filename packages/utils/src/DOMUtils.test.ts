import { TestUtils } from '@deephaven/test-utils';
import { assertNotNull } from './Asserts';
import {
  getClosestByClassName,
  getOwnerDocument,
  getOwnerWindow,
  identityExtractHTMLElement,
  isCustomEvent,
  isElement,
  isHTMLElement,
  isMouseEvent,
  syncAnimationStartTime,
} from './DOMUtils';

const { createMockProxy } = TestUtils;

function createPopoutWindow(): Window {
  const iframe = document.createElement('iframe');
  document.body.appendChild(iframe);
  const win = iframe.contentWindow;
  assertNotNull(win);
  return win;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

beforeEach(() => {
  jest.clearAllMocks();
  jest.restoreAllMocks();
  expect.hasAssertions();
});

describe('getClosestByClassName', () => {
  let originalBodyHTML = document.body.innerHTML;
  beforeAll(() => {
    const sampleDOM = `
      <div class="level-0">
        <div class="level-1">
          <div class="level-2">
          </div>
        </div>
      </div>`;

    originalBodyHTML = document.body.innerHTML;

    document.body.innerHTML = sampleDOM;
  });

  afterAll(() => {
    document.body.innerHTML = originalBodyHTML;
  });

  it('returns null for null element argument', () => {
    expect(getClosestByClassName(null, '')).toBeNull();
  });

  it('returns null if matching element not found', () => {
    const element = document.body.querySelector('.level-2');
    expect(
      getClosestByClassName(element, 'class-name-with-no-matching-element')
    ).toBeNull();
  });

  it('returns element itself for element matching the class', () => {
    const element = document.body.querySelector('.level-2');
    expect(getClosestByClassName(element, 'level-2')).toEqual(element);
  });

  it('returns parent matching the class', () => {
    const element = document.body.querySelector('.level-2');
    const parent = document.body.querySelector('.level-1');
    expect(getClosestByClassName(element, 'level-1')).toEqual(parent);
  });

  it("returns parent's parent matching the class", () => {
    const element = document.body.querySelector('.level-2');
    const parent = document.body.querySelector('.level-0');
    expect(getClosestByClassName(element, 'level-0')).toEqual(parent);
  });
});

describe('identityExtractHTMLElement', () => {
  it.each([null, createMockProxy<Element>()])(
    'should return null if given object is not an HTMLElement',
    notHTMLElement => {
      expect(identityExtractHTMLElement(notHTMLElement)).toBeNull();
    }
  );

  it('should return given object if it is an HTMLElement', () => {
    const element = document.createElement('div');
    expect(identityExtractHTMLElement(element)).toBe(element);
  });

  it('should return an HTMLElement from another window', () => {
    const element = createPopoutWindow().document.createElement('div');
    expect(identityExtractHTMLElement(element)).toBe(element);
    document.body.innerHTML = '';
  });
});

describe('cross-window helpers', () => {
  let popout: Window;

  beforeEach(() => {
    popout = createPopoutWindow();
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  describe('isElement', () => {
    it.each([
      ['an element', () => document.createElement('div'), true],
      ['an element from another window', () => popout.document.body, true],
      ['an SVG element', () => document.createElementNS(SVG_NS, 'svg'), true],
      ['a text node', () => document.createTextNode('text'), false],
      ['a document', () => document, false],
      ['null', () => null, false],
      ['a plain object', () => ({ nodeType: '1' }), false],
    ])('returns the right result for %s', (_, getValue, expected) => {
      expect(isElement(getValue())).toBe(expected);
    });
  });

  describe('isHTMLElement', () => {
    it.each([
      ['an HTML element', () => document.createElement('div'), true],
      [
        'an HTML element from another window',
        () => popout.document.createElement('button'),
        true,
      ],
      ['an SVG element', () => document.createElementNS(SVG_NS, 'svg'), false],
      ['a text node', () => document.createTextNode('text'), false],
      ['undefined', () => undefined, false],
    ])('returns the right result for %s', (_, getValue, expected) => {
      expect(isHTMLElement(getValue())).toBe(expected);
    });
  });

  describe('isCustomEvent', () => {
    it.each([
      ['a CustomEvent', () => new CustomEvent('error'), true],
      [
        'a CustomEvent from another window',
        () =>
          new (popout as Window & typeof globalThis).CustomEvent('error', {
            detail: 'failed',
          }),
        true,
      ],
      ['a plain Event', () => new Event('error'), false],
      ['an Error', () => new Error('failed'), false],
      ['an object with detail', () => ({ detail: 'failed' }), false],
      ['null', () => null, false],
    ])('returns the right result for %s', (_, getValue, expected) => {
      expect(isCustomEvent(getValue())).toBe(expected);
    });
  });

  describe('isMouseEvent', () => {
    it.each([
      ['a MouseEvent', () => new MouseEvent('click'), true],
      [
        'a MouseEvent from another window',
        () => new (popout as Window & typeof globalThis).MouseEvent('click'),
        true,
      ],
      ['a WheelEvent', () => new WheelEvent('wheel'), true],
      ['a KeyboardEvent', () => new KeyboardEvent('keydown'), false],
      [
        'a React synthetic event',
        () => ({ nativeEvent: new MouseEvent('click') }),
        false,
      ],
      ['null', () => null, false],
    ])('returns the right result for %s', (_, getValue, expected) => {
      expect(isMouseEvent(getValue())).toBe(expected);
    });
  });

  describe('getOwnerDocument', () => {
    it('returns the document of a node in another window', () => {
      const node = popout.document.createElement('div');
      expect(getOwnerDocument(node)).toBe(popout.document);
    });

    it('returns a document given itself', () => {
      expect(getOwnerDocument(popout.document)).toBe(popout.document);
    });

    it('returns the global document without a node', () => {
      expect(getOwnerDocument(null)).toBe(document);
      expect(getOwnerDocument()).toBe(document);
    });
  });

  describe('getOwnerWindow', () => {
    it('returns the window of a node in another window', () => {
      const node = popout.document.createElement('div');
      expect(getOwnerWindow(node)).toBe(popout);
    });

    it('returns the global window without a node', () => {
      expect(getOwnerWindow(null)).toBe(window);
    });

    it('returns the global window for a document without a window', () => {
      const detached = document.implementation.createHTMLDocument();
      expect(getOwnerWindow(detached.body)).toBe(window);
    });
  });
});

describe('syncAnimationStartTime', () => {
  // Mock a CSSAnimation that satisfies instanceof operator
  const mockCSSAnimation = (name: string): CSSAnimation => {
    const animation = Object.create(CSSAnimation.prototype);
    animation.animationName = name;
    return animation;
  };

  const cssAnimationA1 = mockCSSAnimation('animationA');
  const cssAnimationA2 = mockCSSAnimation('animationA');
  const cssAnimationB = mockCSSAnimation('animationB');
  const notCSSAnimation = { animationName: '' } as unknown as Animation;

  beforeEach(() => {
    cssAnimationA1.startTime = null;
    cssAnimationA2.startTime = null;
    cssAnimationB.startTime = null;
    notCSSAnimation.startTime = null;
  });

  it.each([undefined, 123])(
    'should set startTime of all CSSAnimations with given name to given value: %s',
    startTime => {
      expect(cssAnimationA1).toBeInstanceOf(CSSAnimation);

      jest
        .spyOn(document, 'getAnimations')
        .mockReturnValue([
          cssAnimationA1,
          cssAnimationA2,
          cssAnimationB,
          notCSSAnimation,
        ]);

      syncAnimationStartTime('animationA', startTime);

      expect(cssAnimationA1.startTime).toBe(startTime ?? 0);
      expect(cssAnimationA2.startTime).toBe(startTime ?? 0);
      expect(cssAnimationB.startTime).toBeNull();
      expect(notCSSAnimation.startTime).toBeNull();
    }
  );
});
