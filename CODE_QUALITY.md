# Code Quality & Architecture Standards

## Enforced Rules & Verification Commands

- **TypeScript strictness (`npm run typecheck`)**: `strict`, `noImplicitAny`, `noUnusedLocals`, `noUnusedParameters`, `noImplicitReturns`, `noFallthroughCasesInSwitch` in [tsconfig.json](tsconfig.json).
- **Zero-warning lint (`npm run lint` = `eslint . --max-warnings 0`)**: [eslint.config.mjs](eslint.config.mjs) enforces `@typescript-eslint/no-explicit-any`, `max-lines` 300, `max-lines-per-function` 25, `complexity` 12, `max-depth` 3, `max-params` 4, `no-console` (only `info/warn/error`, used by [logger.ts](src/lib/logger.ts)), `no-magic-numbers` (data tables in `seedBatches.ts` and `seedCatalog.ts` are exempt), `no-duplicate-imports`, and `no-restricted-imports` layer rules (the engine and `schemas.ts` import nothing from services, data, auth or components; components import nothing from `lib/services`, `lib/data` or `lib/auth`).
- **Formatting and dead code (`npm run format:check`, `npm run check:exports`)**: Prettier across the repo and knip for unused files, exports and dependencies.
- **Types from data, not casts**: stored Firestore records and API responses are parsed with Zod ([storedRecordSchemas.ts](src/lib/data/storedRecordSchemas.ts), [apiClient.ts](src/components/mediflow/apiClient.ts)) instead of `as` casts.

## Measured Codebase Metrics

Measured on this tree with the commands in the last column.

| Metric                                     | Value                                         | Command                                                                                      |
| ------------------------------------------ | --------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Source files (`src/`)                      | 88 `.ts`/`.tsx`                               | `find src -name "*.ts" -o -name "*.tsx" \| wc -l`                                            |
| Median / longest file                      | 55 / 237 lines ([types.ts](src/lib/types.ts)) | `wc -l` over `src`                                                                           |
| Longest function                           | 25 lines                                      | `eslint src --rule '{"max-lines-per-function":["error",{"max":0}]}'`, read the largest count |
| Max cyclomatic complexity                  | 10 (limit 12)                                 | `eslint src --rule '{"complexity":["error",0]}'`, read the largest count                     |
| `any`, `!`, `as` casts                     | 0 (apart from `as const`)                     | `grep -rnE "(: any\b\|as any\b\|<any>)" src tests`                                           |
| `eslint-disable`, `@ts-ignore`, TODO/FIXME | 0                                             | `grep -rnE "eslint-disable\|@ts-ignore\|TODO\|FIXME" src tests`                              |
| `console.*` calls                          | 3, all in [logger.ts](src/lib/logger.ts)      | `grep -rn "console\." src`                                                                   |
| Duplication                                | 0 clones (0.00%) over 6,447 lines             | `npx jscpd src --min-lines 8 --min-tokens 70`                                                |
| Unused exports/files/deps                  | 0                                             | `npm run check:exports`                                                                      |
| Lint warnings                              | 0                                             | `npm run lint`                                                                               |

## Module & Naming Structure

- Every file opens with a one-line comment saying what it owns. Modules are cohesive and mostly 40 to 200 lines.
- Components are nouns (`ProposalCard`, `RiskTimeline`), functions start with a verb (`buildRiskTimeline`, `loadDemoScenario`), booleans start with `is`/`has`/`can`.
- Contracts live in [constants.ts](src/lib/constants.ts), [types.ts](src/lib/types.ts) and [schemas.ts](src/lib/schemas.ts); every threshold has a named constant.
- Routes only parse, authorise, call a service and shape the response (`route -> service -> engine -> data`); the engine is pure and typed.
- Split by extraction: transfer matching is `transferChecks` (six checks), `transferPair` (one pair), `transferScoring` and `transferMatcher` (orchestration); the UI feature sections are small components wired in [FeatureSections.tsx](src/components/mediflow/FeatureSections.tsx).

`scripts/score-check.mjs` (about 620 lines) is the pre-submit gate run by `npm run score`; it is tooling, not shipped app code, and the 300-line limit above applies to `src`.
