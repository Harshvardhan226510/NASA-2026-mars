const nasa = 'https://science.nasa.gov/'
export const facts = nasa + 'mars/facts/'
export const places = [
  {
    name: 'Olympus Mons',
    type: 'Shield volcano',
    center: [-133.8025, 18.6528],
    zoom: 5,
    source: facts,
    text: 'Look for the nested pits at the summit of the largest volcano in the solar system. Its summit towers far above the surrounding plains. The gently sloping flanks spread hundreds of kilometres across Mars.',
  },
  {
    name: 'Valles Marineris',
    type: 'Canyon system',
    center: [-58.5877, -14.0059],
    zoom: 3,
    source: facts,
    text: 'Follow the great rift east across Mars. At over 4,000 kilometres long, this system of canyons would stretch most of the way across the continental United States.',
  },
  {
    name: 'Jezero Crater',
    type: 'Perseverance',
    center: [77.45088573, 18.44462715],
    zoom: 11,
    source: nasa + 'mission/mars-2020-perseverance/',
    text: 'Perseverance landed here in 2021. A river once carried sediment into a lake, leaving a fan-shaped delta. The rover is collecting rock samples and looking for evidence of past microbial life.',
    photo: 'three-forks',
    caption: 'Three Forks · Perseverance',
  },
  {
    name: 'Gale Crater',
    type: 'Curiosity',
    center: [137.4417, -4.5895],
    zoom: 10,
    source: nasa + 'mission/msl-curiosity/',
    text: 'Curiosity landed in Gale in 2012. Rocks here preserve evidence of ancient lakes and conditions that could once have supported microbes. The rover has been climbing the layers of Mount Sharp.',
    photo: 'gale-boxwork',
    caption: 'Boxwork terrain · Curiosity',
  },
]
export const library = [
  ...places,
  {
    name: 'Water on Mars',
    source: facts,
    text: 'Ancient river valleys, deltas and lake beds record a wetter Mars billions of years ago. Today the thin atmosphere makes liquid water unstable at the surface. Water ice remains in the polar caps and underground.',
  },
  {
    name: 'A Martian day',
    source: facts,
    text: 'One solar day on Mars, called a sol, lasts about 24 hours and 39 minutes. One orbit around the Sun takes about 687 Earth days. The tilt of the planet produces seasons.',
  },
  {
    name: 'Why the red planet?',
    source: facts,
    text: 'Iron minerals in Martian soil oxidize, or rust. Wind carries this reddish dust into the sky. From space it gives Mars its familiar red colour.',
  },
  {
    name: 'Air and weather',
    source: facts,
    text: 'The thin atmosphere is mostly carbon dioxide. Daytime skies can look dusty and sunsets can look blue near the Sun. Temperatures vary widely, from about 20 °C to −153 °C across the planet.',
  },
  {
    name: 'Phobos and Deimos',
    source: facts,
    text: 'Mars has two small moons, Phobos and Deimos. Phobos orbits closer to Mars and is gradually moving inward.',
  },
  {
    name: 'Earth and Mars',
    source: facts,
    text: 'Mars is the fourth planet from the Sun. Its radius is about 3,390 km, just over half the radius of Earth. Sunlight takes about 13 minutes to reach Mars on average.',
  },
  {
    name: 'Evidence of life',
    source: nasa + 'mission/mars-2020-perseverance/',
    text: 'Perseverance studies signs of possible ancient life in Jezero. A potential biosignature needs further investigation before a biological origin can be established.',
  },
]
export const worlds = [
  'Mercury',
  'Venus',
  'Earth',
  'Mars',
  'Jupiter',
  'Saturn',
  'Uranus',
  'Neptune',
].map((name, i) => ({
  name,
  source: nasa + name.toLowerCase() + '/',
  type: i < 4 ? 'Rocky planet' : i < 6 ? 'Gas giant' : 'Ice giant',
  text: [
    'The smallest planet, nearest the Sun.',
    'A rocky world beneath thick clouds.',
    'Our ocean planet, with one Moon.',
    'Explore the red planet in Pyxis.',
    'The largest planet in our solar system.',
    'A giant encircled by rings of ice and rock.',
    'An ice giant that spins on its side.',
    'The outermost planet, with powerful winds.',
  ][i],
}))
