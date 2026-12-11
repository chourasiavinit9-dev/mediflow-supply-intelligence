import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

test.describe('MediFlow E2E and Accessibility', () => {
  test('passes WCAG 2.2 AA axe-core scan at desktop and 320px viewports', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1, name: 'MediFlow' })).toBeVisible()

    const desktopScan = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze()
    expect(desktopScan.violations).toEqual([])

    await page.setViewportSize({ width: 320, height: 800 })
    const mobileScan = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze()
    expect(mobileScan.violations).toEqual([])
  })

  test('Load demo scenario reproduces the Facility A, B and C worked example exactly', async ({
    page,
  }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Load demo scenario' }).click()

    const stockTable = page.getByRole('table', { name: /Units on hand per facility/ })
    const stockOf = (facility: RegExp) =>
      stockTable.getByRole('row', { name: facility }).getByRole('cell')
    await expect(stockOf(/Facility A/)).toHaveText(['5', '80', '20'])
    await expect(stockOf(/Facility B/)).toHaveText(['100', '10', '15'])
    await expect(stockOf(/Facility C/)).toHaveText(['20', '15', '120'])

    const findings = page.getByRole('list', { name: 'Scenario findings' })
    await expect(findings).toContainText('Facility A runs out of Medicine X')
    await expect(findings).toContainText('in about 4 days (predicted 2026-12-14)')
    await expect(findings).toContainText('Facility B has 30 units of Medicine X')
    await expect(findings).toContainText('move 22 units of Medicine X')
    await expect(findings).toContainText('Medicine Y')
    await expect(findings).toContainText('short at Facility B and Facility C; donor Facility A')
    await expect(findings).toContainText('short at Facility B and Facility A; donor Facility C')

    const answer = page.getByRole('region', { name: 'Why a shortage may occur' })
    await expect(answer).toContainText('units/day', { timeout: 20_000 })
    await expect(page.getByRole('region', { name: 'Which facilities are affected' })).toContainText(
      'Facility B'
    )
    await expect(page.getByRole('region', { name: 'Which action reduces the risk' })).toContainText(
      '22 units'
    )
    await expect(page.getByText(/AI · Gemini|Rule-based fallback/).first()).toBeVisible()

    const scan = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze()
    expect(scan.violations).toEqual([])
  })

  test('shows the six-check list, the approval notice and forward-looking risk views', async ({
    page,
  }) => {
    await page.goto('/')
    const card = page
      .locator('#proposals article')
      .filter({ hasText: 'Facility B → Facility A' })
      .first()
    await expect(
      card.getByText(
        /^Proposed: waiting for an Authorised Approver\. Never executed automatically\./
      )
    ).toBeVisible()
    await expect(card.getByRole('listitem').filter({ hasText: /^PASS ·/ })).toHaveCount(6)
    await expect(page.getByRole('heading', { name: 'Rejected candidates (blocked)' })).toBeVisible()
    await expect(page.getByRole('list', { name: /Stockout alerts, soonest first/ })).toBeVisible()
    await expect(page.getByRole('table', { name: /Projected units on hand/ })).toBeVisible()
    await expect(
      page.locator('#procurement').getByText('Expected demand over').first()
    ).toBeVisible()
  })

  test('shows the network grid, forecast evidence and the wastage a transfer prevents', async ({
    page,
  }) => {
    await page.goto('/')
    const grid = page.getByRole('table', { name: /Units on hand, days of cover/ })
    await expect(grid.getByRole('columnheader')).toHaveCount(7)
    await expect(grid.getByRole('row', { name: /^Medicine X/ })).toContainText('5 units')
    await expect(
      page.getByRole('img', { name: /^Consumption over the last 30 days .* Facility A/ }).first()
    ).toBeVisible()
    await expect(page.getByText(/= 4\.2 days, so stock runs out on 2026-12-14/)).toBeVisible()
    await expect(page.getByText(/^Avoidable wastage: \d+ units/)).toBeVisible()
    const card = page
      .locator('#proposals article')
      .filter({ hasText: 'Facility B → Facility A' })
      .first()
    await expect(card.getByText(/^Wastage prevented: 22 of the 30 units/)).toBeVisible()
  })

  test('requires a reason before an Authorised Approver can reject a proposal', async ({
    page,
  }) => {
    await page.goto('/')
    await page.getByRole('button', { name: /Authorised Approver/i }).click()
    await expect(page.getByText('Authorised Approver mode active')).toBeVisible()
    const card = page
      .locator('#proposals article')
      .filter({ hasNotText: 'Facility B → Facility A' })
      .filter({ has: page.getByRole('button', { name: 'Reject' }) })
      .first()
    const reject = card.getByRole('button', { name: 'Reject' })
    await expect(reject).toBeDisabled()
    await card.getByLabel(/^Decision note for/).fill('Donor cold chain unverified')
    await expect(reject).toBeEnabled()
    await reject.click()
    await expect(page.getByText(/Reason: Donor cold chain unverified/).first()).toBeVisible()
    await expect(page.getByText('PROPOSAL_REJECTED').first()).toBeVisible()
  })

  test('links all five core features from the main navigation', async ({ page }) => {
    await page.goto('/')
    const nav = page.getByRole('navigation', { name: 'Section navigation' })
    await expect(nav.getByRole('link', { name: 'Network' })).toHaveAttribute('href', '#network')
    for (const [label, id] of [
      ['Stockout', 'stockout'],
      ['Expiry', 'expiry'],
      ['Redistribution', 'proposals'],
      ['Procurement', 'procurement'],
      ['AI Decision', 'ai'],
    ] as const) {
      await expect(nav.getByRole('link', { name: label })).toHaveAttribute('href', `#${id}`)
      await expect(page.locator(`#${id}`)).toBeAttached()
    }
  })

  test('executes A/B/C scenario happy path: explains risk and approves B -> A transfer as Approver', async ({
    page,
  }) => {
    await page.goto('/')
    await expect(
      page.getByText('Facility B → Facility A ·', { exact: false }).first()
    ).toBeVisible()

    await page.getByRole('button', { name: /Fac A · Med X/i }).click()
    const statusRegion = page.getByRole('status').filter({ hasText: /Rule-based fallback|Gemini/i })
    await expect(statusRegion).toBeVisible({ timeout: 20_000 })
    await expect(statusRegion).toContainText('Facility A')

    await page.getByRole('button', { name: /Authorised Approver/i }).click()
    await expect(page.getByText('Authorised Approver mode active')).toBeVisible()

    const approveButtons = page
      .locator('#proposals')
      .getByRole('button', { name: 'Approve', exact: true })
    await expect(approveButtons.first()).toBeVisible()
    await approveButtons.first().click()

    await expect(page.getByText('PROPOSAL_APPROVED').first()).toBeVisible()
    await expect(page.getByText('APPROVED').first()).toBeVisible()
  })

  test('handles Gemini-failure fallback, bilingual EN/HI toggle, and motion pause cleanly', async ({
    page,
  }) => {
    await page.goto('/')
    await page.route('**/api/explain', async (route) => {
      await route.fulfill({
        status: 502,
        contentType: 'application/json',
        body: JSON.stringify({
          error: 'INTERNAL_ERROR',
          message: 'Upstream AI gateway unavailable',
        }),
      })
    })

    await page.getByRole('button', { name: /Explain Decision \(Why\?\)/i }).click()
    await expect(page.getByRole('alert', { name: 'Error notification' })).toContainText(
      'Upstream AI gateway unavailable'
    )

    await page.getByRole('button', { name: 'हिन्दी' }).click()
    await expect(page.getByText('नेटवर्क स्टॉकआउट जोखिम हीटमैप')).toBeVisible()

    await page.getByRole('button', { name: 'एनीमेशन रोकें' }).click()
    await expect(page.locator('.motion-paused')).toBeVisible()
  })

  test('keeps the keyboard path usable: skip link is first and pharmacists see no approve controls', async ({
    page,
  }) => {
    await page.goto('/')
    await page.keyboard.press('Tab')
    await expect(page.getByRole('link', { name: /skip to/i })).toBeFocused()

    await page.getByRole('button', { name: 'Load demo scenario' }).click()
    await page.getByRole('button', { name: /Hospital Pharmacist/i }).click()
    await expect(page.getByText('1 critical shortage · 5 proposed transfers')).toBeVisible()
    await expect(
      page.locator('#proposals').getByText('Switch to Authorised Approver').first()
    ).toBeVisible()
    await page.getByRole('button', { name: 'Request Transfer' }).click()
    await expect(page.locator('#proposals').getByRole('status')).toContainText(
      'added below as PROPOSED'
    )

    await page.locator('#proposals').getByLabel('Medicine', { exact: true }).selectOption('MED-Y')
    await page.getByRole('button', { name: 'Request Transfer' }).click()
    await expect(page.locator('#proposals').getByRole('alert')).toContainText(
      /FAC-A|blocked|surplus|qualify/i
    )
    await expect(
      page.locator('#proposals').getByRole('button', { name: 'Approve', exact: true })
    ).toHaveCount(0)
  })

  test('stays axe-clean in Hindi with motion paused', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'हिन्दी' }).click()
    await expect(page.locator('[lang="hi"]').first()).toBeVisible()
    await page.getByRole('button', { name: 'एनीमेशन रोकें' }).click()
    const scan = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze()
    expect(scan.violations).toEqual([])
  })
})
