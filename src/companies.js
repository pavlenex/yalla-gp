export const teams = [
  { name: 'Talabat', slug: 'talabat', logo: 'talabat', color: '#ff5d08' },
  { name: 'Deliveroo', slug: 'deliveroo', logo: 'deliveroo', color: '#00c7bb' },
  { name: 'Noon Food', slug: 'noon', logo: 'noon', color: '#ffe000' },
  { name: 'Careem', slug: 'careem', logo: 'Careem', color: '#06bf5d' },
  { name: 'InstaShop', slug: 'instashop', logo: 'InstaShop', color: '#f51d77' },
]
export function initialTeam(slug, random = Math.random) {
  const linked = teams.findIndex((team) => team.slug === slug)
  return linked < 0 ? Math.floor(random() * teams.length) : linked
}
export function standings(votes) {
  const rows = teams
    .map((brand, team) => {
      const count = votes.find((row) => row.team === team)?.votes
      if (!Number.isSafeInteger(count) || count < 0) throw Error('Missing company')
      return { ...brand, team, count }
    })
    .sort((a, b) => b.count - a.count || a.team - b.team)
  const total = rows.reduce((n, r) => n + r.count, 0)
  let rank = 0
  rows.forEach((row, i) => {
    if (i === 0 || rows[i - 1].count !== row.count) rank = i + 1
    row.rank = row.count ? rank : 0
    row.percent = total ? Math.round((1000 * row.count) / total) / 10 : 0
  })
  return { rows, total }
}
