const { RuleTester } = require('eslint');
const rule = require('./no-global-animation-frame');

const ruleTester = new RuleTester({
  env: { browser: true, es2022: true },
  parserOptions: { ecmaVersion: 2022, sourceType: 'module' },
});

const errors = [{ messageId: 'useOwnerWindow' }];

ruleTester.run('no-global-animation-frame', rule, {
  valid: [
    'getOwnerWindow(canvas).requestAnimationFrame(draw);',
    'ownerWindow.cancelAnimationFrame(frameId);',
    'function draw(requestAnimationFrame) { requestAnimationFrame(draw); }',
  ],
  invalid: [
    { code: 'requestAnimationFrame(draw);', errors },
    { code: 'cancelAnimationFrame(frameId);', errors },
    { code: 'window.requestAnimationFrame(draw);', errors },
    { code: 'window.cancelAnimationFrame(frameId);', errors },
  ],
});
