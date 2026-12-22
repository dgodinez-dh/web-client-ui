const { getGlobalReferences, getGlobalScope } = require('../globalReferences');

const DOM_CLASS =
  /^(Node|Element|Text|Document|DocumentFragment|HTML\w*Element|SVG\w*Element|\w*Event)$/;

/**
 * Each window has its own DOM classes, so `instanceof` against the main
 * window's classes is false for nodes and events from a popout window.
 * @type {import('eslint').Rule.RuleModule}
 */
module.exports = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Disallow instanceof checks against DOM classes, which fail for objects from popout windows',
    },
    messages: {
      noDomInstanceof:
        '`instanceof {{name}}` is false for objects from another window, such as a popout. Use isElement/isHTMLElement/isCustomEvent/isMouseEvent from @deephaven/utils, or check nodeType or the event type.',
    },
    schema: [],
  },
  create(context) {
    return {
      'Program:exit': program => {
        const globalScope = getGlobalScope(context, program);
        getGlobalReferences(globalScope, name => DOM_CLASS.test(name))
          .filter(
            ({ parent }) =>
              parent?.type === 'BinaryExpression' &&
              parent.operator === 'instanceof'
          )
          .filter(identifier => identifier.parent.right === identifier)
          .forEach(identifier => {
            context.report({
              node: identifier.parent,
              messageId: 'noDomInstanceof',
              data: { name: identifier.name },
            });
          });
      },
    };
  },
};
