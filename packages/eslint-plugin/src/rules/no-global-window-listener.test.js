const { RuleTester } = require('eslint');
const rule = require('./no-global-window-listener');

const ruleTester = new RuleTester({
  env: { browser: true, es2022: true },
  parserOptions: { ecmaVersion: 2022, sourceType: 'module' },
});

const errors = [{ messageId: 'useOwnerWindow' }];

ruleTester.run('no-global-window-listener', rule, {
  valid: [
    "getOwnerWindow(element).addEventListener('resize', onResize);",
    "element.addEventListener('click', onClick);",
    "window.removeEventListenerLater('resize');",
    'const { innerWidth } = window;',
  ],
  invalid: [
    { code: "window.addEventListener('resize', onResize);", errors },
    { code: "window.removeEventListener('resize', onResize);", errors },
    { code: "addEventListener('keydown', onKeyDown);", errors },
    { code: "globalThis.addEventListener('blur', onBlur);", errors },
  ],
});
