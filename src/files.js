// Reads the packed models and pictures on phones and, for testing, in a browser.
import {Platform} from 'react-native';
import {Asset} from 'expo-asset';
import * as THREE from 'three';

const list = {
  court: require('../assets/court/court.bin'), batter: require('../assets/players/batter.bin'), bowler: require('../assets/players/bowler.bin'), umpire: require('../assets/players/umpire.bin'),
};
// Android finds packed files by name alone, without the extension, so no picture may share a name with a .bin file.
const pictures = {
  plaster: require('../assets/court/plaster.jpg'), brick: require('../assets/court/brick.jpg'), concrete: require('../assets/court/concrete.jpg'), grass: require('../assets/court/grass.jpg'), stone: require('../assets/court/stone.jpg'),
  batter: require('../assets/players/batter-skin.png'), bowler: require('../assets/players/bowler-skin.png'), umpire: require('../assets/players/umpire-skin.png'),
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

async function picture(source) {
  const asset = await local(source), t = new THREE.Texture();
  if (Platform.OS === 'web') {
    const image = new Image(); image.src = asset.uri; await image.decode(); t.image = image;
  } else {
    // expo-gl decodes the file itself when it is handed over as raw data.
    t.image = {data: {localUri: asset.localUri}, width: asset.width, height: asset.height}; t.isDataTexture = true;
  }
  t.flipY = false; t.unpackAlignment = 1; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

export async function loadAll(progress) {
  const total = Object.keys(list).length + Object.keys(pictures).length; let n = 0;
  const each = (source, read) => Promise.all(Object.entries(source).map(async ([k, v]) => { const out = await read(v); progress(++n / total); return [k, out]; })).then(Object.fromEntries);
  const [data, maps] = await Promise.all([each(list, bytes), each(pictures, picture)]);
  return {data, maps};
}
