'use strict';
/* Every per-frame value the shaders share. One std140 block of vec4s; names become #defines. */
const FRAME = [
  'camPos3 time1', 'sunDir3 sNow1', 'sunCol3 arc1', 'ambUp3 night1', 'ambDn3 exposure1',
  'fogTint3 fogDen1', 'lampPos3 lamp1', 'dcol3 dfade1', 'hcol3 cloudT1',
  'lot1 soil1 snow1 sand1', 'ice1 dune1 duneT1 bed1', 'canyon1 heat1 charr1 salt1', 'grassy1 season1 hills1 lavaY1',
  'seaY1 sea1 mirror1 wet1', 'clouds1 cloudDark1 cirrus1 aurora1', 'stars1 trail1 starRot1 starDead1',
  'androSize1 androTwist1 milky1 androGlow1', 'androDir3', 'giantDir3 giantR1', 'giantGlow1 nebula1 nebZoom1',
  'dwarfDir3 dwarf1', 'arcDecl1 sunDisc1 moon1', 'moonDir3 cloudShadow1', 'res2 px1 reflPass1',
  'camFwd3 tanY1', 'camRight3 tanX1', 'camUp3 camNear1', 'lotLit1 airGlow1 storm1 wreck1', 'ground3 caustic1', 'shadowBox1 shadowOn1 decay1',
];
const FRAME_INDEX = {};
const FRAME_GLSL = (() => {
  let defs = '', n = 0;
  for (const row of FRAME) {
    let c = 0;
    for (const f of row.split(' ')) {
      const size = +f.slice(-1), name = f.slice(0, -1);
      FRAME_INDEX[name] = [n * 4 + c, size];
      defs += `#define ${name} _F[${n}].${'xyzw'.slice(c, c + size)}\n`;
      c += size;
    }
    n++;
  }
  return `layout(std140) uniform Frame{mat4 viewProj;mat4 sunProj;vec4 _F[${n}];};\n${defs}`;
})();
const FRAME_FLOATS = 32 + FRAME.length * 4;
