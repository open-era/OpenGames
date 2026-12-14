import {
  bakeProceduralPbrMaterial,
  createHitFlashBinder,
  disposeObject3D,
  THREE,
  type GlbInstanceGroup,
  type HitFlashBinding,
} from '@engine/3d';

export interface InterceptorCraftRig {
  readonly group: THREE.Group;
  readonly flash: HitFlashBinding;
  readonly portNozzle: THREE.Vector3;
  readonly starboardNozzle: THREE.Vector3;
  setModel(model: GlbInstanceGroup): void;
  setBurnerGain(gain: number): void;
}

function extrudePart(
  pts: readonly (readonly [number, number])[],
  depth: number,
  bevelSize: number,
  bevelThickness: number
): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  const first = pts[0];
  if (first) {
    s.moveTo(first[0], first[1]);
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i];
      if (p) s.lineTo(p[0], p[1]);
    }
    s.closePath();
  }
  const geo = new THREE.ExtrudeGeometry(s, {
    depth, bevelEnabled: true, bevelSegments: 2, steps: 1, bevelSize, bevelThickness,
  });
  geo.center();
  return geo;
}

function lathePart(profile: readonly (readonly [number, number])[], segs = 16): THREE.LatheGeometry {
  return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segs);
}

function addMesh(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  pos: readonly [number, number, number],
  rot?: readonly [number, number, number],
  scale?: readonly [number, number, number],
  castShadow = true
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(pos[0], pos[1], pos[2]);
  if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
  if (scale) m.scale.set(scale[0], scale[1], scale[2]);
  m.castShadow = castShadow;
  m.receiveShadow = castShadow;
  parent.add(m);
  return m;
}

/** 18-part articulated beveled & normal-mapped aerospace interceptor craft (-Z nose, +Z twin vector thrusters). */
export function createInterceptorCraft3D(): InterceptorCraftRig {
  const group = new THREE.Group();
  group.name = 'player';
  group.userData['entityId'] = 'player';
  group.userData['isActor'] = true;

  const armorMat = bakeProceduralPbrMaterial('panel-armor', { colorHex: 0xdbe7f5, accentHex: 0x38bdf8, repeat: 2, seed: 101 });
  const trimMat = bakeProceduralPbrMaterial('panel-armor', { colorHex: 0x1e3a5f, accentHex: 0x38bdf8, repeat: 2, seed: 202 });
  const alloyMat = bakeProceduralPbrMaterial('brushed-alloy', { colorHex: 0x64748b, accentHex: 0xcbd5e1, repeat: 2, seed: 303 });
  const canopyMat = bakeProceduralPbrMaterial('energy-shield', { colorHex: 0x0ea5e9, accentHex: 0xe0f2fe, repeat: 2, seed: 404, emissiveIntensity: 0.48 });
  const burnerMat = bakeProceduralPbrMaterial('energy-shield', { colorHex: 0x38bdf8, accentHex: 0xffffff, repeat: 1, resolution: 128, seed: 505, emissiveIntensity: 1.9 });

  // 1-4: Beveled fuselage spine, dorsal avionics ridge, nose radome, ventral intake
  const hullSpine = extrudePart([[-0.38, -1.45], [0.38, -1.45], [0.54, 0.25], [0.44, 1.35], [-0.44, 1.35], [-0.54, 0.25]], 0.34, 0.07, 0.07);
  addMesh(group, hullSpine, armorMat, [0, 0.06, 0.05], [Math.PI / 2, 0, 0]);
  const dorsalRidge = extrudePart([[-0.22, -0.75], [0.22, -0.75], [0.3, 1.15], [-0.3, 1.15]], 0.22, 0.05, 0.05);
  addMesh(group, dorsalRidge, trimMat, [0, 0.26, 0.22], [Math.PI / 2, 0, 0]);
  const noseCone = lathePart([[0.01, 0.95], [0.16, 0.55], [0.3, 0.0], [0.24, -0.15]], 14);
  addMesh(group, noseCone, alloyMat, [0, 0.04, -1.55], [-Math.PI / 2, 0, 0], [1.18, 1, 0.76]);
  const ventralScoop = extrudePart([[-0.28, -0.6], [0.28, -0.6], [0.34, 0.65], [-0.34, 0.65]], 0.18, 0.04, 0.04);
  addMesh(group, ventralScoop, alloyMat, [0, -0.18, -0.1], [Math.PI / 2, 0, 0]);

  // 5-6: Faceted Fresnel cockpit canopy + machined frame arch
  const canopyGeo = extrudePart([[-0.22, -0.62], [0.22, -0.62], [0.26, 0.35], [-0.26, 0.35]], 0.22, 0.06, 0.06);
  addMesh(group, canopyGeo, canopyMat, [0, 0.31, -0.36], [Math.PI / 2 - 0.08, 0, 0], undefined, false);
  const canopyArch = extrudePart([[-0.27, -0.06], [0.27, -0.06], [0.25, 0.08], [-0.25, 0.08]], 0.25, 0.02, 0.02);
  addMesh(group, canopyArch, alloyMat, [0, 0.3, -0.22], [Math.PI / 2, 0, 0]);

  // 7-10: Swept delta main wings & forward canard foreplanes
  const wingGeo = extrudePart([[0.0, -0.78], [1.38, 0.38], [1.34, 0.86], [0.0, 0.64]], 0.07, 0.03, 0.025);
  addMesh(group, wingGeo, armorMat, [-0.92, 0.02, 0.24], [Math.PI / 2, 0, 0.04], [-1, 1, 1]);
  addMesh(group, wingGeo, armorMat, [0.92, 0.02, 0.24], [Math.PI / 2, 0, -0.04], [1, 1, 1]);
  const canardGeo = extrudePart([[0.0, -0.32], [0.58, 0.16], [0.54, 0.38], [0.0, 0.24]], 0.045, 0.02, 0.018);
  addMesh(group, canardGeo, trimMat, [-0.56, 0.06, -0.82], [Math.PI / 2, 0, -0.05], [-1, 1, 1]);
  addMesh(group, canardGeo, trimMat, [0.56, 0.06, -0.82], [Math.PI / 2, 0, 0.05], [1, 1, 1]);

  // 11-14: Canted twin vertical tail stabilizers & wingtip pulse-rail pods
  const finGeo = extrudePart([[-0.42, -0.32], [0.24, -0.32], [0.46, 0.36], [0.08, 0.38]], 0.05, 0.02, 0.02);
  addMesh(group, finGeo, trimMat, [-0.62, 0.36, 0.88], [0, Math.PI / 2, 0.32]);
  addMesh(group, finGeo, trimMat, [0.62, 0.36, 0.88], [0, Math.PI / 2, -0.32]);
  const podGeo = lathePart([[0.02, 0.56], [0.075, 0.38], [0.075, -0.42], [0.03, -0.56]], 12);
  addMesh(group, podGeo, alloyMat, [-1.68, 0.0, 0.44], [Math.PI / 2, 0, 0]);
  addMesh(group, podGeo, alloyMat, [1.68, 0.0, 0.44], [Math.PI / 2, 0, 0]);

  // 15-18: Twin machined vectoring engine nacelles + HDR afterburner cores
  const nacelleGeo = lathePart([[0.16, 0.48], [0.24, 0.32], [0.26, -0.35], [0.2, -0.48]], 16);
  const burnerGeo = lathePart([[0.01, 0.38], [0.13, 0.08], [0.15, -0.14]], 12);
  addMesh(group, nacelleGeo, alloyMat, [-0.36, 0.03, 1.18], [Math.PI / 2, 0, 0]);
  addMesh(group, nacelleGeo, alloyMat, [0.36, 0.03, 1.18], [Math.PI / 2, 0, 0]);
  const portCore = addMesh(group, burnerGeo, burnerMat, [-0.36, 0.03, 1.64], [Math.PI / 2, 0, 0], undefined, false);
  const starboardCore = addMesh(group, burnerGeo, burnerMat, [0.36, 0.03, 1.64], [Math.PI / 2, 0, 0], undefined, false);

  let flash = createHitFlashBinder(group);
  return {
    group,
    get flash() { return flash; },
    // Keep the attachment points in craft space when the GLB replaces the procedural meshes.
    portNozzle: portCore.position.clone(),
    starboardNozzle: starboardCore.position.clone(),
    setModel(model) {
      for (const part of [...group.children]) disposeObject3D(part);
      group.add(model);
      flash = model;
    },
    setBurnerGain(gain: number): void {
      if (!portCore.parent) return;
      const s = Math.max(0.7, Math.min(2.1, gain));
      portCore.scale.set(1, s, 1);
      starboardCore.scale.set(1, s, 1);
      burnerMat.emissiveIntensity = 1.35 + s * 0.65;
    },
  };
}

/** Multi-part beveled harmonic flux crystal with brushed-alloy containment gimbal. */
export function createFluxCrystalActor3D(): THREE.Group {
  const g = new THREE.Group();
  g.userData['isActor'] = true;
  const hexPts: [number, number][] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    hexPts.push([Math.cos(a) * 0.26, Math.sin(a) * 0.26]);
  }
  const crystalMat = bakeProceduralPbrMaterial('energy-shield', {
    colorHex: 0x38bdf8, accentHex: 0xe0f2fe, repeat: 2, resolution: 128, seed: 611, emissiveIntensity: 1.35,
  });
  const alloyMat = bakeProceduralPbrMaterial('brushed-alloy', {
    colorHex: 0x94a3b8, accentHex: 0xe0f2fe, repeat: 2, resolution: 128, seed: 612,
  });
  addMesh(g, extrudePart(hexPts, 0.56, 0.14, 0.24), crystalMat, [0, 0, 0], [Math.PI / 2, 0, 0], undefined, false);
  const capGeo = lathePart([[0.04, 0.14], [0.22, 0.04], [0.18, -0.06]], 12);
  addMesh(g, capGeo, alloyMat, [0, 0.54, 0]);
  addMesh(g, capGeo, alloyMat, [0, -0.54, 0], [Math.PI, 0, 0]);
  addMesh(g, new THREE.TorusGeometry(0.68, 0.048, 10, 28), alloyMat, [0, 0, 0], [Math.PI / 3, Math.PI / 6, 0]);
  return g;
}

function rockNoise3D(nx: number, ny: number, nz: number, seed: number): number {
  let h = (Math.imul(Math.round(nx * 512), 374761393) + Math.imul(Math.round(ny * 512), 668265263) +
    Math.imul(Math.round(nz * 512), 2147483647) + Math.imul(seed, 1597334677)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (((h ^ (h >>> 16)) >>> 0) / 4294967296) * 2 - 1;
}

/** Displaced high-detail basalt meteor with normal-mapped Worley rock fractures. */
export function createBasaltMeteorActor3D(seed: number, radius: number): THREE.Mesh {
  const geo = new THREE.IcosahedronGeometry(radius, 2);
  const pos = geo.attributes['position'];
  if (pos) {
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i); const vy = pos.getY(i); const vz = pos.getZ(i);
      const inv = 1 / (Math.hypot(vx, vy, vz) || 1);
      const nx = vx * inv; const ny = vy * inv; const nz = vz * inv;
      const disp = 1 + Math.sin(nx * 4.2 + seed) * Math.cos(nz * 3.9 - seed) * 0.16 + rockNoise3D(nx, ny, nz, seed) * 0.14;
      pos.setXYZ(i, vx * disp, vy * disp * 0.88, vz * disp);
    }
    pos.needsUpdate = true;
  }
  geo.computeVertexNormals();
  const mat = bakeProceduralPbrMaterial('weathered-basalt', {
    colorHex: 0x475569, accentHex: 0x94a3b8, repeat: 2, resolution: 256, seed: 700 + seed * 37, normalScale: 1.25,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData['isActor'] = true;
  return mesh;
}
