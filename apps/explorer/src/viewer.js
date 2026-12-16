import { startGraphics } from '../atlas/graphics-startup.js'
let loading
export function cesium() {
  return (loading ??= loadCesium().catch((err) => {
    loading = null
    throw err
  }))
}
function loadCesium() {
  if (window.Cesium) return Promise.resolve(window.Cesium)
  return new Promise((resolve, reject) => {
    const css = document.createElement('link')
    css.rel = 'stylesheet'
    css.href = '/cesium/Widgets/widgets.css'
    document.head.append(css)
    const s = document.createElement('script')
    s.src = '/cesium/Cesium.js'
    s.onload = () => resolve(window.Cesium)
    s.onerror = () => reject(Error('Cesium unavailable'))
    document.head.append(s)
  })
}

export async function makeViewer(C, terrain, ellipsoid) {
  C.Ellipsoid.default = ellipsoid
  const result = await startGraphics(
    (options) =>
      new C.Viewer(terrain, {
        ellipsoid,
        globe: new C.Globe(ellipsoid),
        mapProjection: new C.GeographicProjection(ellipsoid),
        terrainProvider: new C.EllipsoidTerrainProvider({ ellipsoid }),
        skyAtmosphere: false,
        skyBox: false,
        baseLayer: false,
        animation: false,
        timeline: false,
        geocoder: false,
        baseLayerPicker: false,
        homeButton: false,
        navigationHelpButton: false,
        sceneModePicker: false,
        fullscreenButton: false,
        selectionIndicator: false,
        infoBox: false,
        requestRenderMode: true,
        ...options,
      }),
    { clear: () => terrain.replaceChildren() },
  )
  return result
}
