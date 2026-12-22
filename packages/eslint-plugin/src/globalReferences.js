// Properties of these objects are also globals, e.g. window.document
const GLOBAL_OBJECTS = ['window', 'globalThis', 'self'];

/**
 * Get the global scope of the file being linted.
 * @param {import('eslint').Rule.RuleContext} context Rule context
 * @param {import('estree').Program} program Program node
 * @returns {import('eslint').Scope.Scope} Global scope
 */
function getGlobalScope(context, program) {
  const sourceCode = context.sourceCode ?? context.getSourceCode();
  return sourceCode.getScope?.(program) ?? context.getScope();
}

/**
 * Find value references to globals that aren't shadowed by a local
 * declaration or import of the same name.
 * @param {import('eslint').Scope.Scope} globalScope Global scope
 * @param {(name: string) => boolean} isMatch Whether to include a global
 * @returns {import('estree').Identifier[]} Referencing identifiers
 */
function getGlobalReferences(globalScope, isMatch) {
  const declared = globalScope.variables
    .filter(variable => variable.defs.length === 0 && isMatch(variable.name))
    .flatMap(variable => variable.references);
  const undeclared = globalScope.through.filter(reference =>
    isMatch(reference.identifier.name)
  );
  // TypeScript type annotations are references too, but not to the value
  return [...new Set([...declared, ...undeclared])]
    .filter(reference => reference.isValueReference !== false)
    .map(reference => reference.identifier);
}

/**
 * Get the property name of a member expression.
 * @param {import('estree').MemberExpression} member Member expression
 * @returns {string | null} Property name, or null if it isn't static
 */
function getPropertyName(member) {
  const { computed, property } = member;
  if (!computed && property.type === 'Identifier') {
    return property.name;
  }
  if (property.type === 'Literal' && typeof property.value === 'string') {
    return property.value;
  }
  return null;
}

/**
 * Find accesses of properties on global objects, e.g. `window.document`.
 * @param {import('eslint').Scope.Scope} globalScope Global scope
 * @param {string[]} properties Property names to find
 * @returns {import('estree').MemberExpression[]} Member expressions
 */
function getGlobalMemberAccesses(globalScope, properties) {
  return getGlobalReferences(globalScope, name =>
    GLOBAL_OBJECTS.includes(name)
  ).flatMap(identifier => {
    const { parent } = identifier;
    return parent?.type === 'MemberExpression' &&
      parent.object === identifier &&
      properties.includes(getPropertyName(parent))
      ? [parent]
      : [];
  });
}

module.exports = {
  getGlobalMemberAccesses,
  getGlobalReferences,
  getGlobalScope,
};
