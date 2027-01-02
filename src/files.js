// Reads the packed models and pictures on phones and, for testing, in a browser.
import {Platform} from 'react-native';
import {Asset} from 'expo-asset';
import * as THREE from 'three';

const list = {
  court: require('../assets/court/court.bin'), batter: require('../assets/players/batter.bin'), bowler: require('../assets/players/bowler.bin'), umpire: require('../assets/players/umpire.bin'),
};
// Android finds packed files by name alone, without the extension, so no picture may share a name with a .bin file.
const pictures = {
  plaster: require('../assets/court/plaster.jpg'), brick: require('../assets/court/brick.jpg'), concrete: require('../assets/court/concrete.jpg'), grass: require('../assets/court/grass.jpg'), stone: require('../assets/court/stone.jpg'), mat: require('../assets/court/mat.jpg'),
  plasterRelief: require('../assets/court/plaster-relief.jpg'), brickRelief: require('../assets/court/brick-relief.jpg'), concreteRelief: require('../assets/court/concrete-relief.jpg'), grassRelief: require('../assets/court/grass-relief.jpg'), stoneRelief: require('../assets/court/stone-relief.jpg'), matRelief: require('../assets/court/mat-relief.jpg'),
  floor: require('../assets/court/floor.jpg'), floorSky: require('../assets/court/floor-sky.jpg'), ground: require('../assets/court/ground.jpg'), groundSky: require('../assets/court/ground-sky.jpg'), courtSky: require('../assets/court/court-sky.jpg'), cloud: require('../assets/court/cloud.jpg'), leaf: require('../assets/court/leaf.png'), heaven: require('../assets/court/heaven.jpg'),
  batter: require('../assets/players/batter-skin.jpg'), bowler: require('../assets/players/bowler-skin.jpg'), umpire: require('../assets/players/umpire-skin.jpg'), batterRelief: require('../assets/players/batter-relief.jpg'), bowlerRelief: require('../assets/players/bowler-relief.jpg'), umpireRelief: require('../assets/players/umpire-relief.jpg'),
  ball: require('../assets/gear/ball.jpg'), ballRelief: require('../assets/gear/ball-relief.jpg'), willow: require('../assets/gear/willow.jpg'), sticker: require('../assets/gear/sticker.jpg'),
};
export const info = {court: require('../assets/court/court.json'), batter: require('../assets/players/batter.json'), bowler: require('../assets/players/bowler.json'), umpire: require('../assets/players/umpire.json')};

// In an installed Android app a picture starts as a resource name. expo-gl needs a real file, so have it copied out.
async function local(source) {
  const asset = Asset.fromModule(source);
  if (Platform.OS === 'android' && asset.localUri && !asset.localUri.startsWith('file://')) asset.downloaded = false;
  return asset.downloadAsync();
}

async function bytes(source) {
  const asset = await local(source);
  if (Platform.OS === 'web') return (await fetch(asset.uri)).arrayBuffer();
  const {File} = require('expo-file-system'), data = await new File(asset.localUri).bytes();
  return data.buffer.byteLength === data.byteLength ? data.buffer : data.slice().buffer;
}

const DETAIL = [...['plaster', 'brick', 'concrete', 'grass', 'stone', 'mat'].flatMap(k => [k, k + 'Relief']), 'batterRelief', 'bowlerRelief', 'umpireRelief', 'ballRelief', 'sticker', 'floorSky', 'groundSky', 'courtSky', 'cloud', 'heaven'];       // slopes and shares, not colours, so they are plain numbers
async function picture(source, name) {
  const asset = await local(source), t = new THREE.Texture();
  if (Platform.OS === 'web') {
    const image = new Image(); image.src = asset.uri; await image.decode(); t.image = image;
  } else {
    // expo-gl decodes the file itself when it is handed over as raw data.
    t.image = {data: {localUri: asset.localUri}, width: asset.width, height: asset.height}; t.isDataTexture = true;
  }
  t.flipY = false; t.unpackAlignment = 1; t.colorSpace = DETAIL.includes(name) ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

let loaded = null;       // kept, so a change of graphics quality doesn't read everything again
export function loadAll(progress) { return loaded ??= read(progress).catch(e => { loaded = null; throw e; }); }
async function read(progress) {
  const total = Object.keys(list).length + Object.keys(pictures).length; let n = 0;
  const each = (source, load) => Promise.all(Object.entries(source).map(async ([k, v]) => { const out = await load(v, k); progress(++n / total); return [k, out]; })).then(Object.fromEntries);
  const [data, maps] = await Promise.all([each(list, bytes), each(pictures, picture)]);
  return {data, maps};
}
