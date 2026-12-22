const {
  getGlobalMemberAccesses,
  getGlobalReferences,
  getGlobalScope,
} = require('../globalReferences');

/**
 * UI can render into a popout window while its code runs in the main window,
 * where the global `document` is still the main window's document.
 * @type {import('eslint').Rule.RuleModule}
 */
module.exports = {
  meta: {
    type: 'problem',
    docs: {
      description:
        "Disallow the global document, which is the main window's document even for UI in a popout window",
    },
    messages: {
      useOwnerDocument:
        "The global document is the main window's document. Use getOwnerDocument(element) from @deephaven/utils so this also works in popout windows.",
    },
    schema: [],
  },
  create(context) {
    return {
      'Program:exit': program => {
        const globalScope = getGlobalScope(context, program);
        [
          ...getGlobalReferences(globalScope, name => name === 'document'),
          ...getGlobalMemberAccesses(globalScope, ['document']),
        ].forEach(node => {
          context.report({ node, messageId: 'useOwnerDocument' });
        });
      },
    };
  },
};
