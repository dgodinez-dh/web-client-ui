const noDomInstanceof = require('./rules/no-dom-instanceof');
const noGlobalAnimationFrame = require('./rules/no-global-animation-frame');
const noGlobalDocument = require('./rules/no-global-document');
const noGlobalWindowListener = require('./rules/no-global-window-listener');

module.exports = {
  rules: {
    'no-dom-instanceof': noDomInstanceof,
    'no-global-animation-frame': noGlobalAnimationFrame,
    'no-global-document': noGlobalDocument,
    'no-global-window-listener': noGlobalWindowListener,
  },
};
