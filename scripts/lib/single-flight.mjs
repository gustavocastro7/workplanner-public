export function createSingleFlight() {
  let running = false
  return {
    async run(fn) {
      if (running) return { busy: true }
      running = true
      try {
        return { busy: false, value: await fn() }
      } finally {
        running = false
      }
    },
  }
}
