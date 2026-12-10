/* JPL approximate planetary elements (J2000.0), adapted for visual ephemeris.
 * Source: NASA/JPL Solar System Dynamics — Keplerian Elements for Approximate Positions of the Major Planets.
 * Display radii and distances are intentionally compressed for legibility; orbital geometry is solved from the elements.
 */
export const PLANETS = [
  {id:"mercury",a:.38709927,e:.20563593,I:7.00497902,L:252.25032350,varpi:77.45779628,node:48.33076593,period:87.9691,spin:58.646,tilt:0.034},
  {id:"venus",a:.72333566,e:.00677672,I:3.39467605,L:181.97909950,varpi:131.60246718,node:76.67984255,period:224.701,spin:-243.025,tilt:177.36},
  {id:"earth",a:1.00000261,e:.01671123,I:-.00001531,L:100.46457166,varpi:102.93768193,node:0,period:365.256,spin:.99726968,tilt:23.439},
  {id:"mars",a:1.52371034,e:.09339410,I:1.84969142,L:-4.55343205,varpi:-23.94362959,node:49.55953891,period:686.980,spin:1.025957,tilt:25.19},
  {id:"jupiter",a:5.20288700,e:.04838624,I:1.30439695,L:34.39644051,varpi:14.72847983,node:100.47390909,period:4332.589,spin:.41354,tilt:3.13},
  {id:"saturn",a:9.53667594,e:.05386179,I:2.48599187,L:49.95424423,varpi:92.59887831,node:113.66242448,period:10759.22,spin:.44401,tilt:26.73},
  {id:"uranus",a:19.18916464,e:.04725744,I:.77263783,L:313.23810451,varpi:170.95427630,node:74.01692503,period:30688.5,spin:-.71833,tilt:97.77},
  {id:"neptune",a:30.06992276,e:.00859048,I:1.77004347,L:-55.12002969,varpi:44.96476227,node:131.78422574,period:60182,spin:.67125,tilt:28.32}
];
const rad=d=>d*Math.PI/180;
function solveKepler(M,e){
  let E=M;
  for(let i=0;i<9;i++) E-=(E-e*Math.sin(E)-M)/(1-e*Math.cos(E));
  return E;
}
export function positionAt(body,jd){
  const d=PLANETS.find(p=>p.id===body);
  if(!d)return {x:0,y:0,z:0};
  const T=(jd-2451545)/36525;
  const L=rad(d.L), peri=rad(d.varpi), node=rad(d.node), inc=rad(d.I);
  const M=((L-peri)%(Math.PI*2)+Math.PI*2)%(Math.PI*2);
  const E=solveKepler(M,d.e);
  const x=d.a*(Math.cos(E)-d.e), y=d.a*Math.sqrt(1-d.e*d.e)*Math.sin(E);
  const w=peri-node, cw=Math.cos(w), sw=Math.sin(w), cn=Math.cos(node), sn=Math.sin(node), ci=Math.cos(inc), si=Math.sin(inc);
  const X=(cw*x-sw*y)*cn+(-sw*x-cw*y)*ci*sn;
  const Y=(cw*x-sw*y)*sn+(-sw*x-cw*y)*ci*-cn;
  const Z=(sw*x+cw*y)*si;
  const scale=4.8+5.05*Math.log1p(d.a);
  return {x:X*scale,y:Z*scale,z:-Y*scale};
}
export function julianDate(date){return date.getTime()/86400000+2440587.5;}
export function displayOrbit(body,steps=180){
  const d=PLANETS.find(p=>p.id===body); if(!d)return [];
  const pts=[],peri=rad(d.varpi),node=rad(d.node),inc=rad(d.I),w=peri-node;
  const cw=Math.cos(w),sw=Math.sin(w),cn=Math.cos(node),sn=Math.sin(node),ci=Math.cos(inc),si=Math.sin(inc);
  const scale=4.8+5.05*Math.log1p(d.a);
  for(let i=0;i<=steps;i++){
    const E=i/steps*Math.PI*2,x=d.a*(Math.cos(E)-d.e),y=d.a*Math.sqrt(1-d.e*d.e)*Math.sin(E);
    const X=(cw*x-sw*y)*cn+(-sw*x-cw*y)*ci*sn;
    const Y=(cw*x-sw*y)*sn+(-sw*x-cw*y)*ci*-cn;
    const Z=(sw*x+cw*y)*si;
    pts.push({x:X*scale,y:Z*scale,z:-Y*scale});
  }
  return pts;
}
export const TEXTURES={
  sun:"2k_sun.jpg",mercury:"2k_mercury.jpg",venus:"2k_venus_surface.jpg",
  earth:"2k_earth_daymap.jpg",mars:"2k_mars.jpg",jupiter:"2k_jupiter.jpg",
  saturn:"2k_saturn.jpg",uranus:"2k_uranus.jpg",neptune:"2k_neptune.jpg"
};
export const TEXTURE_BASE="https://www.solarsystemscope.com/textures/download/";
