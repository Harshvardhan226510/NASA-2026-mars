import { cesium, makeViewer } from './viewer.js'
import { watchGraphics } from '../atlas/graphics-startup.js'
import { centre } from './projection.js'
import { products } from '../lib/products.js'

export function world3D({
  host,
  b,
  map,
  container,
  lab,
  button,
  signal,
  notify,
  select,
  readout,
  update,
}) {
  const terrain = document.createElement('div')
  terrain.className = 'world-terrain'
  terrain.hidden = true
  host.append(terrain)
  let viewer,
    base,
    detail,
    opening = false,
    mode = b.id,
    date
  function imagery(id, day) {
    mode = id
    date = day
    if (!viewer) return
    const C = window.Cesium,
      ellipsoid = viewer.scene.globe.ellipsoid
    const stack = viewer.imageryLayers
    if (base) stack.remove(base)
    if (detail) stack.remove(detail)
    detail = null
    const src = id === 'earthmodis' ? 'earth' : id
    const tilingScheme = new C.GeographicTilingScheme({ ellipsoid })
    stack.add(
      C.ImageryLayer.fromProviderAsync(
        C.SingleTileImageryProvider.fromUrl('/system/' + src + '.webp', { ellipsoid }),
      ),
      0,
    )
    // The overview is a fallback under the same NASA imagery used in 2D.
    base = stack.get(0)
    const product = products[id]
    if (product) {
      detail = new C.ImageryLayer(
        new C.UrlTemplateImageryProvider({
          url: '/api/world?id=' + id + '&z={z}&x={x}&y={y}',
          tilingScheme,
          maximumLevel: product.max,
        }),
        { minimumTerrainLevel: 2 },
      )
      stack.add(detail, 1)
    } else if (id === 'earth' || id === 'earthmodis') {
      const modis = id === 'earthmodis'
      detail = stack.addImageryProvider(
        new C.WebMapServiceImageryProvider({
          url: 'https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi',
          layers: modis
            ? 'MODIS_Terra_CorrectedReflectance_TrueColor'
            : 'BlueMarble_ShadedRelief_Bathymetry',
          parameters: { format: 'image/jpeg', version: '1.1.1', ...(modis ? { time: date } : {}) },
          tilingScheme,
          maximumLevel: modis ? 8 : 6,
        }),
        1,
      )
    }
    viewer.scene.requestRender()
  }
  function stop() {
    if (viewer) {
      let c
      try {
        if (!signal.aborted) c = centre(map)
      } catch {}
      if (!signal.aborted) lab?.connect(null)
      if (!viewer.isDestroyed()) viewer.destroy()
      viewer = null
      base = detail = null
      if (c) {
        container.hidden = false
        map.invalidateSize()
        map.setView([c.lat, c.lng], map.getZoom(), { animate: false })
      }
    }
    terrain.hidden = true
    container.hidden = false
    button.textContent = '3D'
    if (!signal.aborted) update()
  }
  signal.addEventListener('abort', stop)
  button.onclick = async () => {
    if (viewer) return stop()
    if (opening) return
    opening = true
    button.textContent = '…'
    try {
      const C = await cesium()
      if (signal.aborted) return
      const ellipsoid = new C.Ellipsoid(...Array(3).fill(b.radius * 1000))
      terrain.hidden = false
      const result = await makeViewer(C, terrain, ellipsoid)
      if (signal.aborted) {
        result.viewer.destroy()
        return
      }
      viewer = result.viewer
      watchGraphics(viewer, () =>
        setTimeout(() => {
          if (viewer === result.viewer) {
            stop()
            notify('Graphics stopped. Your 2D map is still open.')
          }
        }, 0),
      )
      imagery(mode, date)
      const { lng, lat } = map.getCenter()
      const distance = b.radius * 1000 * Math.min(2.8, 12 / 2 ** map.getZoom())
      viewer.camera.setView({ destination: C.Cartesian3.fromDegrees(lng, lat, distance, ellipsoid) })
      viewer.screenSpaceEventHandler.setInputAction(({ position }) => {
        const pos = viewer.camera.pickEllipsoid(position, ellipsoid)
        if (!pos) return
        const p = ellipsoid.cartesianToCartographic(pos)
        select({ latlng: { lat: C.Math.toDegrees(p.latitude), lng: C.Math.toDegrees(p.longitude) } })
      }, C.ScreenSpaceEventType.LEFT_CLICK)
      container.hidden = true
      button.textContent = '2D'
      lab?.connect(viewer)
      readout.textContent =
        b.name +
        ' · 3D sphere · ' +
        (b.cloud || mode === 'venusclouds' ? 'Illustrative imagery' : 'Drag to rotate')
    } catch (e) {
      if (!signal.aborted) {
        console.warn(e)
        stop()
        notify('3D unavailable. Your 2D map is still open.')
      }
    } finally {
      opening = false
    }
  }
  return {
    imagery,
    zoom(k) {
      if (!viewer) return map.setZoom(map.getZoom() + k)
      viewer.camera.zoomIn(viewer.camera.positionCartographic.height * 0.42 * k)
      viewer.scene.requestRender()
    },
  }
}
