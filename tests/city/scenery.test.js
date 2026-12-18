// Scenery outside the wall stays outside: hills, farm fields, hedges, barns, silos and hay never poke into the
// city (a car once "went into" a hill and a brown field). Uses High graphics, where the farms are built.
const page = require("./_page");
module.exports = {
  page: page("high"), reset: page.reset,
  tests: [
    {
      name: "hills, farm fields (with their hedges) and farm buildings are all outside the city wall",
      run: p => p.evaluate(() => {
        const M = window.MetroCity, W = M.W, THREE = M.MC.THREE, fail = [], L = W.LIMIT;
        const RX = /^batch:(hill|field|barn|silo|hay)/;
        const v = new THREE.Vector3(), m = new THREE.Matrix4(), mi = new THREE.Matrix4();
        let meshes = 0, verts = 0;
        M.scene.updateMatrixWorld(true);
        M.scene.traverse(o => {
          if (!o.isMesh || !RX.test(o.name)) return;
          meshes++;
          const pos = o.geometry.attributes.position, n = o.isInstancedMesh ? o.count : 1;
          let bad = 0, ex = null;
          for (let k = 0; k < n; k++) {
            m.copy(o.matrixWorld); if (o.isInstancedMesh) { o.getMatrixAt(k, mi); m.multiply(mi); }
            for (let i = 0; i < pos.count; i++) {
              v.fromBufferAttribute(pos, i).applyMatrix4(m); verts++;
              if (Math.abs(v.x) < L && v.z > -L && v.z < W.SEA_LIMIT && v.y > W.ground(v.x, v.z) + 0.2) { bad++; ex = ex || v.clone(); }
            }
          }
          if (bad) fail.push(`${o.name}: ${bad} points inside the city, e.g. ${ex.x.toFixed(1)}, ${ex.y.toFixed(1)}, ${ex.z.toFixed(1)}`);
        });
        if (!meshes) fail.push("found no hill or farm meshes: the test is not testing");
        return { fail, info: `${meshes} meshes, ${verts} points` };
      }),
    },
    {
      name: "parked planes don't touch any building",
      run: p => p.evaluate(() => {
        const M = window.MetroCity, W = M.W, THREE = M.MC.THREE, fail = [];
        const v = new THREE.Vector3();
        for (const g of M.MC.planes.parked) {
          g.updateMatrixWorld(true);
          const hits = new Set();
          g.traverse(o => {
            if (!o.isMesh) return;
            const pos = o.geometry.attributes.position;
            for (let i = 0; i < pos.count; i++) {
              v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
              for (const s of W.solids) if (Math.abs(v.x - s.x) < s.w / 2 && Math.abs(v.z - s.z) < s.d / 2 && v.y > s.y0 && v.y < s.y0 + s.h) hits.add(s.tag);
            }
          });
          if (hits.size) fail.push(`parked plane at ${g.position.x.toFixed(0)},${g.position.z.toFixed(0)} touches ${[...hits].join(", ")}`);
        }
        return { fail, info: `${M.MC.planes.parked.length} parked planes` };
      }),
    },
  ],
};
