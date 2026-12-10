#!/usr/bin/env node
// Production build smoke test verifying HTML landmarks, security headers, auth gate, and AI explain endpoint.
import { spawn } from 'node:child_process'

const PORT = 3105
const BASE = `http://127.0.0.1:${PORT}`

async function waitForServer() {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(BASE)
      if (res.ok) return
    } catch {
      /* waiting for next start */
    }
    await new Promise((r) => setTimeout(r, 500))
  }
  throw new Error('Server failed to start within 20s')
}

async function main() {
  const proc = spawn('npx', ['next', 'start', '-p', String(PORT), '-H', '127.0.0.1'], {
    stdio: 'pipe',
    env: { ...process.env, MEDIFLOW_STORAGE_MODE: 'memory' },
  })
  try {
    await waitForServer()
    const homeRes = await fetch(BASE)
    const csp = homeRes.headers.get('content-security-policy')
    const xfo = homeRes.headers.get('x-frame-options')
    const html = await homeRes.text()
    if (!homeRes.ok || !html.includes('MediFlow') || !csp || xfo !== 'DENY') {
      throw new Error('Home route or security headers check failed')
    }

    const unauthRes = await fetch(`${BASE}/api/dashboard`)
    if (unauthRes.status !== 401) {
      throw new Error(`Expected 401 on unauthenticated /api/dashboard, got ${unauthRes.status}`)
    }

    const loginRes = await fetch(`${BASE}/api/auth/demo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'SUPPLY_MANAGER' }),
    })
    const cookie = loginRes.headers.get('set-cookie')?.split(';')[0] ?? ''
    if (!loginRes.ok || !cookie) throw new Error('Demo login failed')

    const explainRes = await fetch(`${BASE}/api/explain`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ medicineId: 'MED-X', recipientFacilityId: 'FAC-A' }),
    })
    if (!explainRes.ok) throw new Error(`Explain route failed with ${explainRes.status}`)
    console.info(
      'Smoke checks passed: HTML, CSP/XFO headers, 401 auth gate, demo session, explain endpoint'
    )
  } finally {
    proc.kill('SIGTERM')
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
