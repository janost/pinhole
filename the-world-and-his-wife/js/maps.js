// Fetches the satellite maps and lays them on cubes. Small ones first, so that there is something to see at once, then better ones, then, if somebody goes close, the best.
import { packFS, screenVS } from './shaders.js';
export function makeMaps({ gl, program, texture }, later) {
  const pack = program(screenVS, packFS, 'pack'), fbo = gl.createFramebuffer(), maps = {}, grey = [gl.R8, gl.RED], colour = [gl.RGBA8, gl.RGBA];
  const image = async name => createImageBitmap(await (await fetch(`maps/${name}.webp`)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const flat = (bmp, [inner, outer]) => { const t = texture(1, 1, { filter: gl.NEAREST }); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, inner, outer, gl.UNSIGNED_BYTE, bmp); return t; };
  const cube = (n, inner, outer = gl.RGBA) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_CUBE_MAP, t); for (let i = 0; i < 6; i++) gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, 0, inner, n, n, 0, outer, gl.UNSIGNED_BYTE, null); gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR); const ani = gl.getExtension('EXT_texture_filter_anisotropic'); if (ani) gl.texParameterf(gl.TEXTURE_CUBE_MAP, ani.TEXTURE_MAX_ANISOTROPY_EXT, 4); return t; };
  const level = n => { gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); return texture(n * 3, n * 2, { inner: gl.R8, outer: gl.RED, filter: gl.NEAREST, data: new Uint8Array(n * n * 6).fill(128) }); }; // no relief
  const swap = (k, t) => { if (maps[k]) gl.deleteTexture(maps[k]); maps[k] = t; };
  // Puts up to four sheets of faces into the channels of one cube, one face per frame
  async function lay(key, kind, names, inner = gl.RGBA8) {
    const pics = await Promise.all(names.map(k => k ? image(k) : null)), n = pics[0].height / 2, tex = [];
    for (let i = 0; i < pics.length; i++) { await later(); tex.push(pics[i] ? flat(pics[i], kind || i ? grey : colour) : level(n)); pics[i]?.close(); }
    const t = cube(n, inner, inner === gl.RG8 ? gl.RG : gl.RGBA);
    for (let i = 0; i < 6; i++) { await later(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, t, 0); gl.viewport(0, 0, n, n); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); const v = { uFace: i, uN: n, uKind: kind }; 'ABCD'.split('').forEach((c, q) => { if (tex[q]) v['u' + c] = tex[q]; }); pack.use(v); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    await later(); gl.bindTexture(gl.TEXTURE_CUBE_MAP, t); gl.generateMipmap(gl.TEXTURE_CUBE_MAP); tex.forEach(x => x && gl.deleteTexture(x)); swap(key, t);
  }
  const even = (key, inner, outer, data) => { const t = cube(1, inner, outer); for (let i = 0; i < 6; i++) gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, 0, inner, 1, 1, 0, outer, gl.UNSIGNED_BYTE, new Uint8Array(data)); gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR); swap(key, t); };
  maps.first = async () => {
    even('rough', gl.RG8, gl.RG, [128, 128, 0, 0]); even('milky', gl.RGBA8, gl.RGBA, [0, 0, 0, 255]);
    await Promise.all([lay('land', 0, ['earth-s', 'water-s']), lay('more', 1, ['lights-s', 'clouds-s', null, null]), lay('moon', 0, ['moon-s', 'moon-s'])]);
  };
  maps.second = async () => { await lay('land', 0, ['earth', 'water']); await lay('milky', 0, ['sky', 'sky']); await lay('moon', 0, ['moon', 'moon']); await lay('more', 1, ['lights', 'clouds', 'earth-e', 'earth-n']); await lay('rough', 2, ['moon-e', 'moon-n'], gl.RG8); };
  // for whoever goes very close: the ground of both at twice the size, straight onto the cube
  maps.best = async () => {
    maps.best = null; if (gl.getParameter(gl.MAX_CUBE_MAP_TEXTURE_SIZE) < 2048) return; const water = flat(await image('water'), grey);
    for (const [key, name] of [['land', 'earth'], ['moon', 'moon']]) { const n = 2048, t = cube(n, gl.RGBA8); for (let i = 0; i < 6; i++) { const pic = await image(`${name}-${i}`); await later(); const a = flat(pic, colour); pic.close(); await later(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, t, 0); gl.viewport(0, 0, n, n); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); pack.use({ uFace: i, uN: n, uKind: 3, uA: a, uB: water }); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.deleteTexture(a); }
      await later(); gl.bindTexture(gl.TEXTURE_CUBE_MAP, t); gl.generateMipmap(gl.TEXTURE_CUBE_MAP); swap(key, t); }
    gl.deleteTexture(water);
  };
  maps.pack = pack;
  return maps;
}
