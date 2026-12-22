const buildPackageManifest = require('./packageManifest');

const { packageNames, packageManifest } = buildPackageManifest();

// Packages whose UI must work in popout windows. They use the element's own
// document and window, not the global ones, which belong to the main window.
// Add a package once it passes the @deephaven rules below. Once all the panel
// packages are fixed, this will become an opt-out list of main-window-only
// packages.
const OPT_IN_POPOUT_PACKAGES = [
  'app-utils',
  'auth-plugins',
  'chart',
  'components',
  'console',
  'dashboard',
  'dashboard-core-plugins',
  'file-explorer',
  'filters',
  'grid',
  'iris-grid',
  'jsapi-bootstrap',
  'jsapi-components',
  'plugin',
  'react-hooks',
  'utils',
];

// Drawing code requests frames from the window it draws into
const OPT_IN_POPOUT_DRAWING_PACKAGES = ['grid', 'chart'].filter(dir =>
  OPT_IN_POPOUT_PACKAGES.includes(dir)
);

const toSourceFiles = dirs =>
  dirs.map(dir => `packages/${dir}/src/**/*.@(ts|tsx)`);

const NON_SOURCE_FILES = [
  '**/*.test.@(ts|tsx)',
  '**/*.stories.@(ts|tsx)',
  '**/__mocks__/**',
];

module.exports = {
  root: true,
  extends: ['@deephaven/eslint-config'],
  ignorePatterns: ['packages/golden-layout/*', 'jest.config.*'],
  overrides: [
    {
      files: ['**/*.@(ts|tsx)'],
      parserOptions: {
        project: ['./tsconfig.eslint.json', './packages/*/tsconfig.json'],
        tsconfigRootDir: __dirname,
      },
    },
    ...packageNames.map(packageName => ({
      files: [`packages/${packageManifest.get(packageName)}/**/*.@(ts|tsx)`],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            name: packageName,
            message: 'Forbid importing from owning @deephaven package.',
          },
          {
            name: '@adobe/react-spectrum',
            message: `Import from ${
              packageName === '@deephaven/components'
                ? './spectrum'
                : '@deephaven/components'
            } instead of @adobe/react-spectrum.`,
          },
        ],
      },
      overrides: [
        {
          files: [
            'packages/components/src/spectrum/**/*.@(ts|tsx)',
            'packages/components/src/theme/**/*.@(ts|tsx)',
          ],
          rules: {
            'no-restricted-imports': [
              'error',
              {
                name: packageName,
                message: 'Forbid importing from owning @deephaven package.',
              },
            ],
          },
        },
      ],
    })),
    {
      files: ['packages/*/src/**/*.@(ts|tsx)'],
      rules: {
        '@typescript-eslint/no-restricted-imports': [
          'error',
          {
            patterns: [
              {
                group: ['monaco-editor', 'monaco-editor/*'],
                allowTypeImports: true,
                message:
                  'Monaco loads on demand. Use `import type`, render <Editor>, or use MonacoUtils.load() / MonacoUtils.getMonaco().',
              },
            ],
          },
        ],
      },
    },
    {
      files: ['packages/*/src/**/*.test.@(ts|tsx)'],
      rules: {
        '@typescript-eslint/no-restricted-imports': 'off',
      },
    },
    {
      files: toSourceFiles(OPT_IN_POPOUT_PACKAGES),
      excludedFiles: NON_SOURCE_FILES,
      plugins: ['@deephaven'],
      rules: {
        '@deephaven/no-dom-instanceof': 'error',
        '@deephaven/no-global-document': 'error',
        '@deephaven/no-global-window-listener': 'error',
      },
    },
    // ESLint rejects an override with no files
    ...(OPT_IN_POPOUT_DRAWING_PACKAGES.length > 0
      ? [
          {
            files: toSourceFiles(OPT_IN_POPOUT_DRAWING_PACKAGES),
            excludedFiles: NON_SOURCE_FILES,
            plugins: ['@deephaven'],
            rules: {
              '@deephaven/no-global-animation-frame': 'error',
            },
          },
        ]
      : []),
  ],
};
