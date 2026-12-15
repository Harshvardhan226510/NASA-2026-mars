import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as wait} from 'node:timers/promises';
import {NearbyImagery,globeLevel,nearbyTiles,sourceAt} from '../src/nearby-imagery.js';
import {geographicBounds,overlaps} from '../src/planet-grid.js';
import {stableGlobeDetail} from '../src/globe-loading.js';

test('wide views retain terrain siblings and scale the preload window to the device',()=>{
 const globe={};
 stableGlobeDetail({scene:{globe}},{compatible:true});
 assert.equal(globe.tileCacheSize,384);
 assert.equal(globe.preloadSiblings,true);
 assert.equal(globe.maximumScreenSpaceError,1.15);
 assert.equal(globeLevel(10,1920),12);
 assert.equal(globeLevel(80,1920),9);
 const terrain={getLevelMaximumGeometricError:z=>20677/2**z};
 assert.equal(globeLevel(80,1920,terrain,0.6),10);
 for(const [flat,compact,total] of [[false,false,121],[true,false,165],[false,true,49],[true,true,77]]){
  const tiles=nearbyTiles([0,0],12,{flat,compact});
  assert.deepEqual(tiles[0],{x:4096,y:2048,z:12});
  assert.equal(tiles.length,total);
  assert.equal(new Set(tiles.map(t=>JSON.stringify(t))).size,total);
 }
});

test('edge tiles wrap at the date line and stop at the poles and source footprint',()=>{
 const edge=nearbyTiles([180,0],12);
 assert.deepEqual(edge,nearbyTiles([-180,0],12));
 assert.ok(edge.some(t=>t.x===8191));
 const bounds=[77.30,18.49,77.31,18.50];
 const local=nearbyTiles([77.305,18.495],13,{bounds});
 assert.ok(local.length>0 && local.length<121);
 assert.ok(local.every(({x,y,z})=>overlaps(geographicBounds(x,y,z),bounds)));
 for(const lat of [-88,88]){
  const tiles=nearbyTiles([0,lat],8);
  assert.ok(tiles.length>0&&tiles.length<121);
  assert.ok(tiles.every(({x,y,z})=>overlaps(geographicBounds(x,y,z),[-180,-88,180,88])));
 }
});

test('the active local package wins inside its bounds and source levels stay bounded',async()=>{
 const calls=[];
 const local={bounds:[77,18,78,19],provider:{maximumLevel:10,tileWidth:256,prefetch:t=>calls.push(t)}};
 const other={min:8,provider:{maximumLevel:12}};
 assert.equal(sourceAt([local,other],[77.3,18.4],11),local);
 assert.equal(sourceAt([local,other],[0,0],9),other);
 assert.equal(sourceAt([local],[0,0],11),undefined);
 assert.equal(sourceAt([other],[0,0],7),undefined);
 const buffer=new NearbyImagery({compact:false,delay:0});
 buffer.update([77.3,18.4],15,[local]);
 await wait(10);
 assert.ok(calls.length && calls.every(t=>t.z===10));
 const count=calls.length;
 buffer.update([77.3,18.4],16,[local]);
 await wait(10);
 assert.equal(calls.length,count);
 buffer.cancel();
});

test('foreground work wins, and a camera or provider change cancels the old window',async()=>{
 let busy=true;
 const pending=[];
 const provider={maximumLevel:12,prefetchBusy:()=>busy,prefetch:(tile,signal)=>new Promise(resolve=>pending.push({tile,signal,resolve}))};
 const buffer=new NearbyImagery({compact:false,delay:0});
 buffer.update([0,0],12,[{provider}]);
 await wait(10);
 assert.equal(pending.length,0);
 busy=false;
 buffer.update([1,0],12,[{provider}]);
 await wait(10);
 assert.equal(pending.length,2);
 buffer.update([1,0],12,[{provider:{...provider}}],true);
 assert.ok(pending.every(p=>p.signal.aborted));
 pending.forEach(p=>p.resolve());
 await wait(10);
 assert.equal(pending.length,3);
 buffer.update(null,12,[]);
 assert.ok(pending[2].signal.aborted);
 pending[2].resolve();
});

test('a one-tile pan shares most of the window and an outage stops speculation',async()=>{
 const before=new Set(nearbyTiles([0,0],12).map(t=>JSON.stringify(t)));
 const after=nearbyTiles([180/4096,0],12);
 assert.equal(after.filter(t=>before.has(JSON.stringify(t))).length,110);
 let calls=0;
 const provider={maximumLevel:12,prefetch(){calls++;throw Error('Source offline');}};
 const buffer=new NearbyImagery({compact:false,delay:0});
 buffer.update([0,0],12,[{provider}]);
 await wait(10);
 assert.equal(calls,4);
 buffer.cancel();
});
