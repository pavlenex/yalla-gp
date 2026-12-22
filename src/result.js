export function resultPost(team, time, place) {
  const challenge = new URL('https://yallagp.com/')
  challenge.searchParams.set('team', team.slug)
  const text =
    `🏁 I finished ${place} for ${team.name} in Yalla GP!\n` +
    `3 laps of Downtown Dubai in ${time}.\n\nCan you beat my time? 🏍️`
  const intent = new URL('https://x.com/intent/tweet')
  intent.searchParams.set('text', text)
  intent.searchParams.set('url', challenge.href)
  return { href: intent.href, caption: text + '\n' + challenge.href }
}

// Render locally from the selected rider and the game logo. No name or race ticket is shared.
async function scoreImage(team, time, place) {
  const hero = document.getElementById('hero')
  const logo = new Image()
  const svg = document.querySelector('#menu .logo').cloneNode(true)
  svg.setAttribute('width', '526')
  svg.setAttribute('height', '226')
  logo.src =
    'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg))
  await Promise.all([logo.decode(), hero.decode(), document.fonts.ready])
  const canvas = document.createElement('canvas')
  canvas.width = 1200
  canvas.height = 675
  const ctx = canvas.getContext('2d')
  ctx.drawImage(hero, 0, 0, 1200, 675)
  const shade = ctx.createLinearGradient(0, 0, 750, 0)
  shade.addColorStop(0, '#030c19f2')
  shade.addColorStop(0.52, '#04111fc9')
  shade.addColorStop(1, '#06112000')
  ctx.fillStyle = shade
  ctx.fillRect(0, 0, 1200, 675)
  ctx.save()
  ctx.translate(58, 65)
  ctx.rotate(-0.05)
  ctx.drawImage(logo, 0, 0, 360, 155)
  ctx.restore()
  ctx.fillStyle = '#ffae41'
  ctx.font = '800 21px Body'
  ctx.letterSpacing = '2px'
  ctx.fillText('DOWNTOWN DUBAI  /  3 LAPS', 60, 287)
  ctx.save()
  ctx.translate(52, 387)
  ctx.transform(1, 0, -0.15, 1, 0, 0)
  ctx.fillStyle = '#fff'
  ctx.letterSpacing = '-2px'
  ctx.font = '400 90px Race'
  ctx.fillText(time, 0, 0, 530)
  ctx.restore()
  ctx.save()
  ctx.translate(62, 417)
  ctx.transform(1, 0, -0.16, 1, 0, 0)
  ctx.fillStyle = team.color
  ctx.fillRect(0, 0, 10, 44)
  ctx.fillStyle = 'white'
  ctx.font = '400 32px Race'
  ctx.letterSpacing = '0px'
  ctx.fillText(place.toUpperCase() + ' PLACE  /  ' + team.name.toUpperCase(), 25, 34, 485)
  ctx.restore()
  ctx.font = '800 23px Body'
  ctx.fillStyle = '#ffad36'
  ctx.fillText('YALLAGP.COM', 60, 615)
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.94))
  if (!blob) throw Error('Image unavailable')
  return new File([blob], 'yalla-gp-' + team.slug + '-' + time.replace(/[:.]/g, '-') + '.jpg', {
    type: blob.type,
  })
}

export async function setupResultSharing(team, time, place) {
  const { href, caption } = resultPost(team, time, place)
  document.getElementById('shareResult').href = href
  const button = document.getElementById('saveCard')
  try {
    const file = await scoreImage(team, time, place)
    const files = [file]
    const native =
      matchMedia('(pointer: coarse)').matches && navigator.share && navigator.canShare?.({ files })
    if (native) button.textContent = 'Share image'
    button.disabled = false
    button.onclick = async () => {
      if (native) {
        try {
          await navigator.share({ files, text: caption })
          return
        } catch (error) {
          if (error.name === 'AbortError') return
        }
      }
      const link = document.createElement('a')
      link.href = URL.createObjectURL(file)
      link.download = file.name
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 30000)
    }
  } catch {
    // The X draft is still available if the device cannot encode the image.
    button.hidden = true
  }
}
