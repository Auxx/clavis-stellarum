// @ts-check
const eslint = require('@eslint/js');
const { defineConfig } = require('eslint/config');
const tseslint = require('typescript-eslint');
const angular = require('angular-eslint');

module.exports = defineConfig([
  {
    files: ['**/*.ts'],
    extends: [
      eslint.configs.recommended,
      tseslint.configs.strict,
      tseslint.configs.stylistic,
      angular.configs.tsRecommended,
    ],
    processor: angular.processInlineTemplates,
    rules: {
      // Angular components and services are classes that may have no members.
      '@typescript-eslint/no-extraneous-class': ['error', { allowWithDecorator: true }],
      '@angular-eslint/directive-selector': [
        'error',
        {
          type: 'attribute',
          prefix: 'app',
          style: 'camelCase',
        },
      ],
      '@angular-eslint/component-selector': [
        'error',
        {
          type: 'element',
          prefix: 'app',
          style: 'kebab-case',
        },
      ],
    },
  },
  {
    // Game logic stays independent of Angular and deterministic (A-1.3, A-1.32).
    // Its tsconfig also leaves out the DOM types.
    files: ['src/game/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@angular/*', 'rxjs', 'rxjs/*'],
              message: 'Game logic must not depend on Angular (A-1.3).',
            },
            {
              group: ['**/app/**', '../app', '../app/*'],
              message: 'Game logic must not import from the Angular app (A-1.3).',
            },
          ],
        },
      ],
      'no-restricted-properties': [
        'error',
        {
          object: 'Math',
          property: 'random',
          message: 'Use the seeded generator in random.ts (A-1.32).',
        },
        {
          object: 'globalThis',
          property: 'Date',
          message: 'Game logic runs on ticks, not on the clock (A-1.32).',
        },
        {
          object: 'globalThis',
          property: 'performance',
          message: 'Game logic runs on ticks, not on the clock (A-1.32).',
        },
      ],
      'no-restricted-globals': [
        'error',
        {
          name: 'Date',
          message: 'Game logic runs on ticks, not on the clock (A-1.32).',
        },
        {
          name: 'performance',
          message: 'Game logic runs on ticks, not on the clock (A-1.32).',
        },
      ],
    },
  },
  {
    // Command-line tools for agents, plain JavaScript that runs in Node.
    files: ['tools/**/*.mjs'],
    extends: [eslint.configs.recommended],
    languageOptions: {
      globals: Object.fromEntries(
        ['Buffer', 'console', 'fetch', 'performance', 'process', 'setTimeout', 'URL'].map(
          (name) => [name, 'readonly'],
        ),
      ),
    },
  },
  {
    files: ['**/*.html'],
    extends: [angular.configs.templateRecommended, angular.configs.templateAccessibility],
    rules: {},
  },
]);
