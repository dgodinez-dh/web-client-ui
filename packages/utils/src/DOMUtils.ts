const XHTML_NAMESPACE = 'http://www.w3.org/1999/xhtml';

/**
 * Check if a value is a DOM element. Unlike `instanceof Element`, this is
 * true for elements from any window, such as a popout window.
 * @param value Value to check
 * @returns True if the value is an element
 */
export function isElement(value: unknown): value is Element {
  return (
    value != null &&
    typeof value === 'object' &&
    (value as Node).nodeType === Node.ELEMENT_NODE
  );
}

/**
 * Check if a value is an HTML element. Unlike `instanceof HTMLElement`, this
 * is true for elements from any window, such as a popout window.
 * @param value Value to check
 * @returns True if the value is an HTML element
 */
export function isHTMLElement(value: unknown): value is HTMLElement {
  return isElement(value) && value.namespaceURI === XHTML_NAMESPACE;
}

/**
 * Check if a value is a CustomEvent. Unlike `instanceof CustomEvent`, this is
 * true for events from any window, such as a popout window.
 * @param value Value to check
 * @returns True if the value is a CustomEvent
 */
export function isCustomEvent(value: unknown): value is CustomEvent {
  return Object.prototype.toString.call(value) === '[object CustomEvent]';
}

// The DOM event classes that extend MouseEvent
const MOUSE_EVENT_TAGS = new Set([
  '[object MouseEvent]',
  '[object PointerEvent]',
  '[object WheelEvent]',
  '[object DragEvent]',
]);

/**
 * Check if a value is a MouseEvent or a subclass of it. Unlike
 * `instanceof MouseEvent`, this is true for events from any window, such as a
 * popout window. False for React synthetic events.
 * @param value Value to check
 * @returns True if the value is a MouseEvent
 */
export function isMouseEvent(value: unknown): value is MouseEvent {
  return MOUSE_EVENT_TAGS.has(Object.prototype.toString.call(value));
}

/**
 * Get the document a node belongs to, which differs from the global
 * `document` for nodes rendered into a popout window.
 * @param node Node to get the document of
 * @returns The node's document, the node itself if it is a document, or the
 * global document if no node is given
 */
export function getOwnerDocument(node?: Node | null): Document {
  if (node == null) {
    // eslint-disable-next-line @deephaven/no-global-document -- fallback when there is no node
    return document;
  }
  if (node.nodeType === Node.DOCUMENT_NODE) {
    return node as Document;
  }
  // eslint-disable-next-line @deephaven/no-global-document -- fallback for a detached node
  return node.ownerDocument ?? document;
}

/**
 * Get the window a node belongs to, which differs from the global `window`
 * for nodes rendered into a popout window.
 * @param node Node to get the window of
 * @returns The node's window, or the global window if no node is given or
 * its document has no window
 */
export function getOwnerWindow(node?: Node | null): Window {
  return getOwnerDocument(node).defaultView ?? window;
}

/**
 * Find the first element that matches the given className
 * by testing the element itself and traversing up
 * through its ancestors in the DOM tree.
 *
 * @param element Starting element
 * @param className Class name without the '.'
 * @returns DOM element matching the given class or null if not found
 */

export function getClosestByClassName(
  element: Element | null,
  className: string
): Element | null {
  if (!element) {
    return null;
  }
  return element.closest(`.${className}`);
}

/**
 * Returns the given object if it is an HTMLElement. Otherwise returns null.
 * @param maybeHTMLElement
 */
export function identityExtractHTMLElement<T>(
  maybeHTMLElement: T
): HTMLElement | null {
  return isHTMLElement(maybeHTMLElement) ? maybeHTMLElement : null;
}

/**
 * Synchronize CSS animations with a given name to the given start time.
 * This works because, by default, all animations share the same timeline instance
 * with the document, aka. animation.timeline === document.timeline. The `startTime`
 * property determines the scheduled time in milliseconds relative to the timeline
 * that the animation should begin.
 * @param animationName Name of the CSS animation
 * @param startTime Start time in milliseconds relative to the animation timeline.
 * Default is 0.
 * @param node Node in the document whose animations to sync. Defaults to the
 * main document.
 */
export function syncAnimationStartTime(
  animationName: string,
  startTime = 0,
  node?: Node | null
): void {
  const animations = getOwnerDocument(node)
    .getAnimations()
    .filter(
      // CSSAnimation is per window, so check for its property instead
      a => 'animationName' in a && a.animationName === animationName
    );

  animations.forEach(a => {
    // eslint-disable-next-line no-param-reassign
    a.startTime = startTime;
  });
}

export default {
  getClosestByClassName,
  getOwnerDocument,
  getOwnerWindow,
  identityExtractHTMLElement,
  isCustomEvent,
  isMouseEvent,
  isElement,
  isHTMLElement,
  syncAnimationStartTime,
};
