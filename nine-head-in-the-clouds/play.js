'use strict';
// Input, the drover's own ideas when nobody is driving, and the clock.
Object.assign(App, { mist: 0, lamps: 0, mill: 0, millV: .4, mirror: 1, fade: 1, idle: 0, auto: false, wp: 0, nextRope: 16, wet: 1, bloom: 0, flash: 0 });

App.strike = function (c) {
  const wasLow = c.water < .12; c.rainT = wasLow ? 3 : 12; c.flash = 1.7; c.spook = .8; c.mood = 'walk'; c.moodT = 25; c.moo = 1; Drover.hopHat(.55);
  const [x, z] = c.toWorld(rnd(-.25, .2), rnd(-.1, .1)), g = World.heightAt(x, z), e = [x + rnd(-.12, .12), 0, z + rnd(-.12, .12)]; e[1] = World.heightAt(e[0], e[2]); Drover.bolt([x, c.y + .60 * c.scale, z], e); if (App.sound) App.sound.strike(c);
};

const WAY = [[4.8, 1.6], [4.3, 3.9], [.9, 5.0], [0, 1.4], [-3.7, 4.1], [-4.6, 1.1], [-1.4, -.4], [-2.5, -4.3], [1.3, -4.1], [1.6, -.4]]; // out over dry land, back across the lake to drink
function autopilot(dt) {
  const w = WAY[App.wp % WAY.length], dx = Herd.cx - w[0], dz = Herd.cz - w[1], d = Math.hypot(dx, dz); if (d < 1.2) App.wp++; Herd.goal = w;
  // walk behind the string, weaving from flank to flank
  let back = 1.0; for (const c of Herd.alive()) back = Math.max(back, ((c.x - Herd.cx) * dx + (c.z - Herd.cz) * dz) / (d || 1)); const s = Math.sin(App.t * .17) * 1.3, ux = dx / (d || 1), uz = dz / (d || 1); Drover.tx = Herd.cx + ux * (back + .62) - uz * s; Drover.tz = Herd.cz + uz * (back + .62) + ux * s;
  App.nextRope -= dt; if (App.nextRope < 0) { // rain is better spent on dry ground
    const q = c => Math.hypot(c.x - Drover.x, c.z - Drover.z) + (World.waterAt(c.x, c.z) > .05 ? 4 : 0) - (Math.hypot(c.x - World.town[0], c.z - World.town[1]) < .9 ? 6 : 0); const c = Herd.alive().filter(c => c.water > .3 && c.scale > .45 && c.rainT <= 0).sort((a, b) => q(a) - q(b))[0]; App.dry = (App.dry || 0) + 1; if (c && (World.waterAt(c.x, c.z) < .05 || App.dry > 5) && Drover.throwAt(c)) { App.nextRope = rnd(11, 20); App.dry = 0; } else App.nextRope = 4; }
}

App.tick = function (dt) {
  App.t += dt; if (!App.freeze) App.day = (App.day + dt / DAY) % 1; lighting(); App.idle += dt; App.auto = App.idle > 14;
  Herd.goal = null; if (App.auto && App.t > 15) autopilot(dt);
  Drover.step(dt, App.t, App.auto ? .17 : .58); Herd.think(dt, App.t, Drover, L.sunny);
  let h = 0; for (const e of Herd.events) { if (e.type === 'hoof') { Drover.hoof(e); if (h < 8) { hoofU.set([e.x, e.z, .085 * (e.k + .25), -.16 * e.k], h * 4); h++; } } if (App.sound) App.sound.event(e); if (App.onEvent) App.onEvent(e); } Herd.events.length = 0;
  let wetTown = 0; for (const c of Herd.cows) if (c.rain > .2 && Math.hypot(c.x - World.town[0], c.z - World.town[1]) < 1.0) wetTown = 1; if (wetTown && !App.wetTown && App.onTown) App.onTown(); App.wetTown = wetTown;
  App.millV += ((wetTown ? 5 : .5) - App.millV) * dt * .4; App.mill += App.millV * dt; App.lamps = Math.max(smooth(2, -3, L.el), wetTown * .8); App.mist = clamp(App.wet, 0, 1) * (smooth(-6, 2, L.el) * smooth(14, 3, L.el) * (App.day > .5 ? 1.6 : .35)); App.mirror = clamp(App.wet * 1.4, 0, 1);
  camera(dt); render(dt);
};
