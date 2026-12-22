import $ from 'jquery';
import { nanoid } from 'nanoid';

/**
 * Request an animation frame from the window the layout is in. A hidden
 * window throttles its frames, so popout layouts must not use the main window's.
 * @param fn Callback for the frame
 * @param win Window to request the frame from
 * @returns The request ID
 */
export function animFrame(fn: (time?: number) => void, win: Window = window) {
  return win.requestAnimationFrame(fn);
}

export function removeFromArray<T>(item: T, array: T[]) {
  var index = array.indexOf(item);

  if (index === -1) {
    throw new Error("Can't remove item from array. Item is not in the array");
  }

  array.splice(index, 1);
}

export function getUniqueId() {
  return nanoid();
}

/**
 * A basic XSS filter. It is ultimately up to the
 * implementing developer to make sure their particular
 * applications and usecases are save from cross site scripting attacks
 *
 * @param input
 * @param keepTags
 *
 * @returns filtered input
 */
export function filterXss(input: string, keepTags: boolean) {
  var output = input
    .replace(/javascript/gi, 'j&#97;vascript')
    .replace(/expression/gi, 'expr&#101;ssion')
    .replace(/onload/gi, 'onlo&#97;d')
    .replace(/script/gi, '&#115;cript')
    .replace(/onerror/gi, 'on&#101;rror');

  if (keepTags === true) {
    return output;
  } else {
    return output.replace(/>/g, '&gt;').replace(/</g, '&lt;');
  }
}

/**
 * Removes html tags from a string
 *
 * @param input
 *
 * @returns input without tags
 */
export function stripTags(input: string) {
  return $.trim(input.replace(/(<([^>]+)>)/gi, ''));
}
