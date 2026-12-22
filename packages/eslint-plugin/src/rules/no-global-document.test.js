const { RuleTester } = require('eslint');
const rule = require('./no-global-document');

const ruleTester = new RuleTester({
  env: { browser: true, es2022: true },
  parserOptions: { ecmaVersion: 2022, sourceType: 'module' },
});

const errors = [{ messageId: 'useOwnerDocument' }];

ruleTester.run('no-global-document', rule, {
  valid: [
    'getOwnerDocument(element).body;',
    'element.ownerDocument.activeElement;',
    'options.document.body;',
    'function render(document) { return document.body; }',
    "import { document } from './testDocument'; document.body;",
  ],
  invalid: [
    { code: 'document.body;', errors },
    { code: 'const active = document.activeElement;', errors },
    { code: 'window.document.body;', errors },
    { code: "globalThis['document'].body;", errors },
    {
      code: 'function render() { return document.createElement("div"); }',
      errors,
    },
  ],
});
