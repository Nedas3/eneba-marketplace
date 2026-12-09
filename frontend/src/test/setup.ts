import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

// Unmount rendered components between tests (not automatic without Vitest globals).
afterEach(cleanup)

// jsdom has no scrolling; pagination calls window.scrollTo.
window.scrollTo = () => {}
