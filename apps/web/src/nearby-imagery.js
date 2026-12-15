// Use the same geographic addresses as Cesium and Leaflet. These are decoded
// cache entries, not extra on-screen canvases or new coverage claims.
export const compactMap = (globalThis.navigator?.deviceMemory ?? 8) <= 4 ||
  (globalThis.navigator?.hardwareConcurrency ?? 8) <= 4;

const world = [-180, -88, 180, 88];
const wrap = (n, width) => ((n % width) + width) % width;

const sourceLevel = (level,provider,flat) => level+(!flat && provider.tileWidth===256 ? 1 : 0);

export function sourceAt(sources, [lon, lat], level, flat=false) {
  lon = wrap(lon + 180, 360) - 180;
  return sources.find(({provider,bounds: [w,s,e,n] = world, min = 0}) =>
    sourceLevel(level,provider,flat) >= min && lon >= w && lon <= e && lat >= s && lat <= n);
}

// Match the geographic imagery level Cesium selects for the terrain mesh.
// The predicted spacing is only a cache hint. The renderer chooses what draws.
export function globeLevel(widthKm, pixels, terrain, tolerance=1) {
  const target=widthKm*1000/Math.max(1,pixels)*tolerance;
  if (!(target>0)) return NaN;
  let spacing=target;
  if (terrain?.getLevelMaximumGeometricError) {
    for (let level=0; level<=16; level++) {
      spacing=terrain.getLevelMaximumGeometricError(level);
      if (spacing<=target) break;
    }
  }
  return Math.round(Math.log2(Math.PI*3396190/(512*spacing)));
}

export function nearbyTiles([lon,lat], z, {bounds = world, compact = false, flat = false} = {}) {
  const [w,s,e,n] = bounds, rows = 2 ** z, span = 180 / rows;
  const cx = Math.floor(wrap(lon + 180,360) / span), cy = Math.floor((90-lat)/span);
  const radius = compact ? 3 : 5;
  // Leaflet displays 256 CSS pixels per tile, even for a 512 px source.
  const rx = radius + (flat ? 2 : 0);
  const tiles = [];
  for (let dy=-radius; dy<=radius; dy++) {
    const y=cy+dy, north=90-y*span;
    if (y<0 || y>=rows || north<=s || north-span>=n) continue;
    for (let dx=-rx; dx<=rx; dx++) {
      const x=wrap(cx+dx,rows*2), west=x*span-180;
      if (west>=e || west+span<=w) continue;
      tiles.push({x,y,z,distance:dx*dx+dy*dy});
    }
  }
  return tiles.sort((a,b)=>a.distance-b.distance).map(({x,y,z})=>({x,y,z}));
}

export class NearbyImagery {
  constructor({compact = compactMap, flat = false, delay = 700} = {}) {
    this.compact = compact;
    this.flat = flat;
    this.delay = delay;
  }

  cancel() {
    clearTimeout(this.timer);
    this.controller?.abort();
    this.controller = null;
    this.provider = null;
  }

  update(point, level, sources, split = false) {
    if (!point || !point.every(Number.isFinite) || !Number.isFinite(level)) return this.cancel();
    const source = sourceAt(sources,point,level,this.flat);
    if (!source) return this.cancel();
    const {provider, bounds} = source;
    // Globe levels here assume 512 px CTX. A 256 px regional source
    // needs the next finer geographic level for the same ground sample.
    const z = Math.min(sourceLevel(level,provider,this.flat),provider.maximumLevel);
    if (!Number.isInteger(z) || z < 5) return this.cancel();
    const compact = this.compact || split;
    const span = 180 / 2**z;
    const key = [z,Math.floor(wrap(point[0]+180,360)/span),Math.floor((90-point[1])/span),compact].join('/');
    if (this.provider===provider && this.key===key) return;
    this.cancel();
    this.key=key;
    this.provider=provider;
    const {signal}=this.controller=new AbortController();
    this.timer=setTimeout(()=>{
      const tiles=nearbyTiles(point,z,{bounds,compact,flat:this.flat});
      // Keep speculative work out of the visible queue during a fly-to.
      // Feed at most two requests into the shared six-slot cache at a time.
      let failures=0;
      const next=async()=>{
        while (!signal.aborted && tiles.length && failures<4) {
          if (provider.prefetchBusy?.()) {
            await new Promise(resolve=>setTimeout(resolve,100));
            continue;
          }
          try {
            await provider.prefetch(tiles.shift(),signal);
            failures=0;
          } catch (error) {
            // Skip known source gaps. Stop speculating on repeated outages.
            if (!error?.permanent) failures++;
          }
        }
      };
      void next();
      if (!compact) void next();
    },this.delay);
  }
}
