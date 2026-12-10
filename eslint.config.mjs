import nextVitals from 'eslint-config-next/core-web-vitals'
import nextTypescript from 'eslint-config-next/typescript'
import prettier from 'eslint-config-prettier'

const eslintConfig = [
  {
    ignores: [
      '.next/**',
      'node_modules/**',
      'scripts/**',
      'out/**',
      'dist/**',
      'coverage/**',
      'next-env.d.ts',
    ],
  },
  ...nextVitals,
  ...nextTypescript,
  {
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-imports': 'error',
      'max-lines': ['error', { max: 300, skipBlankLines: true, skipComments: true }],
      'max-lines-per-function': ['error', { max: 25, skipBlankLines: true, skipComments: true }],
      'max-nested-callbacks': ['error', 3],
      'no-nested-ternary': 'error',
      'no-else-return': 'error',
      eqeqeq: 'error',
      '@typescript-eslint/no-non-null-assertion': 'error',
      complexity: ['error', 12],
      'max-depth': ['error', 3],
      'max-params': ['error', 4],
      'no-console': ['error', { allow: ['info', 'warn', 'error'] }],
      'no-duplicate-imports': 'error',
      'no-magic-numbers': [
        'error',
        {
          ignore: [0, 1, -1, 2, 100],
          ignoreArrayIndexes: true,
          ignoreDefaultValues: true,
          enforceConst: true,
        },
      ],
    },
  },
  {
    // Seed fixtures are data tables, not logic: their literals are the data.
    files: ['src/lib/engine/seedBatches.ts', 'src/lib/engine/seedCatalog.ts'],
    rules: { 'no-magic-numbers': 'off' },
  },
  {
    files: [
      'src/lib/engine/**/*.ts',
      'src/lib/types.ts',
      'src/lib/schemas.ts',
      'src/lib/constants.ts',
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/services/*', '**/data/*', '**/auth/*', '**/firebase/*', '@/components/*'],
              message: 'Engine and domain modules stay pure: no server, data, or UI imports.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/components/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/lib/services/*', '**/lib/data/*', '**/lib/auth/*', 'server-only'],
              message: 'Browser components must not import server-only modules.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['tests/**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      'no-console': ['error', { allow: ['info', 'warn', 'error'] }],
    },
  },
  prettier,
]

export default eslintConfig
