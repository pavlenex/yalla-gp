import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Race, boxAvailable } from '../src/race.js'
import { L } from '../src/shared.js'

function setup() {
  const race = new Race(0)
  const row = race.fields.filter((o) => o.type === 'box' && o.s === 527)
  assert.equal(row.length, 4)
  const approach = (rider, box, distance = 1, lap = 0) => {
    Object.assign(rider, {
      x: box.x,
      s: box.s + lap * L - distance,
      v: 40,
      vx: 0,
      think: 1,
      target: box.x,
    })
  }
  const step = () => race.step(1 / 60, { gas: true, steer: 0 })
  return { race, row, approach, step }
}

for (const first of [0, 1]) {
  test((first ? 'Computer' : 'Player') + ' reaches a contested box first in the same tick', () => {
    const { race, row, approach, step } = setup()
    const winner = race.riders[first],
      other = race.riders[1 - first]
    approach(winner, row[0], 0.7)
    approach(other, row[0], 1.1)
    step()
    assert(winner.item)
    assert.equal(other.item, null)
    assert.equal(race.boxes, first ? 0 : 1)
    assert.deepEqual(
      row.map((box) => boxAvailable(box, other.s)),
      [false, true, true, true],
    )
    for (let i = 0; i < 90; i++) step()
    approach(other, row[0])
    step()
    assert.equal(other.item, null)
    approach(other, row[1])
    step()
    assert(other.item)
    assert.deepEqual(
      row.map((box) => boxAvailable(box, other.s)),
      [false, false, true, true],
    )
  })
}

test('different riders can claim all four boxes and each pass refreshes them independently', () => {
  const { race, row, approach, step } = setup()
  row.forEach((box, i) => approach(race.riders[i], box))
  step()
  assert(race.riders.slice(0, 4).every((rider) => rider.item))
  assert(row.every((box) => !boxAvailable(box, race.p.s)))
  assert(row.every((box) => boxAvailable(box, race.p.s + L)))
  race.fire()
  approach(race.p, row[0], 1, 1)
  step()
  assert.equal(race.boxes, 2)
  assert(!boxAvailable(row[0], race.p.s))
  assert(boxAvailable(row[1], race.p.s))
  assert(!boxAvailable(row[1], race.p.s - L))
  assert(boxAvailable(row[0], race.p.s + L))
  const fresh = setup()
  assert(fresh.row.every((box) => boxAvailable(box, box.s)))
})

test('a full inventory leaves the box for others and firing cannot farm the same row', () => {
  const { race, row, approach, step } = setup()
  race.p.item = 'shield'
  approach(race.p, row[0])
  step()
  assert(boxAvailable(row[0], race.p.s))
  race.fire()
  step()
  assert.equal(race.boxes, 1)
  race.fire()
  approach(race.p, row[1])
  step()
  assert.equal(race.boxes, 1)
  assert(boxAvailable(row[1], race.p.s))
})
