/**
 * Applies all patches to 641-bd88526d8151c633.js.
 * Always starts from 641-depatched.js (the clean original crawled base).
 *
 * Fixes:
 *   1. V component missing }) — crawl-time omission in original file
 *   2. GW hole-glow component injection
 *   3. GW component added to scene JSX
 *
 * Usage: node fix_glow.js
 */
const fs   = require('fs');
const path = require('path');
const BASE  = path.join(__dirname, '641-depatched.js');
const CHUNK = path.join(
  __dirname,
  'www.withdiode.com/_next/static/chunks/641-bd88526d8151c633.js'
);

if (!fs.existsSync(BASE)) {
  console.error('641-depatched.js not found — cannot proceed');
  process.exit(1);
}

let src = fs.readFileSync(BASE, 'utf8');

// ─── anchors ────────────────────────────────────────────────────────────────
const H_DECL     = ',H=(0,c.Pi)(function(t){var e=t.simulator,n=(0,_.g)(400)';
const H_DBG_OLD  = 'var e=t.simulator,n=(0,_.g)(400)';
const H_DBG_NEW  = 'var e=t.simulator;console.log("[H] rendering, GW=",typeof GW);var n=(0,_.g)(400)';
const SCENE_ORIG = '(0,r.jsx)(A,{})]})]}),(0,r.jsx)(L,';
const SCENE_NEW  = '(0,r.jsx)(A,{}),(0,r.jsx)(GW,{})]})]}),(0,r.jsx)(L,';

// Verify base has the expected structure
if (!src.includes(H_DECL)) {
  console.error('FATAL: H_DECL not found in base file');
  process.exit(1);
}
if (!src.includes(SCENE_ORIG)) {
  console.error('FATAL: scene anchor not found in base file');
  process.exit(1);
}

// ─── fix 1: V component missing }) ─────────────────────────────────────────
// In the crawled file, the closing }) for V=(0,c.Pi)(function(t){...}) is missing
// before ,H=. The Fragment close ) is the last char before ,H=.
const hPos = src.indexOf(H_DECL);
if (src[hPos - 1] === ')') {
  src = src.slice(0, hPos) + '})' + src.slice(hPos);
  console.log('[1] V closing }) inserted at', hPos);
} else {
  console.log('[1] V closing: unexpected state at hPos-1:', JSON.stringify(src[hPos-1]));
}

// ─── fix 2: GW IIFE ─────────────────────────────────────────────────────────
const GW_IIFE = `,GW=(function(){"gwv3";
  var GW_PINS=(function(){
    var mg=0.254,bw=16.510000000008244,bh=0.84973808070585,bd=5.716748200810333,ps=[];
    function rail(row,pfx){
      var sx=0.054*bw-bw/2,sz=0.027*bw-bd/2+row*mg;
      for(var t=0;t<50;t++){var g=Math.floor(t/5)*mg;ps.push({name:pfx+"."+(t+1),group:pfx,x:sx+t*mg+g,y:bh,z:sz});}
    }
    function main(row,pfx){
      var grp=["A","B","C","D","E"].indexOf(pfx)>=0?"ABCDE":"FGHIJ";
      var sx=0.054*bw-2*mg-bw/2,sz=0.027*bw-bd/2+row*mg;
      for(var t=0;t<63;t++)ps.push({name:pfx+"."+(t+1),group:grp+"."+(t+1),x:sx+t*mg,y:bh,z:sz});
    }
    rail(0,"negative.a");rail(1,"positive.a");
    main(4,"J");main(5,"I");main(6,"H");main(7,"G");main(8,"F");
    main(11,"E");main(12,"D");main(13,"C");main(14,"B");main(15,"A");
    rail(18,"negative.b");rail(19,"positive.b");
    return ps;
  })();
  var GW_MATS={};
  window.GW_MATS=GW_MATS;
  window.GW_PINS=GW_PINS;
  window.setHoleGlow=function(name,color,intensity){
    var m=GW_MATS[name];
    if(m){m.emissive.set(color||"#00aaff");m.emissiveIntensity=intensity===undefined?1.5:intensity;}
  };
  window.clearHoleGlow=function(name){
    var m=GW_MATS[name];
    if(m){m.emissive.set("#003366");m.emissiveIntensity=0.08;}
  };
  window.clearAllHoleGlow=function(){GW_PINS.forEach(function(p){window.clearHoleGlow(p.name);});};
  window.setGroupGlow=function(grp,color,intensity){
    GW_PINS.filter(function(p){return p.group===grp;}).forEach(function(p){window.setHoleGlow(p.name,color,intensity);});
  };
  return function GW_Component(){
    console.log("[GW] GW_Component called");
    try{
      var sim=z();
      console.log("[GW] sim ok, parts:",sim.circuit.parts.length);
      var bb=sim.circuit.parts.find(function(p){return p.type==="breadboard";});
      if(!bb){console.log("[GW] no breadboard found, types:",sim.circuit.parts.map(function(p){return p.type;}));return null;}
      console.log("[GW] bb pos:",bb.position.x,bb.position.y,bb.position.z,"rot:",bb.rotation);
      var el=(0,r.jsx)("group",{
        position:[bb.position.x,bb.position.y,bb.position.z],
        "rotation-y":bb.rotation,
        children:GW_PINS.map(function(p){
          return(0,r.jsxs)("mesh",{
            ref:function(mesh){if(mesh){GW_MATS[p.name]=mesh.material;}},
            position:[p.x,p.y+0.012,p.z],
            rotation:[-Math.PI/2,0,0],
            renderOrder:10,
            children:[
              (0,r.jsx)("circleGeometry",{args:[0.05,8]}),
              (0,r.jsx)("meshStandardMaterial",{
                color:"#001133",
                emissive:"#003366",
                emissiveIntensity:0.08,
                transparent:true,
                opacity:0.85,
                depthTest:false,
                depthWrite:false
              })
            ]
          },p.name);
        })
      });
      console.log("[GW] rendered",GW_PINS.length,"pins");
      return el;
    }catch(err){console.error("[GW] ERROR:",err);}
    return null;
  };
})()`;

// Insert GW IIFE before ,H=  (src was updated by fix 1, so H_DECL position shifted +2)
src = src.replace(H_DECL, GW_IIFE + H_DECL);
console.log('[2] GW injection present:', src.includes(',GW=(function(){"gwv3";'));

// ─── fix 2b: expose GW on window ─────────────────────────────────────────────
src = src.replace(GW_IIFE + H_DECL, GW_IIFE + ',__GW_DBG__=window.GW_FUNC=GW' + H_DECL);
console.log('[2b] GW exposed on window:', src.includes('window.GW_FUNC=GW'));

// ─── fix 2c: add debug log inside H ──────────────────────────────────────────
src = src.replace(H_DBG_OLD, H_DBG_NEW);
console.log('[2c] H debug log present:', src.includes('[H] rendering'));

// ─── fix 3: scene JSX ────────────────────────────────────────────────────────
src = src.replace(SCENE_ORIG, SCENE_NEW);
console.log('[3] scene patch present:', src.includes('(0,r.jsx)(GW,{})'));

// ─── write ───────────────────────────────────────────────────────────────────
fs.writeFileSync(CHUNK, src, 'utf8');
console.log('Done. File size:', src.length, 'bytes');
