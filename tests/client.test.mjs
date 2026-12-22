import { test } from 'node:test'
import assert from 'node:assert/strict'
import { reportLap, minimumElapsed, minimumRaceMs } from '../src/timing.js'
import { nextQuality } from '../src/quality.js'
import { initialTeam, teams } from '../src/companies.js'
import { resultPost } from '../src/result.js'
import { circuit } from '../src/shared.js'

test('only riders appear as dots on the minimap', () => {
  const map = circuit(true)
  assert.match(map, /aria-label="Start and finish"/)
  assert.equal((map.match(/<circle /g) || []).length, 8)
  for (let i = 0; i < 8; i++) assert(map.includes('id="dot' + i + '"'))
  assert(!circuit().includes('<circle '))
})

test('every result opens an X draft with the exact time, position and a public team link', () => {
  for (const team of teams) {
    const { href, caption } = resultPost(team, '01:48.578', '2nd')
    const url = new URL(href)
    assert.equal(url.origin + url.pathname, 'https://x.com/intent/tweet')
    assert.deepEqual([...url.searchParams.keys()], ['text', 'url'])
    const text = url.searchParams.get('text')
    const challenge = url.searchParams.get('url')
    assert(text.includes(team.name) && text.includes('01:48.578') && text.includes('2nd'))
    assert.equal(challenge, 'https://yallagp.com/?team=' + team.slug)
    assert.equal(caption, text + '\n' + challenge)
    assert(caption.length < 280)
  }
})

test('every rider can land on the menu and shared team links take priority', () => {
  teams.forEach(({ slug }, index) => {
    const random = () => (index + 0.5) / teams.length
    assert.equal(initialTeam(null, random), index)
    assert.equal(initialTeam('unknown', random), index)
    assert.equal(initialTeam(slug, () => assert.fail('Unexpected random choice')), index)
  })
})

test('short connection losses and server outages recover after a bounded delay', async () => {
  let time = 0
  const tries = []
  const result = await reportLap(
    async () => {
      tries.push(time)
      if (time < 600) throw new TypeError('Offline')
      return { ok: true }
    },
    async (ms) => (time += ms),
  )
  assert.deepEqual(tries, [0, 800])
  assert(result.ok)
  for (const status of [400, 403, 409, 429, 503]) {
    let attempts = 0
    await assert.rejects(
      reportLap(
        async () => {
          attempts++
          throw Object.assign(new Error('Unavailable'), { status })
        },
        async () => {},
      ),
    )
    assert.equal(attempts, status === 503 ? 4 : 1)
  }
})
test('race and lap timing bounds stay consistent', () => {
  assert.equal(minimumElapsed(3), minimumRaceMs)
  assert.equal(minimumRaceMs, 90000)
})
test('30 Hz caps retain resolution while genuinely slow frames reduce it', () => {
  let quality = 1
  for (let i = 0; i < 5; i++) quality = nextQuality(quality, 30, true)
  assert.equal(quality, 1)
  assert.equal(nextQuality(quality, 29, false), 1)
  for (let i = 0; i < 5; i++) quality = nextQuality(quality, 19, false)
  assert.equal(quality, 0.66)
  for (let i = 0; i < 8; i++) quality = nextQuality(quality, 30, true)
  assert.equal(quality, 1)
  assert.equal(nextQuality(0.88, 60, false), 0.94)
})
