import { useEffect } from 'react';
import { getPopoutWindowService, isElement } from '@deephaven/utils';

const STYLE_SELECTOR = 'style, link[rel="stylesheet"]';

type MirroredStyle = { clone: Element; text?: string };

function getStyleText(style: HTMLStyleElement): string {
  // Some libraries, such as Plotly, add rules through the CSSOM, so they aren't in textContent
  try {
    const rules = style.sheet?.cssRules;
    if (rules != null) {
      return Array.from(rules, rule => rule.cssText).join('\n');
    }
  } catch {
    // Fall back to the text if the rules can't be read
  }
  return style.textContent ?? '';
}

function isStyleNode(node: Node): boolean {
  return (
    isElement(node) &&
    (node.matches(STYLE_SELECTOR) || node.querySelector(STYLE_SELECTOR) != null)
  );
}

function isStyleMutation(record: MutationRecord): boolean {
  if (record.type === 'characterData') {
    return record.target.parentNode?.nodeName === 'STYLE';
  }
  return (
    record.target.nodeName === 'STYLE' ||
    Array.from(record.addedNodes).some(isStyleNode) ||
    Array.from(record.removedNodes).some(isStyleNode)
  );
}

function copyAttributes(source: Element, target: Element): void {
  Array.from(target.attributes).forEach(({ name }) => {
    if (!source.hasAttribute(name)) {
      target.removeAttribute(name);
    }
  });
  Array.from(source.attributes).forEach(({ name, value }) => {
    target.setAttribute(name, value);
  });
}

/**
 * Keep a popout document's styles in sync with the main window's: its style
 * sheets, including themes and styles loaded later, and the attributes on its
 * `html` and `body` elements.
 * @param targetDocument The popout window's document
 */
export function useMirroredStyles(targetDocument: Document): void {
  useEffect(
    function mirrorStyles() {
      const sourceDocument = getPopoutWindowService().mainWindow.document;
      const mirrored = new Map<Element, MirroredStyle>();
      let syncTimeout: ReturnType<typeof setTimeout> | undefined;

      function mirrorStyle(source: Element): MirroredStyle {
        let entry = mirrored.get(source);
        if (source.nodeName === 'STYLE') {
          const text = getStyleText(source as HTMLStyleElement);
          if (entry == null) {
            const clone = targetDocument.createElement('style');
            clone.textContent = text;
            entry = { clone, text };
            mirrored.set(source, entry);
          } else if (entry.text !== text) {
            entry.clone.textContent = text;
            entry.text = text;
          }
        } else if (entry == null) {
          entry = { clone: targetDocument.importNode(source, false) };
          mirrored.set(source, entry);
        }
        return entry;
      }

      function syncStyles(): void {
        syncTimeout = undefined;
        const sources = Array.from(
          sourceDocument.querySelectorAll(STYLE_SELECTOR)
        );
        const current = new Set(sources);
        mirrored.forEach(({ clone }, source) => {
          if (!current.has(source)) {
            clone.remove();
            mirrored.delete(source);
          }
        });

        // Keep the main window's order, so the cascade matches
        let previous: Element | null = null;
        sources.forEach(source => {
          const { clone } = mirrorStyle(source);
          if (previous == null) {
            if (clone.parentNode !== targetDocument.head) {
              targetDocument.head.append(clone);
            }
          } else if (clone.previousElementSibling !== previous) {
            previous.after(clone);
          }
          previous = clone;
        });
      }

      function syncDocumentAttributes(): void {
        copyAttributes(
          sourceDocument.documentElement,
          targetDocument.documentElement
        );
        copyAttributes(sourceDocument.body, targetDocument.body);
      }

      const styleObserver = new MutationObserver(records => {
        if (syncTimeout == null && records.some(isStyleMutation)) {
          syncTimeout = setTimeout(syncStyles, 0);
        }
      });
      styleObserver.observe(sourceDocument.documentElement, {
        childList: true,
        subtree: true,
        characterData: true,
      });

      const attributeObserver = new MutationObserver(syncDocumentAttributes);
      attributeObserver.observe(sourceDocument.documentElement, {
        attributes: true,
      });
      attributeObserver.observe(sourceDocument.body, { attributes: true });

      syncStyles();
      syncDocumentAttributes();

      return () => {
        styleObserver.disconnect();
        attributeObserver.disconnect();
        if (syncTimeout != null) {
          clearTimeout(syncTimeout);
        }
        mirrored.forEach(({ clone }) => clone.remove());
      };
    },
    [targetDocument]
  );
}

export default useMirroredStyles;
