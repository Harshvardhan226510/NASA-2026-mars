const clamp=x=>Math.max(0,Math.min(1,x)),mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
export const SKY_FACES=['positiveX','negativeX','positiveY','negativeY','positiveZ','negativeZ'];
export function cubeDirection(face,u,v){
 let p;switch(face){case 'positiveX':p=[1,-v,-u];break;case 'negativeX':p=[-1,-v,u];break;case 'positiveY':p=[u,1,v];break;case 'negativeY':p=[u,-1,-v];break;case 'positiveZ':p=[u,-v,1];break;case 'negativeZ':p=[-u,-v,-1];}
 if(!p)throw Error('Unknown sky face');const n=Math.hypot(...p);return p.map(x=>x/n);
}
export function skyPhase(elevation){return {day:clamp((elevation+10)/18),stars:clamp((-elevation-6)/10),twilight:clamp(1-Math.abs(elevation)/14)};}
// Illustrative scattering in Mars' dusty atmosphere. Evaluate in direction
// space, including across cube seams. Dawn and dusk have a cooler solar halo.
export function skyColor(altitude,sunDot,elevation,direction=[0,0,1]){
 const phase=skyPhase(elevation), height=clamp(altitude), edge=Math.exp(-height*5);
 const offset=Math.max(0,1-sunDot), forward=Math.exp(-offset*4);
 const daylight=mix([139,82,55],[245,189,137],Math.exp(-height*1.85));
 const dusk=mix([43,37,62],[222,117,74],edge);
 const band=Math.exp(-Math.abs(direction[0]*.5+direction[1]*.8-direction[2]*.33)*15);
 const night=mix([4,7,17],[45,30,37],edge**2);
 let color=mix(night.map((v,i)=>v+band*[7,9,15][i]*(1-edge)),daylight,phase.day);
 color=mix(color,dusk,phase.twilight*.76);
 color=mix(color,[255,223,172],forward*phase.day*.53);
 color=mix(color,[112,174,224],Math.exp(-offset*32)*phase.twilight*.96);
 color=mix(color,[255,242,202],Math.exp(-offset*620)*clamp((elevation+4)/8)*.88);
 return color.map(v=>Math.round(v));
}
export function skyStars(count=700){let seed=194015;const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};return Array.from({length:count},()=>{const z=rand()*2-1,a=rand()*2*Math.PI,r=Math.sqrt(1-z*z);return {direction:[r*Math.cos(a),r*Math.sin(a),z],brightness:.35+.65*rand()};});}
