import { cleanup } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { afterEach } from 'vitest'

process.env.MEDIFLOW_STORAGE_MODE = 'memory'

afterEach(() => {
  cleanup()
})
