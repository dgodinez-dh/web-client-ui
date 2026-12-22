/**
 * Create a same-origin window to stand in for a popout window in jsdom tests.
 * Components rendered into its document should use it instead of the global
 * `document` and `window`.
 * @returns The window. Remove it with `removeTestPopoutWindow`.
 */
export function createTestPopoutWindow(): Window {
  const iframe = document.createElement('iframe');
  document.body.appendChild(iframe);
  const popout = iframe.contentWindow;
  if (popout == null) {
    throw new Error('Unable to create a test popout window');
  }
  // jest.setup.ts only adds this jsdom gap to the main document
  Object.defineProperty(popout.document, 'getAnimations', {
    value: () => [],
    writable: true,
  });
  return popout;
}

/**
 * Remove a window created by `createTestPopoutWindow`.
 * @param popout The window to remove
 */
export function removeTestPopoutWindow(popout: Window): void {
  popout.frameElement?.remove();
}
