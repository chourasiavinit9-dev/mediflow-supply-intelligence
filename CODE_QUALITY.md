# Code Quality & Architecture Standards

## Enforced Rules & Verification Commands

- **TypeScript Strictness (`npm run typecheck`)**: `strict: true`, `noImplicitAny: true`, `noUnusedLocals: true`, `noUnusedParameters: true`, `noImplicitReturns: true`, `noFallthroughCasesInSwitch: true` in [tsconfig.json](tsconfig.json).
- **Zero-Warning Lint (`npm run lint -- --max-warnings 0`)**: Separate ESLint 9 config in [eslint.config.mjs](eslint.config.mjs) enforcing `@typescript-eslint/no-explicit-any: error`, `max-lines: 300`, `max-lines-per-function: 40`, `complexity: 12`, `max-depth: 3`, `max-params: 4`, `no-console` (only `info/warn/error` inside [logger.ts](src/lib/logger.ts)), and `no-duplicate-imports`.
- **Formatting & Dead Code (`npm run format:check`, `npm run check:exports`)**: Prettier formatting across all files and `knip` verifying zero unused files, exports, or dependencies.

## Measured Codebase Metrics

- **Source files (`src/`)**: `52` TypeScript/TSX modules (median `64` lines; longest [transferMatcher.ts](src/lib/engine/transferMatcher.ts) at `280` lines; zero files `> 300` lines).
- **Type safety & hygiene**: `0` uses of `any`, `0` `console.log`/`debug` calls, `0` `eslint-disable` suppressions, `0` `TODO`/`FIXME` comments.

## Module & Naming Structure

- Every file opens with a one-line responsibility comment and exports domain-specific identifiers.
- Centralized contracts live in [constants.ts](src/lib/constants.ts), [types.ts](src/lib/types.ts), and [schemas.ts](src/lib/schemas.ts).
- Route handlers follow `route -> service -> engine -> data`, parsing with Zod and delegating to domain services.
