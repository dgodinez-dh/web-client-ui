const {
  getGlobalMemberAccesses,
  getGlobalReferences,
  getGlobalScope,
} = require('../globalReferences');

const FRAME_METHODS = ['requestAnimationFrame', 'cancelAnimationFrame'];

/**
 * Drawing code should draw on the frames of the window it draws into, which
 * may be a popout window on a monitor with a different refresh rate.
 * @type {import('eslint').Rule.RuleModule}
 */
module.exports = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Disallow animation frames from the global window in drawing code, which may draw into a popout window',
    },
    messages: {
      useOwnerWindow:
        'Request frames from the window being drawn into: getOwnerWindow(element).requestAnimationFrame from @deephaven/utils.',
    },
    schema: [],
  },
  create(context) {
    return {
      'Program:exit': program => {
        const globalScope = getGlobalScope(context, program);
        [
          ...getGlobalReferences(globalScope, name =>
            FRAME_METHODS.includes(name)
          ),
          ...getGlobalMemberAccesses(globalScope, FRAME_METHODS),
        ].forEach(node => {
          context.report({ node, messageId: 'useOwnerWindow' });
        });
      },
    };
  },
};
