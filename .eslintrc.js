const buildPackageManifest = require('./packageManifest');

const { packageNames, packageManifest } = buildPackageManifest();

// Packages that only run in the main window: the app entry points, logging,
// and test helpers. Every other package's UI must work in popout windows, so
// the @deephaven rules below make it use the element's own document and
// window, not the global ones, which belong to the main window.
const MAIN_WINDOW_ONLY_PACKAGES = [
  'code-studio',
  'embed-widget',
  'log',
  'test-utils',
];

// Drawing code requests frames from the window it draws into
const DRAWING_PACKAGES = ['grid', 'chart'];

const toSourceFiles = dirs =>
  dirs.map(dir => `packages/${dir}/src/**/*.@(ts|tsx)`);

const NON_SOURCE_FILES = [
  '**/*.test.@(ts|tsx)',
  '**/*.stories.@(ts|tsx)',
  '**/__mocks__/**',
];

const NON_POPOUT_FILES = [
  ...NON_SOURCE_FILES,
  ...MAIN_WINDOW_ONLY_PACKAGES.map(dir => `packages/${dir}/**`),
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
      files: ['packages/*/src/**/*.@(ts|tsx)'],
      excludedFiles: NON_POPOUT_FILES,
      plugins: ['@deephaven'],
      rules: {
        '@deephaven/no-dom-instanceof': 'error',
        '@deephaven/no-global-document': 'error',
        '@deephaven/no-global-window-listener': 'error',
      },
    },
    {
      files: toSourceFiles(DRAWING_PACKAGES),
      excludedFiles: NON_SOURCE_FILES,
      plugins: ['@deephaven'],
      rules: {
        '@deephaven/no-global-animation-frame': 'error',
      },
    },
  ],
};
