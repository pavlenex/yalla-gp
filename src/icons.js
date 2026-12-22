const shapes = {
  sauce:
    '<g transform="rotate(25 32 32)"><path fill="#42cc74" d="M28 15V5h8v10z"/><path fill="#d12410" d="M23 15h18v6l6 9v24l-4 4H21l-4-4V30l6-9z"/><rect x="22" y="12" width="20" height="7" rx="2" fill="#ffb02c"/><path fill="#ffba1c" d="M17 31h30v19H17z"/><path fill="#bd1919" d="m31 46-3-7h4l2-5 4 9-4-1z"/></g>',
  falafel:
    '<g fill="#c17d24"><circle cx="31" cy="21" r="13"/><circle cx="18" cy="40" r="13"/><circle cx="44" cy="41" r="14"/></g><g stroke="#ffce6b" stroke-linecap="round" stroke-width="4"><path d="m25 18 2-2m-15 22 3-3m23 4 3-4m-5-13h1m-15 21h1m23 2h2"/></g>',
  shield:
    '<path fill="#21cd8d" d="M32 5 54 14v17Q51 49 32 58 13 49 10 31V14z"/><path fill="#9ef8dd" d="M32 13v36Q46 40 46 30V19z"/>',
  coffee:
    '<g transform="rotate(13 32 32)"><path fill="#14bacf" d="M14 15h36l-6 42H20z"/><path d="M11 18v-7h6l2-6h26l2 6h6v7z"/><path d="M34 22 23 38h9l-3 13 13-18h-9z" fill="#ffca29"/></g>',
  oil: '<path fill="#8858ea" d="M32 5C26 18 13 31 13 40a19 18 0 0 0 38 0C51 31 38 18 32 5Z"/><path d="M21 39q0 12 11 12" fill="none" stroke-width="4" stroke-linecap="round"/>',
}
export const art = (k) =>
  '<svg class="food" fill="#fff" viewBox="0 0 64 64" stroke="#fff" stroke-width="2.4" stroke-linejoin="round">' +
  shapes[k] +
  '</svg>'
