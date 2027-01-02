// Writes the corners of a Rocketbox figure for tools/fit_players.py.   node tools/read_fbx.mjs <folder with the .fbx files>
import fs from 'node:fs';
import * as THREE from 'three';
import {FBXLoader} from 'three/examples/jsm/loaders/FBXLoader.js';
globalThis.window = globalThis; globalThis.document = {createElementNS: () => ({addEventListener() {}, removeEventListener() {}})};       // the loader asks for pictures, which aren't needed here
const dir = process.argv[2];
for (const i of [1, 2, 3]) {
  const raw = fs.readFileSync(`${dir}/Sports_Male_0${i}.fbx`), root = new FBXLoader().parse(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length), ''); root.updateMatrixWorld(true);
  root.traverse(o => {
    if (!o.isSkinnedMesh) return; const g = o.geometry, n = g.attributes.position.count, v = new THREE.Vector3(), turn = new THREE.Matrix3().getNormalMatrix(o.matrixWorld), rows = new Float32Array(n * 17);
    for (let k = 0; k < n; k++) {
      const row = k * 17; v.fromBufferAttribute(g.attributes.position, k).applyMatrix4(o.matrixWorld).multiplyScalar(.01).toArray(rows, row); v.fromBufferAttribute(g.attributes.normal, k).applyMatrix3(turn).normalize().toArray(rows, row + 3);
      rows[row + 6] = g.attributes.uv.getX(k); rows[row + 7] = 1 - g.attributes.uv.getY(k); for (let c = 0; c < 4; c++) { rows[row + 8 + c] = g.attributes.skinIndex.getComponent(k, c); rows[row + 12 + c] = g.attributes.skinWeight.getComponent(k, c); }
    }
    for (const {start, count, materialIndex} of g.groups) for (let k = start; k < start + count; k++) rows[k * 17 + 16] = materialIndex;
    fs.writeFileSync(`${dir}/man${i}.raw`, rows); fs.writeFileSync(`${dir}/man${i}.json`, JSON.stringify(o.skeleton.bones.map(b => [b.name, b.getWorldPosition(v).multiplyScalar(.01).toArray()])));
  });
}
