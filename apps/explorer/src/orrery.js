import { HelioVector, Ecliptic } from 'astronomy-engine'
export function planetAt(name, date) {
  const v = HelioVector(name, date)
  return { angle: (Ecliptic(v).elon * Math.PI) / 180, distance: v.Length() }
}
export function orrery(host, bodies, { node, button, open, signal }) {
  host.className = 'system-stage'
  const intro = node('section', '', host)
  intro.className = 'system-intro'
  node('small', 'Heliocentric view', intro)
  node('h1', 'Solar system', intro)
  node(
    'p',
    'Choose a planet or move through time to watch the planets change position around the Sun.',
    intro,
  )
  const time = node('input', '', intro)
  time.type = 'date'
  time.min = '1900-01-01'
  time.max = '2100-12-31'
  time.ariaLabel = 'Orbit date UTC'
  let date = new Date(),
    playing = false,
    tick
  const controls = node('div', '', intro)
  controls.className = 'row'
  const play = button(
    '▶ Play',
    () => {
      playing = !playing
      play.textContent = playing ? 'Ⅱ Pause' : '▶ Play'
      if (playing) step()
      else clearTimeout(tick)
    },
    controls,
  )
  button(
    'Today',
    () => {
      date = new Date()
      draw()
    },
    controls,
  )
  const speed = node('select', '', intro)
  speed.ariaLabel = 'Time speed'
  for (const n of [1, 10, 100, 365]) speed.add(new Option(n + ' Earth days / second', n))
  speed.value = '10'
  node('p', 'Calculated orbital longitudes · UTC. Ring spacing and body sizes are illustrative.', intro)
  const space = node('div', '', host)
  space.className = 'orbits'
  const sun = button('', () => open('sun'), space)
  sun.className = 'orbit-sun'
  sun.ariaLabel = 'Sun'
  const nodes = bodies
    .filter((b) => b.planet)
    .map((b, i) => {
      const r = 10 + 5.45 * i
      const ring = node('i', '', space)
      ring.style.width = ring.style.height = r * 2 + '%'
      const icon = button('', () => open(b.id), space)
      icon.style.setProperty('--tone', b.color)
      icon.className = 'planet-dot'
      const dot = node('i', '', icon)
      dot.style.backgroundImage = 'url(/system/' + b.id + '-small.webp)'
      dot.style.width = [13, 18, 20, 16, 42, 35, 25, 25][i] + 'px'
      node('span', b.name, icon)
      return { b, r, icon }
    })
  function draw() {
    time.value = date.toISOString().slice(0, 10)
    for (const { b, r, icon } of nodes) {
      const { angle, distance } = planetAt(b.name, date)
      icon.style.left = 50 + r * Math.cos(angle) + '%'
      icon.style.top = 50 - r * Math.sin(angle) + '%'
      icon.title = b.name + ' · ' + distance.toFixed(3) + ' AU from Sun'
    }
  }
  function step() {
    if (signal.aborted || !playing) return
    if (!document.hidden) date = new Date(+date + Number(speed.value) * 8640000)
    if (date.getUTCFullYear() > 2100) date = new Date('1900-01-01')
    draw()
    tick = setTimeout(step, 100)
  }
  time.onchange = () => {
    if (time.value && time.checkValidity()) {
      date = new Date(time.value + 'T12:00:00Z')
      draw()
    }
  }
  signal.addEventListener('abort', () => clearTimeout(tick), { once: true })
  draw()
}
