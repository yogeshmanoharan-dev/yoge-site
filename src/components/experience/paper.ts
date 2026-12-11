import {
  BufferGeometry,
  Color,
  DataTexture,
  Float32BufferAttribute,
  Mesh,
  MeshStandardMaterial,
  RepeatWrapping,
  RGBAFormat,
  Vector3,
} from 'three';

// A continuous pleated strip. Each station supplies the two corners of one fold.
export function foldedPaper(medium: boolean) {
  const folds = medium ? 7 : 9;
  const upper: Vector3[] = [],
    lower: Vector3[] = [];
  for (let i = 0; i <= folds; i++) {
    const t = i / folds;
    const a = -0.48 + 3.82 * t;
    const x = Math.cos(a),
      y = Math.sin(a);
    const ridge = i % 2 === 0 ? 1 : -1;
    const hinge = new Vector3(
      0.28 * x + 0.26 * t,
      -0.62 + 0.25 * y,
      0.55 * (t - 0.4) + ridge * 0.055,
    );
    lower.push(hinge);
    upper.push(
      new Vector3(
        hinge.x + (1.32 + 0.19 * ridge) * x - 0.31 * t,
        hinge.y + (1.34 + 0.12 * ridge) * y + 0.24 * t,
        hinge.z + 0.84 * Math.cos(a + 0.4) + ridge * 0.31,
      ),
    );
  }
  const positions: number[] = [],
    colors: number[] = [],
    uvs: number[] = [];
  const triangle = (a: Vector3, b: Vector3, c: Vector3, tint: string) => {
    const col = new Color(tint);
    for (const p of [a, b, c]) {
      positions.push(p.x, p.y, p.z);
      colors.push(col.r, col.g, col.b);
      uvs.push(p.x * 2, p.y * 2);
    }
  };
  for (let i = 0; i < folds; i++) {
    const j = i + 1;
    const a = upper[i]!,
      b = upper[j]!,
      c = lower[j]!,
      d = lower[i]!;
    const edgeA = a.clone().lerp(d, 0.022),
      edgeB = b.clone().lerp(c, 0.022);
    triangle(edgeA, edgeB, d, i % 2 === 0 ? '#f2e5cc' : '#fffaec');
    triangle(edgeB, c, d, i % 2 === 0 ? '#e0ceaf' : '#f4e7d2');
    triangle(a, b, edgeA, '#ff7232');
    triangle(b, edgeB, edgeA, '#ff7232');
    triangle(d, c, b, '#c17a4c');
    triangle(d, b, a, '#ad6946');
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  const grain = new Uint8Array(32 * 32 * 4);
  let seed = 73;
  for (let i = 0; i < grain.length; i += 4) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    grain.fill(seed >>> 24, i, i + 3);
    grain[i + 3] = 255;
  }
  const bump = new DataTexture(grain, 32, 32, RGBAFormat);
  bump.wrapS = bump.wrapT = RepeatWrapping;
  bump.needsUpdate = true;
  const material = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.96,
    metalness: 0,
    bumpMap: bump,
    bumpScale: 0.0008,
  });
  return {
    mesh: new Mesh(geometry, material),
    dispose() {
      geometry.dispose();
      material.dispose();
      bump.dispose();
    },
  };
}
