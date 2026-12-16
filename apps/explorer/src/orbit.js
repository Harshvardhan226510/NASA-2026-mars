// Orthographic projection of the two Viking colour hemispheres. No WebGL required.
const rad = Math.PI / 180
export function point(x, y, longitude, latitude) {
  const z = Math.sqrt(Math.max(0, 1 - x * x - y * y)),
    c = Math.cos(latitude),
    s = Math.sin(latitude)
  return [Math.atan2(x, z * c - y * s) + longitude, Math.asin(Math.max(-1, Math.min(1, y * c + z * s)))]
}
export async function globe(canvas, pins, visit) {
  const stars = document.querySelector('#stars')
  function backdrop() {
    const w = (stars.width = innerWidth),
      h = (stars.height = innerHeight),
      g = stars.getContext('2d')
    let seed = 931
    function rng() {
      seed = (16807 * seed) % 2147483647
      return seed / 2147483647
    }
    for (let i = 0; i < (w * h) / 995; i++) {
      g.fillStyle = 'rgba(255,243,232,' + (rng() ** 3 * 0.75 + 0.12) + ')'
      g.beginPath()
      g.arc(w * rng(), h * rng(), 0.25 + rng() ** 4 * 0.95, 0, 7)
      g.fill()
    }
  }
  backdrop()
  window.addEventListener('resize', backdrop)
  const atlas = document.createElement('canvas')
  atlas.width = 4096
  atlas.height = 2048
  const ctx = atlas.getContext('2d')
  await Promise.all(
    [0, 1].map(async (i) => {
      const img = new Image()
      img.src = '/color-overview-' + i + '.jpg'
      await img.decode()
      ctx.drawImage(img, i * 2048, 0)
    }),
  )
  const data = ctx.getImageData(0, 0, 4096, 2048).data
  let lon = -89 * rad,
    lat = 9 * rad,
    drag,
    frame
  const draw = () => {
    frame = null
    if (!canvas.clientWidth) return
    const n =
      (canvas.width =
      canvas.height =
        Math.min(drag ? 340 : 1250, Math.ceil(canvas.clientWidth * devicePixelRatio)))
    const g = canvas.getContext('2d'),
      img = g.createImageData(n, n),
      p = img.data
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const x = (2 * i + 1) / n - 1,
          y = 1 - (2 * j + 1) / n,
          d = 1 - x * x - y * y
        if (d <= 0) continue
        const z = Math.sqrt(d),
          [a, b] = point(x, y, lon, lat),
          u = (Math.floor((a / Math.PI + 1) * 2048) + 4096) % 4096,
          v = Math.min(2047, Math.floor((0.5 - b / Math.PI) * 2048))
        const src = (u + 4096 * v) * 4,
          k = 4 * (i + j * n)
        const sun = -0.63 * x + 0.48 * y + 0.6 * z,
          light = 0.045 + 1.18 * Math.pow(Math.max(0, (sun + 0.22) / 1.22), 0.65)
        const haze = Math.pow(1 - z, 3) * Math.max(0.07, sun + 0.16)
        p[k] = data[src] * light * 1.13 + 140 * haze
        p[k + 1] = data[src + 1] * light * 0.94 + 103 * haze
        p[k + 2] = data[src + 2] * light * 0.85 + 75 * haze + 3
        p[k + 3] = Math.min(255, d * n * 70)
      }
    g.putImageData(img, 0, 0)
    for (const [pin, [a, b]] of pins) {
      const u = a * rad - lon,
        v = b * rad,
        x = Math.cos(v) * Math.sin(u),
        z = Math.cos(v) * Math.cos(u)
      const y = Math.sin(v) * Math.cos(lat) - z * Math.sin(lat)
      pin.hidden = z * Math.cos(lat) + Math.sin(v) * Math.sin(lat) < 0.25
      pin.style.left = 50 * (1 + x) + '%'
      pin.style.top = 50 * (1 - y) + '%'
      pin.classList.toggle('left', x > 0.48)
    }
  }
  function move(dx, dy) {
    lon -= dx
    lat = Math.max(-1.54, Math.min(1.54, lat + dy))
    frame ??= requestAnimationFrame(draw)
  }
  function select(x, y) {
    if (x * x + y * y > 1) return
    const [a, b] = point(x, y, lon, lat)
    visit([((((a / rad + 180) % 360) + 360) % 360) - 180, b / rad])
  }
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId)
    drag = { x: e.clientX, y: e.clientY, moved: 0 }
  }
  canvas.onpointermove = (e) => {
    if (!drag) return
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y,
      k = 2.35 / canvas.clientWidth
    drag = { x: e.clientX, y: e.clientY, moved: drag.moved + Math.hypot(dx, dy) }
    move(dx * k, dy * k)
  }
  canvas.onpointerup = (e) => {
    const box = canvas.getBoundingClientRect()
    if (drag && drag.moved < 6)
      select((2 * (e.clientX - box.left)) / box.width - 1, 1 - (2 * (e.clientY - box.top)) / box.height)
    drag = null
    move(0, 0)
  }
  canvas.onpointercancel = () => {
    drag = null
    move(0, 0)
  }
  canvas.onkeydown = (e) => {
    if (e.key === 'Enter') select(0, 0)
    if (e.key.startsWith('Arrow')) {
      e.preventDefault()
      move(
        ((e.key === 'ArrowLeft') - (e.key === 'ArrowRight')) * 0.16,
        ((e.key === 'ArrowUp') - (e.key === 'ArrowDown')) * 0.16,
      )
    }
  }
  new ResizeObserver(() => move(0, 0)).observe(canvas)
  draw()
}
