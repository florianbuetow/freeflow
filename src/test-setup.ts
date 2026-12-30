import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

// Without Vitest globals enabled, Testing Library's automatic afterEach cleanup
// is not registered, so rendered components accumulate across tests in a file.
// Register it explicitly to unmount the DOM after every test.
afterEach(() => {
  cleanup()
})

// jsdom does not implement the dialog top layer. The browser suite exercises native focus behavior.
if (
  typeof HTMLDialogElement !== 'undefined' &&
  typeof HTMLDialogElement.prototype.showModal !== 'function'
) {
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: {
      configurable: true,
      value(this: HTMLDialogElement) {
        this.open = true
      },
    },
    close: {
      configurable: true,
      value(this: HTMLDialogElement) {
        this.open = false
      },
    },
  })
}
