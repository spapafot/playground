import js from '@eslint/js';
import tseslint from 'typescript-eslint';

const DESTRUCTIVE_DIALOGS = [
  'Delete',
  'Remove',
  'Release',
  'Stop',
  'Terminate',
  'Disassociate',
  'Deregister',
  'Confirm',
];

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/coverage/**',
      'demo/**',
      'phase B/**',
      '.emulator/**',
      'release/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['apps/web/src/**/*.tsx'],
    // A detail page deletes its own resource, which no refreshed list can take away
    ignores: ['**/*.test.tsx', '**/*DetailPage.tsx', '**/*DetailsPage.tsx'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: `LogicalExpression[operator="&&"][left.operator="&&"] > JSXElement.right[openingElement.name.name=/^(${DESTRUCTIVE_DIALOGS.join('|')})/]`,
          message:
            "Keep the dialog's target in its own state and render the dialog on that state alone ({deletingItem && <DeleteItemModal ... />}). A refreshed list can drop the selection before the dialog has shown its message.",
        },
      ],
    },
  },
  {
    // Smoke scripts run in Node, not the browser
    files: ['scripts/**/*.mjs'],
    languageOptions: {
      globals: {
        process: 'readonly',
        console: 'readonly',
        fetch: 'readonly',
        URL: 'readonly',
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
      },
    },
  },
);
