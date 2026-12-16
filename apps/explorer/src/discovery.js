import { bodies, byId } from '../lib/system.js'
const terms = {
  sun: 'Sun solar dynamics observatory',
  mercury: 'Mercury MESSENGER',
  venus: 'Venus Magellan',
  moon: 'Moon Lunar',
  earth: 'Earth Blue Marble',
  mars: 'Mars Perseverance',
  jupiter: 'Jupiter Juno',
  saturn: 'Saturn Cassini',
  uranus: 'Uranus Voyager',
  neptune: 'Neptune Voyager',
  bennu: 'Bennu OSIRIS',
  io: 'Io Galileo',
  ariel: 'Ariel Uranus',
  miranda: 'Miranda Uranus',
  titania: 'Titania Uranus',
  oberon: 'Oberon Uranus',
  umbriel: 'Umbriel Uranus',
  vesta: 'Vesta Dawn',
  ceres: 'Ceres Dawn',
  pluto: 'Pluto New Horizons',
  charon: 'Charon New Horizons',
  titan: 'Titan Cassini',
  '67p': '67P Rosetta',
}
export function photoResults(items) {
  const seen = new Set(),
    photos = []
  for (const item of items) {
    const meta = item.data?.[0]
    if (!meta?.title || !meta.nasa_id || seen.has(meta.title)) continue
    const options =
      item.links?.filter(
        (l) => l.render === 'image' && /^https:\/\/images-assets\.nasa\.gov\/image\//.test(l.href),
      ) ?? []
    const url = options.find((l) => /medium/.test(l.href))?.href ?? options[0]?.href
    if (!url) continue
    photos.push({
      url,
      title: meta.title,
      credit: meta.photographer || meta.center || 'NASA',
      date: meta.date_created?.slice(0, 10),
      source: 'https://images.nasa.gov/details/' + encodeURIComponent(meta.nasa_id),
    })
    seen.add(meta.title)
  }
  return photos
}
export function discovery({ node, button, panel, link, open }) {
  const cache = new Map()
  async function gallery(b) {
    panel('NASA image library', b.name + ' in pictures')
    const content = node('section', '')
    content.className = 'album'
    const pending = node('p', 'Looking through NASA’s archive…', content)
    try {
      if (!cache.has(b.id)) {
        const query = new URLSearchParams({
          media_type: 'image',
          q: terms[b.id] ?? b.name,
          page_size: '32',
        })
        const r = await fetch('https://images-api.nasa.gov/search?' + query, {
          signal: AbortSignal.timeout(12000),
        })
        if (!r.ok) throw Error()
        const photos = photoResults((await r.json()).collection.items)
        if (!photos.length) throw Error()
        cache.set(b.id, photos)
      }
      if (!content.isConnected) return
      pending.remove()
      for (const photo of cache.get(b.id).slice(0, 12)) {
        const card = button(
          '',
          () => {
            const modal = node('dialog', '', document.body)
            modal.className = 'archive-image'
            const image = node('img', '', modal)
            image.src = photo.url
            image.alt = photo.title
            node('h3', photo.title, modal)
            node('p', [photo.credit, photo.date].filter(Boolean).join(' · '), modal)
            const a = node('a', 'NASA record ↗', modal)
            a.href = photo.source
            a.target = '_blank'
            a.rel = 'noopener'
            button('Close', () => modal.close(), modal)
            modal.onclose = () => modal.remove()
            modal.showModal()
          },
          content,
        )
        const thumb = node('img', '', card)
        thumb.loading = 'lazy'
        thumb.src = photo.url
        thumb.alt = ''
        thumb.onerror = () => card.remove()
        node('span', photo.title, card)
      }
    } catch {
      if (!content.isConnected) return
      pending.textContent =
        'The online NASA archive is unavailable. You can still open the field guide and global views.'
      link('NASA Science · ' + b.name, b.source)
    }
  }
  const questions = [
    ['Where would a spaceship find seas of liquid methane?', 'titan', 'europa', 'triton'],
    ['Which planet spins nearly on its side?', 'uranus', 'neptune', 'mercury'],
    ['What is the largest moon in the solar system?', 'ganymede', 'moon', 'titan'],
    ['Where is the giant crater Herschel?', 'mimas', 'phobos', 'io'],
    ['Which moon supplies ice to Saturn’s E ring?', 'enceladus', 'callisto', 'deimos'],
    ['Where did Dawn find the bright deposits in Occator?', 'ceres', 'vesta', 'pluto'],
    ['Which planet has a day longer than its year?', 'venus', 'earth', 'mars'],
    ['Which moon is slowly spiraling toward Mars?', 'phobos', 'deimos', 'moon'],
    ['Which world has the Great Red Spot?', 'jupiter', 'saturn', 'neptune'],
    ['Which moon has hundreds of active volcanoes?', 'io', 'europa', 'titan'],
    ['Where is Sputnik Planitia?', 'pluto', 'charon', 'eris'],
    ['Which world did OSIRIS-REx bring a sample from?', 'bennu', 'ceres', 'vesta'],
  ]
  function shuffle(a) {
    const out = a.slice()
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[out[i], out[j]] = [out[j], out[i]]
    }
    return out
  }
  function quiz() {
    const deck = shuffle(questions).slice(0, 5)
    let score = 0
    function round(i) {
      const [question, answer, ...other] = deck[i]
      panel('World quiz · ' + (i + 1) + ' / 5', question)
      const buttons = shuffle([answer, ...other]).map((id) =>
        button(byId[id].name, () => {
          for (const btn of buttons) btn.disabled = true
          if (id === answer) score++
          const b = byId[answer]
          node('h3', (id === answer ? 'Correct · ' : 'Answer · ') + b.name)
          node('p', b.text + ' ' + b.detail)
          if (i < deck.length - 1) button('Next question →', () => round(i + 1)).className = 'primary'
          else {
            node('h2', score + ' of 5 correct')
            button('Play again', quiz).className = 'primary'
          }
          button('Explore ' + b.name, () => open(answer))
        }),
      )
    }
    round(0)
  }
  return { quiz, gallery }
}
