const { RuleTester } = require('eslint');
const rule = require('./no-dom-instanceof');

const ruleTester = new RuleTester({
  env: { browser: true, es2022: true },
  parserOptions: { ecmaVersion: 2022, sourceType: 'module' },
});

const typeScriptRuleTester = new RuleTester({
  parser: require.resolve('@typescript-eslint/parser'),
  env: { browser: true, es2022: true },
  parserOptions: { ecmaVersion: 2022, sourceType: 'module' },
});

function errors(name) {
  return [{ messageId: 'noDomInstanceof', data: { name } }];
}

ruleTester.run('no-dom-instanceof', rule, {
  valid: [
    'isHTMLElement(target);',
    'error instanceof Error;',
    'value instanceof Map;',
    "import { BubblingEvent } from './events'; event instanceof BubblingEvent;",
    'class TableEvent {} event instanceof TableEvent;',
    'HTMLElement instanceof Function;',
  ],
  invalid: [
    { code: 'target instanceof HTMLElement;', errors: errors('HTMLElement') },
    {
      code: 'target instanceof HTMLButtonElement;',
      errors: errors('HTMLButtonElement'),
    },
    { code: 'node instanceof Element;', errors: errors('Element') },
    { code: 'node instanceof Node;', errors: errors('Node') },
    { code: 'icon instanceof SVGSVGElement;', errors: errors('SVGSVGElement') },
    { code: 'event instanceof MouseEvent;', errors: errors('MouseEvent') },
    { code: 'event instanceof CustomEvent;', errors: errors('CustomEvent') },
  ],
});

typeScriptRuleTester.run('no-dom-instanceof (TypeScript)', rule, {
  valid: ['function focus(element: HTMLElement): void { element.focus(); }'],
  invalid: [
    {
      code: 'const isButton = (target: EventTarget) => target instanceof HTMLButtonElement;',
      errors: errors('HTMLButtonElement'),
    },
  ],
});
