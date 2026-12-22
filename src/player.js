// An @ is an explicit opt-in to a public X link. Never accept a supplied URL.
const handle = /^@[A-Za-z0-9_]{1,15}$/
const nickname = /^[\p{L}\p{N}][\p{L}\p{M}\p{N}_ -]{0,19}$/u

export function validPlayerName(value) {
  return (
    typeof value === 'string' &&
    (handle.test(value) || (nickname.test(value) && !value.endsWith(' ') && !value.includes('  ')))
  )
}

export function xProfile(value) {
  if (typeof value !== 'string' || !handle.test(value)) return null
  return 'https://x.com/' + value.slice(1)
}
