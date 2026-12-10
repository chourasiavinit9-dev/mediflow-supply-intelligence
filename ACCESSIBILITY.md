# Accessibility Compliance (WCAG 2.2 AA)

MediFlow targets **WCAG 2.2 Level AA** and verifies compliance automatically with `@axe-core/playwright` (`wcag2a`, `wcag2aa`, `wcag21aa`, `wcag22aa`).

## Implemented Accessibility Controls

- **Document & Landmarks ([layout.tsx](src/app/layout.tsx), [MediFlowShell.tsx](src/components/mediflow/MediFlowShell.tsx))**: `<html lang="en">`, skip-to-content link (`#main-content`) as the first focusable element, semantic `<header>`, `<nav>`, `<main id="main-content" tabIndex={-1}>`, and `<footer>`, with a single `<h1>` and sequential headings.
- **Live Regions & Errors ([ExplainConsole.tsx](src/components/mediflow/ExplainConsole.tsx), [MediFlowShell.tsx](src/components/mediflow/MediFlowShell.tsx))**: AI explanations ([ExplanationOutput.tsx](src/components/mediflow/ExplanationOutput.tsx)) render inside `role="status"` with `aria-live="polite"` and `aria-atomic="true"`, with the three answers as labelled regions; errors render inside `role="alert"`.
- **Dual-Cue Status ([badges.tsx](src/components/mediflow/badges.tsx))**: Every risk tier, expiry action, and proposal status pairs an icon with explicit text labels—never color alone.
- **New sections**: the stock table, alerts list (ordered list), 14-day timeline table (`OUT` text, not colour alone), PASS/FAIL checklists (icon plus `PASS`/`FAIL` text), formula-input definition lists and the **Load demo scenario** button follow the same rules and are covered by the axe scans.
- **Semantic Tables ([RiskHeatmapPanel.tsx](src/components/mediflow/RiskHeatmapPanel.tsx), [ExpiryInventoryPanel.tsx](src/components/mediflow/ExpiryInventoryPanel.tsx))**: All data tables include `<caption className="sr-only">`, `<th scope="col">`, and `<th scope="row">` inside horizontal-scroll wrappers for 320px viewports.
- **Controls, Focus & Motion ([globals.css](src/app/globals.css), [HeaderBar.tsx](src/components/mediflow/HeaderBar.tsx))**: Explicit `<label htmlFor>` on all form controls, `>= 44px` minimum height on interactive buttons/links, high-contrast `:focus-visible` outlines, `prefers-reduced-motion` support, an explicit `Pause animations` toggle, and `EN` / `हिन्दी` localization.

## Automated Verification

- Component ARIA assertions: [tests/components.test.tsx](tests/components.test.tsx)
- Live browser `axe-core` scan at desktop and 320px mobile viewports: [tests/e2e/mediflow.spec.ts](tests/e2e/mediflow.spec.ts) (axe also runs on the scenario, timeline and checklist sections that are on the home page)

## Language, Twin Representations and RTL

- The page subtree is rendered with `lang` set to the selected locale (`en` or `hi`), checked in [tests/e2e/mediflow.spec.ts](tests/e2e/mediflow.spec.ts).
- Data visuals have text twins: the risk-mix SVG has an `aria-label` and printed counts, and the heatmap is a captioned table ([RiskHeatmapPanel.tsx](src/components/mediflow/RiskHeatmapPanel.tsx)). Each stockout alert's forecast chart is a `role="img"` SVG with an `aria-label` and an `aria-describedby` caption that states the arithmetic in words ([ForecastEvidenceChart.tsx](src/components/mediflow/ForecastEvidenceChart.tsx)).
- The network inventory grid is a captioned table with row and column headers; every risk cell has an icon and the risk word, never colour alone ([NetworkInventoryPanel.tsx](src/components/mediflow/NetworkInventoryPanel.tsx)).
- The Reject button stays disabled until a reason is typed; the note field has a visible label and an `aria-describedby` hint that says so ([ProposalCard.tsx](src/components/mediflow/ProposalCard.tsx)).
- Both shipped languages are left-to-right. No RTL locale is implemented or tested.
- Verification is automated only (axe plus Testing Library); no manual screen-reader audit has been done.
- Hindi coverage is partial: the navigation, section titles, feature purpose and problem lines, and the how-it-works steps are translated. Data tables, checklists, badges, the worked-example card, the transfer form and the AI answer stay in English and carry `lang="en"`, so screen readers switch pronunciation inside the `lang="hi"` view (WCAG 3.1.2, checked in [languageOfParts.test.tsx](tests/languageOfParts.test.tsx)).
