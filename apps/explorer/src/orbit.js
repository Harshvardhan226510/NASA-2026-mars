// Orthographic projection of the two Viking colour hemispheres. No WebGL required.
const rad = Math.PI / 180
export function point(x, y, longitude, latitude) {
  const z = Math.sqrt(Math.max(0, 1 - x * x - y * y)),
    c = Math.cos(latitude),
    s = Math.sin(latitude)
  return [Math.atan2(x, z * c - y * s) + longitude, Math.asin(Math.max(-1, Math.min(1, y * c + z * s)))]
}
export async function globe(
  canvas,
  pins,
  visit,
  { id = 'mars', initial = [-89, 9], signal, src = id, onReady = () => {} } = {},
) {
  const mars = id === 'mars'
  if (mars) {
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
  }
  const atlas = document.createElement('canvas')
  atlas.width = 2048
  atlas.height = 1024
  const ctx = atlas.getContext('2d')
  if (!mars) {
    const image = new Image()
    image.src = '/system/' + src + '.webp'
    await image.decode()
    if (signal?.aborted) return
    ctx.drawImage(image, 0, 0, atlas.width, atlas.height)
  } else {
    atlas.width = 4096
    atlas.height = 2048
    await Promise.all(
      [0, 1].map(async (i) => {
        const img = new Image()
        img.src = '/color-overview-' + i + '.jpg'
        await img.decode()
        ctx.drawImage(img, i * 2048, 0)
      }),
    )
  }
  const { width, height } = atlas
  const data = ctx.getImageData(0, 0, width, height).data
  atlas.width = atlas.height = 1
  let lon = initial[0] * rad,
    lat = initial[1] * rad,
    drag,
    frame
  const draw = () => {
    frame = null
    if (signal?.aborted || !canvas.clientWidth) return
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
          u = (Math.floor((a / Math.PI + 1) * height) + width) % width,
          v = Math.min(height - 1, Math.floor((0.5 - b / Math.PI) * height))
        const src = (u + width * v) * 4,
          k = 4 * (i + j * n)
        const sun = -0.63 * x + 0.48 * y + 0.6 * z,
          light =
            id === 'sun'
              ? 1.16 - 0.36 * (1 - z) ** 2
              : 0.045 + 1.18 * Math.pow(Math.max(0, (sun + 0.22) / 1.22), 0.65)
        const haze = Math.pow(1 - z, 3) * Math.max(0.07, sun + 0.16)
        p[k] = data[src] * light * (mars ? 1.13 : 1) + 140 * haze
        p[k + 1] = data[src + 1] * light * (mars ? 0.94 : 1) + 103 * haze
        p[k + 2] = data[src + 2] * light * (mars ? 0.85 : 1) + 75 * haze + 3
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
  const resize = new ResizeObserver(() => move(0, 0))
  resize.observe(canvas)
  signal?.addEventListener(
    'abort',
    () => {
      resize.disconnect()
      if (frame) cancelAnimationFrame(frame)
    },
    { once: true },
  )
  onReady({
    focus(x, y) {
      lon = x * rad
      lat = y * rad
      move(0, 0)
    },
    center: () => [((((lon / rad + 180) % 360) + 360) % 360) - 180, lat / rad],
    redraw: () => move(0, 0),
  })
  draw()
}
