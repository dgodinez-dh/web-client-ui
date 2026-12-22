const {
  getGlobalMemberAccesses,
  getGlobalReferences,
  getGlobalScope,
} = require('../globalReferences');

const LISTENER_METHODS = ['addEventListener', 'removeEventListener'];

/**
 * Listeners on the global window only receive the main window's events, so
 * UI rendered into a popout window never sees its own resizes, keys, or
 * mouse events.
 * @type {import('eslint').Rule.RuleModule}
 */
module.exports = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Disallow listeners on the global window, which miss events from popout windows',
    },
    messages: {
      useOwnerWindow:
        "Listeners on the global window only receive the main window's events. Use getOwnerWindow(element) from @deephaven/utils so this also works in popout windows.",
    },
    schema: [],
  },
  create(context) {
    return {
      'Program:exit': program => {
        const globalScope = getGlobalScope(context, program);
        [
          ...getGlobalReferences(globalScope, name =>
            LISTENER_METHODS.includes(name)
          ),
          ...getGlobalMemberAccesses(globalScope, LISTENER_METHODS),
        ].forEach(node => {
          context.report({ node, messageId: 'useOwnerWindow' });
        });
      },
    };
  },
};
