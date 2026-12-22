// A 2.045 km lap in 29 s averages over 70 m/s. Unboosted top speed is 56 m/s.
// The first lap includes acceleration from rest. Keep room for boosts and drafting.
export const firstLapMs = 32000
export const flyingLapMs = 29000
export const minimumRaceMs = firstLapMs + 2 * flyingLapMs
export const minimumElapsed = (lap) => firstLapMs + (lap - 1) * flyingLapMs

// A checkpoint is idempotent. A start or post must never be retried automatically.
export async function reportLap(send, wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))) {
  const delays = [800, 1800, 3600]
  for (let attempt = 0; ; attempt++) {
    try {
      return await send()
    } catch (error) {
      const status = error.status
      if (attempt === delays.length || (status && status !== 408 && status < 500)) throw error
      await wait(delays[attempt])
    }
  }
}
