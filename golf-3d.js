(() => {
  // Soft Cozy Minimal 3D WebGL Floating-Diorama Engine for Cradzaza Golf (Phase 2 — zero dependencies)
  // Vertex stride: 12 floats = [px, py, pz, nx, ny, nz, r, g, b, matKind, ao, sway]
  const STRIDE_FLOATS = 12;

  // --- Lightweight 3D Math (Column-Major Mat4 for WebGL) ---
  function mat4Identity() {
    const m = new Float32Array(16);
    m[0] = m[5] = m[10] = m[15] = 1;
    return m;
  }

  function mat4Multiply(a, b) {
    const out = new Float32Array(16);
    for (let c = 0; c < 4; c++) {
      const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
      out[c * 4]     = a[0] * b0 + a[4] * b1 + a[8]  * b2 + a[12] * b3;
      out[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9]  * b2 + a[13] * b3;
      out[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
      out[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
    }
    return out;
  }

  function mat4Perspective(fovRad, aspect, near, far) {
    const f = 1 / Math.tan(fovRad * 0.5);
    const nf = 1 / (near - far);
    const out = new Float32Array(16);
    out[0] = f / (aspect || 1);
    out[5] = f;
    out[10] = (far + near) * nf;
    out[11] = -1;
    out[14] = 2 * far * near * nf;
    return out;
  }

  function mat4Ortho(left, right, bottom, top, near, far) {
    const lr = 1 / (left - right);
    const bt = 1 / (bottom - top);
    const nf = 1 / (near - far);
    const out = new Float32Array(16);
    out[0] = -2 * lr;
    out[5] = -2 * bt;
    out[10] = 2 * nf;
    out[12] = (left + right) * lr;
    out[13] = (top + bottom) * bt;
    out[14] = (far + near) * nf;
    out[15] = 1;
    return out;
  }

  function mat4LookAt(eye, target, up) {
    let zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
    let len = Math.hypot(zx, zy, zz) || 1;
    zx /= len; zy /= len; zz /= len;
    let xx = up[1] * zz - up[2] * zy;
    let xy = up[2] * zx - up[0] * zz;
    let xz = up[0] * zy - up[1] * zx;
    len = Math.hypot(xx, xy, xz) || 1;
    xx /= len; xy /= len; xz /= len;
    const yx = zy * xz - zz * xy;
    const yy = zz * xx - zx * xz;
    const yz = zx * xy - zy * xx;
    const out = new Float32Array(16);
    out[0] = xx; out[1] = yx; out[2] = zx; out[3] = 0;
    out[4] = xy; out[5] = yy; out[6] = zy; out[7] = 0;
    out[8] = xz; out[9] = yz; out[10] = zz; out[11] = 0;
    out[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
    out[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
    out[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
    out[15] = 1;
    return out;
  }

  function hexToRgb(hex) {
    const clean = (hex || '#ffffff').replace('#', '');
    const n = parseInt(clean.length === 3
      ? clean.split('').map(c => c + c).join('')
      : clean, 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }

  function lerp(a, b, t) { return a + (b - a) * t; }
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function mixCol(a, b, t) { return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; }
  function tintCol(c, m) { return [clamp(c[0] * m, 0, 1), clamp(c[1] * m, 0, 1), clamp(c[2] * m, 0, 1)]; }

  // Deterministic seeded PRNG so decorative details match identically on every client
  function makeRng(seedStr) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < seedStr.length; i++) {
      h ^= seedStr.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return () => {
      h = (h + 0x6D2B79F5) >>> 0;
      let t = Math.imul(h ^ (h >>> 15), 1 | h);
      t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Smooth rounded-rectangle corner-bijection mapping (zero overlaps, continuous C1 seam!)
  function mapRoundedIsland(u, v, cx, cz, hx, hz, cornerR) {
    const rx = u * hx;
    const rz = v * hz;
    const bx = hx - cornerR;
    const bz = hz - cornerR;
    const ax = Math.abs(rx), az = Math.abs(rz);
    if (ax <= bx || az <= bz) return [cx + rx, cz + rz];
    const qx = rx >= 0 ? bx : -bx;
    const qz = rz >= 0 ? bz : -bz;
    const dx = rx - qx, dz = rz - qz;
    const m = Math.max(Math.abs(dx), Math.abs(dz));
    const d = Math.hypot(dx, dz) || 1;
    const scale = m / d;
    return [cx + qx + dx * scale, cz + qz + dz * scale];
  }

  // --- Soft Procedural 3D Geometry Sculptor ---
  class MeshBuilder {
    constructor() {
      this.data = [];
    }
    pushVert(x, y, z, nx, ny, nz, c, mat = 0, ao = 1, sway = 0) {
      this.data.push(x, y, z, nx, ny, nz, c[0], c[1], c[2], mat, ao, sway);
    }
    tri(a, b, c, color, mat = 0, flat = true, na, nb, nc, aoA = 1, aoB = 1, aoC = 1, swA = 0, swB = 0, swC = 0) {
      let n1 = na, n2 = nb, n3 = nc;
      if (flat || !na) {
        const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
        const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
        let nx = uy * vz - uz * vy;
        let ny = uz * vx - ux * vz;
        let nz = ux * vy - uy * vx;
        const len = Math.hypot(nx, ny, nz) || 1;
        n1 = n2 = n3 = [nx / len, ny / len, nz / len];
      }
      const cA = Array.isArray(color[0]) ? color[0] : color;
      const cB = Array.isArray(color[0]) ? color[1] : color;
      const cC = Array.isArray(color[0]) ? color[2] : color;
      this.pushVert(a[0], a[1], a[2], n1[0], n1[1], n1[2], cA, mat, aoA, swA);
      this.pushVert(b[0], b[1], b[2], n2[0], n2[1], n2[2], cB, mat, aoB, swB);
      this.pushVert(c[0], c[1], c[2], n3[0], n3[1], n3[2], cC, mat, aoC, swC);
    }
    quad(a, b, c, d, color, mat = 0, ao = 1, sway = 0) {
      this.tri(a, b, c, color, mat, true, null, null, null, ao, ao, ao, sway, sway, sway);
      this.tri(a, c, d, color, mat, true, null, null, null, ao, ao, ao, sway, sway, sway);
    }
    // Smooth radial cylinder with optional tilt & AO gradient
    addSmoothCylinder(x0, y0, z0, x1, y1, z1, rBot, rTop, segs, color, mat = 0, aoBot = 0.72, aoTop = 1.0, swBot = 0, swTop = 0, capTop = true) {
      const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
      const len = Math.hypot(dx, dy, dz) || 1;
      const uy = [dx / len, dy / len, dz / len];
      const ref = Math.abs(uy[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
      // ux = normalize(cross(ref, uy))
      let ux = [
        ref[1] * uy[2] - ref[2] * uy[1],
        ref[2] * uy[0] - ref[0] * uy[2],
        ref[0] * uy[1] - ref[1] * uy[0]
      ];
      const uxl = Math.hypot(...ux) || 1;
      ux = [ux[0] / uxl, ux[1] / uxl, ux[2] / uxl];
      const uz = [
        uy[1] * ux[2] - uy[2] * ux[1],
        uy[2] * ux[0] - uy[0] * ux[2],
        uy[0] * ux[1] - uy[1] * ux[0]
      ];
      for (let i = 0; i < segs; i++) {
        const a0 = (i / segs) * Math.PI * 2;
        const a1 = ((i + 1) / segs) * Math.PI * 2;
        const c0 = Math.cos(a0), s0 = Math.sin(a0);
        const c1 = Math.cos(a1), s1 = Math.sin(a1);
        const n0 = [ux[0] * c0 + uz[0] * s0, ux[1] * c0 + uz[1] * s0, ux[2] * c0 + uz[2] * s0];
        const n1 = [ux[0] * c1 + uz[0] * s1, ux[1] * c1 + uz[1] * s1, ux[2] * c1 + uz[2] * s1];
        const p0 = [x0 + n0[0] * rBot, y0 + n0[1] * rBot, z0 + n0[2] * rBot];
        const p1 = [x0 + n1[0] * rBot, y0 + n1[1] * rBot, z0 + n1[2] * rBot];
        const p2 = [x1 + n1[0] * rTop, y1 + n1[1] * rTop, z1 + n1[2] * rTop];
        const p3 = [x1 + n0[0] * rTop, y1 + n0[1] * rTop, z1 + n0[2] * rTop];
        this.tri(p0, p2, p1, color, mat, false, n0, n1, n1, aoBot, aoTop, aoBot, swBot, swTop, swBot);
        this.tri(p0, p3, p2, color, mat, false, n0, n0, n1, aoBot, aoTop, aoTop, swBot, swTop, swTop);
        if (capTop && rTop > 0.001) {
          this.tri([x1, y1, z1], p2, p3, color, mat, false, uy, uy, uy, aoTop, aoTop, aoTop, swTop, swTop, swTop);
        }
      }
    }
    // Smooth soft-bell lathe tier for cozy stylized pine trees (curved rounded silhouette!)
    addSoftPineTier(cx, y0, cz, rMax, h, segs, colBot, colTop, tiltX, tiltZ, aoBot, aoTop, swBot, swTop) {
      // Profile: [yFrac, rFrac, ny, nr]
      const prof = [
        [0.00, 0.25, -0.95, 0.30],
        [0.10, 0.96, -0.35, 0.94],
        [0.24, 1.00,  0.18, 0.98],
        [0.56, 0.68,  0.48, 0.88],
        [0.86, 0.28,  0.72, 0.70],
        [1.00, 0.00,  1.00, 0.00]
      ];
      const rings = [];
      for (let p = 0; p < prof.length; p++) {
        const [yf, rf, ny, nr] = prof[p];
        const y = y0 + yf * h;
        const r = rMax * rf;
        const tx = tiltX * yf, tz = tiltZ * yf;
        const col = mixCol(colBot, colTop, clamp(yf * 1.1, 0, 1));
        const ao = lerp(aoBot, aoTop, clamp(yf * 1.2, 0, 1));
        const sw = lerp(swBot, swTop, yf);
        const ring = [];
        for (let i = 0; i <= segs; i++) {
          const a = (i / segs) * Math.PI * 2;
          const ca = Math.cos(a), sa = Math.sin(a);
          // Subtle soft organic lobe wave around the pine bough skirt
          const lobe = rf > 0.35 ? (1 + 0.055 * Math.sin(a * 5 + y0 * 1.7)) : 1;
          ring.push({
            p: [cx + tx + ca * r * lobe, y, cz + tz + sa * r * lobe],
            n: [ca * nr, ny, sa * nr],
            c: col,
            ao,
            sw
          });
        }
        rings.push(ring);
      }
      for (let p = 0; p < rings.length - 1; p++) {
        const r0 = rings[p], r1 = rings[p + 1];
        for (let i = 0; i < segs; i++) {
          const a = r0[i], b = r0[i + 1], c = r1[i + 1], d = r1[i];
          this.tri(a.p, c.p, b.p, [a.c, c.c, b.c], 5, false, a.n, c.n, b.n, a.ao, c.ao, b.ao, a.sw, c.sw, b.sw);
          if (p < rings.length - 2) {
            this.tri(a.p, d.p, c.p, [a.c, d.c, c.c], 5, false, a.n, d.n, c.n, a.ao, d.ao, c.ao, a.sw, d.sw, c.sw);
          }
        }
      }
    }
    // Smooth high-detail ellipsoid with vertical color & AO shading
    addSphere(cx, cy, cz, rx, ry, rz, latSegs, lonSegs, color, smooth = true, mat = 0, aoBot = 0.88, aoTop = 1.0, sway = 0, colBot = null) {
      const lowCol = colBot || color;
      const ring = (lat) => {
        const phi = (lat / latSegs) * Math.PI;
        const sp = Math.sin(phi), cp = Math.cos(phi);
        const hFrac = cp * 0.5 + 0.5;
        const ao = lerp(aoBot, aoTop, hFrac);
        const c = mixCol(lowCol, color, hFrac);
        const pts = [];
        for (let lon = 0; lon <= lonSegs; lon++) {
          const th = (lon / lonSegs) * Math.PI * 2;
          const x = sp * Math.cos(th), y = cp, z = sp * Math.sin(th);
          pts.push({
            p: [cx + x * rx, cy + y * ry, cz + z * rz],
            n: [x, y, z],
            c,
            ao
          });
        }
        return pts;
      };
      let prev = ring(0);
      for (let lat = 1; lat <= latSegs; lat++) {
        const cur = ring(lat);
        for (let lon = 0; lon < lonSegs; lon++) {
          const a = prev[lon], b = cur[lon], c = cur[lon + 1], d = prev[lon + 1];
          if (lat > 1) this.tri(a.p, d.p, b.p, [a.c, d.c, b.c], mat, !smooth, a.n, d.n, b.n, a.ao, d.ao, b.ao, sway, sway, sway);
          if (lat < latSegs) this.tri(d.p, c.p, b.p, [d.c, c.c, b.c], mat, !smooth, d.n, c.n, b.n, d.ao, c.ao, b.ao, sway, sway, sway);
        }
        prev = cur;
      }
    }
    addBox(cx, y0, cz, w, h, d, rot, color, mat = 0, aoBot = 0.85, aoTop = 1.0) {
      const hw = w * 0.5, hd = d * 0.5;
      const cs = Math.cos(rot), sn = Math.sin(rot);
      const pt = (lx, ly, lz) => [cx + lx * cs - lz * sn, y0 + ly, cz + lx * sn + lz * cs];
      const b0 = pt(-hw, 0, -hd), b1 = pt(hw, 0, -hd), b2 = pt(hw, 0, hd), b3 = pt(-hw, 0, hd);
      const t0 = pt(-hw, h, -hd), t1 = pt(hw, h, -hd), t2 = pt(hw, h, hd), t3 = pt(-hw, h, hd);
      this.quad(t0, t3, t2, t1, color, mat, aoTop);
      this.quad(b3, b2, t2, t3, tintCol(color, 0.96), mat, (aoBot + aoTop) * 0.5);
      this.quad(b1, b0, t0, t1, tintCol(color, 0.92), mat, (aoBot + aoTop) * 0.5);
      this.quad(b2, b1, t1, t2, tintCol(color, 0.95), mat, (aoBot + aoTop) * 0.5);
      this.quad(b0, b3, t3, t0, tintCol(color, 0.93), mat, (aoBot + aoTop) * 0.5);
    }
    addDisc(cx, cy, cz, rx, rz, segs, color, mat = 0, ao = 1) {
      const center = [cx, cy, cz];
      const up = [0, 1, 0];
      for (let i = 0; i < segs; i++) {
        const a0 = (i / segs) * Math.PI * 2;
        const a1 = ((i + 1) / segs) * Math.PI * 2;
        const p0 = [cx + Math.cos(a0) * rx, cy, cz + Math.sin(a0) * rz];
        const p1 = [cx + Math.cos(a1) * rx, cy, cz + Math.sin(a1) * rz];
        this.tri(center, p1, p0, color, mat, false, up, up, up, ao, ao, ao);
      }
    }
    // Soft hollow ring on ground (terrain-only by default; pass useBridge=true for ball/target overlays!)
    addConformedRing(hole, cx, cz, rIn, rOut, yOffset, segs, color, mat, golf, useBridge = false) {
      const elevFn = useBridge ? golf.elevationAt : (golf.terrainElevationAt || golf.elevationAt);
      const gradFn = useBridge ? golf.gradientAt : (golf.terrainGradientAt || golf.gradientAt);
      const sample = (r, ang) => {
        const wx = cx + Math.cos(ang) * r;
        const wz = cz + Math.sin(ang) * r;
        const wy = elevFn(hole, wx, wz) + yOffset;
        const g = gradFn(hole, wx, wz);
        const nl = Math.hypot(-g.dhdx, 1, -g.dhdz) || 1;
        return {p: [wx, wy, wz], n: [-g.dhdx / nl, 1 / nl, -g.dhdz / nl]};
      };
      for (let i = 0; i < segs; i++) {
        const a0 = (i / segs) * Math.PI * 2;
        const a1 = ((i + 1) / segs) * Math.PI * 2;
        const i0 = sample(rIn, a0), i1 = sample(rIn, a1);
        const o0 = sample(rOut, a0), o1 = sample(rOut, a1);
        this.tri(i0.p, i1.p, o1.p, color, mat, false, i0.n, i1.n, o1.n);
        this.tri(i0.p, o1.p, o0.p, color, mat, false, i0.n, o1.n, o0.n);
      }
    }
    addConformedEllipse(hole, shape, yOffset, segs, rings, color, mat, golf, aoCenter = 1, aoEdge = 1) {
      const rot = shape.rot || 0;
      const cs = Math.cos(rot), sn = Math.sin(rot);
      const elevFn = golf.terrainElevationAt || golf.elevationAt;
      const gradFn = golf.terrainGradientAt || golf.gradientAt;
      const sample = (rNorm, ang) => {
        const lx = Math.cos(ang) * shape.rx * rNorm;
        const lz = Math.sin(ang) * shape.rz * rNorm;
        const wx = shape.x + lx * cs - lz * sn;
        const wz = shape.z + lx * sn + lz * cs;
        const wy = elevFn(hole, wx, wz) + yOffset;
        const g = gradFn(hole, wx, wz);
        const nl = Math.hypot(-g.dhdx, 1, -g.dhdz) || 1;
        const ao = lerp(aoCenter, aoEdge, rNorm * rNorm);
        return {p: [wx, wy, wz], n: [-g.dhdx / nl, 1 / nl, -g.dhdz / nl], ao};
      };
      const center = sample(0, 0);
      let prevRing = null;
      for (let r = 1; r <= rings; r++) {
        const rn = r / rings;
        const ring = [];
        for (let i = 0; i <= segs; i++) ring.push(sample(rn, (i / segs) * Math.PI * 2));
        if (r === 1) {
          for (let i = 0; i < segs; i++) {
            const a = ring[i + 1], b = ring[i];
            this.tri(center.p, a.p, b.p, color, mat, false, center.n, a.n, b.n, center.ao, a.ao, b.ao);
          }
        } else {
          for (let i = 0; i < segs; i++) {
            const p0 = prevRing[i], p1 = prevRing[i + 1], q0 = ring[i], q1 = ring[i + 1];
            this.tri(p0.p, p1.p, q1.p, color, mat, false, p0.n, p1.n, q1.n, p0.ao, p1.ao, q1.ao);
            this.tri(p0.p, q1.p, q0.p, color, mat, false, p0.n, q1.n, q0.n, p0.ao, q1.ao, q0.ao);
          }
        }
        prevRing = ring;
      }
    }
    addConformedCapsule(hole, cap, yOffset, color, mat, golf) {
      const vx = cap.x2 - cap.x1, vz = cap.z2 - cap.z1;
      const len = Math.hypot(vx, vz) || 1;
      const ux = vx / len, uz = vz / len;
      const px = -uz, pz = ux;
      const stepsLen = Math.max(10, Math.round(len / 3.0));
      const stepsWid = 10;
      const elevFn = golf.terrainElevationAt || golf.elevationAt;
      const gradFn = golf.terrainGradientAt || golf.gradientAt;
      const sample = (wx, wz) => {
        const wy = elevFn(hole, wx, wz) + yOffset;
        const g = gradFn(hole, wx, wz);
        const nl = Math.hypot(-g.dhdx, 1, -g.dhdz) || 1;
        return {p: [wx, wy, wz], n: [-g.dhdx / nl, 1 / nl, -g.dhdz / nl]};
      };
      let prevRow = null;
      for (let i = 0; i <= stepsLen; i++) {
        const t = i / stepsLen;
        const cx = cap.x1 + vx * t, cz = cap.z1 + vz * t;
        const row = [];
        for (let j = 0; j <= stepsWid; j++) {
          const s = (j / stepsWid) * 2 - 1;
          row.push(sample(cx + px * cap.r * s, cz + pz * cap.r * s));
        }
        if (prevRow) {
          for (let j = 0; j < stepsWid; j++) {
            const a = prevRow[j], b = prevRow[j + 1], c = row[j + 1], d = row[j];
            this.tri(a.p, c.p, b.p, color, mat, false, a.n, c.n, b.n);
            this.tri(a.p, d.p, c.p, color, mat, false, a.n, d.n, c.n);
          }
        }
        prevRow = row;
      }
      this.addConformedEllipse(hole, {x: cap.x1, z: cap.z1, rx: cap.r, rz: cap.r, rot: 0}, yOffset, 24, 4, color, mat, golf);
      this.addConformedEllipse(hole, {x: cap.x2, z: cap.z2, rx: cap.r, rz: cap.r, rot: 0}, yOffset, 24, 4, color, mat, golf);
    }
    // Rounded-corner Tee Box / Boost Pad conformed smoothly onto terrain (never climbs onto bridges!)
    addConformedRoundedRect(hole, rect, yOffset, cornerR, color, mat, golf) {
      const rot = rect.rot || 0;
      const cs = Math.cos(rot), sn = Math.sin(rot);
      const hw = rect.w * 0.5, hd = rect.d * 0.5;
      const cr = Math.min(cornerR, hw * 0.6, hd * 0.6);
      const sx = 10, sz = 8;
      const elevFn = golf.terrainElevationAt || golf.elevationAt;
      const gradFn = golf.terrainGradientAt || golf.gradientAt;
      const sample = (u, v) => {
        const [lx, lz] = mapRoundedIsland(u * 2 - 1, v * 2 - 1, 0, 0, hw, hd, cr);
        const wx = rect.x + lx * cs - lz * sn;
        const wz = rect.z + lx * sn + lz * cs;
        const wy = elevFn(hole, wx, wz) + yOffset;
        const g = gradFn(hole, wx, wz);
        const nl = Math.hypot(-g.dhdx, 1, -g.dhdz) || 1;
        return {p: [wx, wy, wz], n: [-g.dhdx / nl, 1 / nl, -g.dhdz / nl]};
      };
      let prev = null;
      for (let j = 0; j <= sz; j++) {
        const row = [];
        for (let i = 0; i <= sx; i++) row.push(sample(i / sx, j / sz));
        if (prev) {
          for (let i = 0; i < sx; i++) {
            const a = prev[i], b = prev[i + 1], c = row[i + 1], d = row[i];
            this.tri(a.p, d.p, c.p, color, mat, false, a.n, d.n, c.n);
            this.tri(a.p, c.p, b.p, color, mat, false, a.n, c.n, b.n);
          }
        }
        prev = row;
      }
    }
    // Smooth 3D vertical Torus / Arch (for Warp Portals, Wind Fan Shrouds, Windmill Doorways!)
    addTorus(cx, cy, cz, R, r, majSegs, minSegs, rotY, color, mat = 0, aoBot = 0.78, aoTop = 1.0, startA = 0, endA = Math.PI * 2, colBot = null) {
      const lowCol = colBot || color;
      const csY = Math.cos(rotY), snY = Math.sin(rotY);
      const rings = [];
      for (let i = 0; i <= majSegs; i++) {
        const u = startA + (i / majSegs) * (endA - startA);
        const cu = Math.cos(u), su = Math.sin(u);
        const ring = [];
        for (let j = 0; j <= minSegs; j++) {
          const v = (j / minSegs) * Math.PI * 2;
          const cv = Math.cos(v), sv = Math.sin(v);
          const lx = (R + r * cv) * cu;
          const ly = (R + r * cv) * su;
          const lz = r * sv;
          const nxL = cu * cv, nyL = su * cv, nzL = sv;
          const wx = cx + lx * csY - lz * snY;
          const wy = cy + ly;
          const wz = cz + lx * snY + lz * csY;
          const nx = nxL * csY - nzL * snY;
          const ny = nyL;
          const nz = nxL * snY + nzL * csY;
          const hf = clamp((ly / (R + r)) * 0.5 + 0.5, 0, 1);
          ring.push({p: [wx, wy, wz], n: [nx, ny, nz], c: mixCol(lowCol, color, hf), ao: lerp(aoBot, aoTop, hf)});
        }
        rings.push(ring);
      }
      for (let i = 0; i < majSegs; i++) {
        const r0 = rings[i], r1 = rings[i + 1];
        for (let j = 0; j < minSegs; j++) {
          const a = r0[j], b = r1[j], c = r1[j + 1], d = r0[j + 1];
          this.tri(a.p, b.p, c.p, [a.c, b.c, c.c], mat, false, a.n, b.n, c.n, a.ao, b.ao, c.ao);
          this.tri(a.p, c.p, d.p, [a.c, c.c, d.c], mat, false, a.n, c.n, d.n, a.ao, c.ao, d.ao);
        }
      }
    }
    // Smooth lathe surface of revolution (for sculpted Windmill Tower, Dome Roof, Ceramic Stand, Fluted Mushroom!)
    addLathe(cx, y0, cz, profile, segs, colBot, colTop, mat = 0, aoBot = 0.72, aoTop = 1.0) {
      const rings = [];
      const maxH = profile[profile.length - 1][0] - profile[0][0] || 1;
      for (let p = 0; p < profile.length; p++) {
        const [py, pr] = profile[p];
        const prev = profile[Math.max(0, p - 1)];
        const next = profile[Math.min(profile.length - 1, p + 1)];
        const dy = next[0] - prev[0], dr = next[1] - prev[1];
        const nl = Math.hypot(dy, -dr) || 1;
        const nr = dy / nl, ny = -dr / nl;
        const frac = clamp((py - profile[0][0]) / maxH, 0, 1);
        const c = mixCol(colBot, colTop, frac);
        const ao = lerp(aoBot, aoTop, frac);
        const ring = [];
        for (let i = 0; i <= segs; i++) {
          const a = (i / segs) * Math.PI * 2;
          const ca = Math.cos(a), sa = Math.sin(a);
          ring.push({p: [cx + ca * pr, y0 + py, cz + sa * pr], n: [ca * nr, ny, sa * nr], c, ao});
        }
        rings.push(ring);
      }
      for (let p = 0; p < rings.length - 1; p++) {
        const r0 = rings[p], r1 = rings[p + 1];
        for (let i = 0; i < segs; i++) {
          const a = r0[i], b = r0[i + 1], c = r1[i + 1], d = r1[i];
          this.tri(a.p, c.p, b.p, [a.c, c.c, b.c], mat, false, a.n, c.n, b.n, a.ao, c.ao, b.ao);
          this.tri(a.p, d.p, c.p, [a.c, d.c, c.c], mat, false, a.n, d.n, c.n, a.ao, d.ao, c.ao);
        }
      }
    }
    // Pitched wooden plank tilted along bridge arch tangent (eliminates jagged staircase steps!)
    addPitchedBox(cx, cy, cz, w, h, d, yaw, pitch, longAlongZ, color, mat = 0, aoBot = 0.78, aoTop = 1.0) {
      const hw = w * 0.5, hh = h * 0.5, hd = d * 0.5;
      const cp = Math.cos(pitch), sp = Math.sin(pitch);
      const cyw = Math.cos(yaw), syw = Math.sin(yaw);
      const pt = (lx, ly, lz) => {
        let px = lx, py = ly, pz = lz;
        if (longAlongZ) {
          py = ly * cp + lz * sp;
          pz = -ly * sp + lz * cp;
        } else {
          px = lx * cp - ly * sp;
          py = lx * sp + ly * cp;
        }
        return [cx + px * cyw - pz * syw, cy + py, cz + px * syw + pz * cyw];
      };
      const b0 = pt(-hw, -hh, -hd), b1 = pt(hw, -hh, -hd), b2 = pt(hw, -hh, hd), b3 = pt(-hw, -hh, hd);
      const t0 = pt(-hw, hh, -hd), t1 = pt(hw, hh, -hd), t2 = pt(hw, hh, hd), t3 = pt(-hw, hh, hd);
      this.quad(t0, t3, t2, t1, color, mat, aoTop);
      this.quad(b3, b2, t2, t3, tintCol(color, 0.94), mat, (aoBot + aoTop) * 0.5);
      this.quad(b1, b0, t0, t1, tintCol(color, 0.90), mat, (aoBot + aoTop) * 0.5);
      this.quad(b2, b1, t1, t2, tintCol(color, 0.93), mat, (aoBot + aoTop) * 0.5);
      this.quad(b0, b3, t3, t0, tintCol(color, 0.92), mat, (aoBot + aoTop) * 0.5);
    }
    // Tapering flowing 3D Wind Ribbon / Speed Streak (true curly wind lines, zero round balls!)
    addCurvedRibbon(pts, halfWidths, color, mat = 7, upHint = [0, 1, 0]) {
      if (pts.length < 2) return;
      const rows = [];
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const prev = pts[Math.max(0, i - 1)];
        const next = pts[Math.min(pts.length - 1, i + 1)];
        const tx = next[0] - prev[0], ty = next[1] - prev[1], tz = next[2] - prev[2];
        let sx = upHint[1] * tz - upHint[2] * ty;
        let sy = upHint[2] * tx - upHint[0] * tz;
        let sz = upHint[0] * ty - upHint[1] * tx;
        const sl = Math.hypot(sx, sy, sz) || 1;
        sx /= sl; sy /= sl; sz /= sl;
        const hw = halfWidths[i] ?? 0.14;
        rows.push([
          [p[0] - sx * hw, p[1] - sy * hw, p[2] - sz * hw],
          [p[0] + sx * hw, p[1] + sy * hw, p[2] + sz * hw]
        ]);
      }
      for (let i = 0; i < rows.length - 1; i++) {
        const [a0, a1] = rows[i], [b0, b1] = rows[i + 1];
        this.tri(a0, b0, b1, color, mat, true);
        this.tri(a0, b1, a1, color, mat, true);
        this.tri(a0, b1, b0, color, mat, true);
        this.tri(a0, a1, b1, color, mat, true);
      }
    }
    toFloat32() {
      return new Float32Array(this.data);
    }
  }

  // --- Shaders (Soft Stylized Clay Lighting + Vertex Wind Sway + AO + Micro-Materials) ---
  const SKY_VS = `
    attribute vec2 aPos;
    varying vec2 vUv;
    void main() {
      vUv = aPos * 0.5 + 0.5;
      gl_Position = vec4(aPos, 0.9999, 1.0);
    }
  `;
  const SKY_FS = `
    precision mediump float;
    varying vec2 vUv;
    uniform vec3 uSkyTop;
    uniform vec3 uSkyBottom;
    uniform vec3 uSunColor;
    uniform vec2 uSunScreen;
    void main() {
      float h = clamp(pow(vUv.y, 0.72), 0.0, 1.0);
      vec3 col = mix(uSkyBottom, uSkyTop, h);
      float d = distance(vUv, uSunScreen);
      float glow = exp(-d * 3.6) * 0.36 + exp(-d * 14.0) * 0.48;
      col += uSunColor * glow;
      gl_FragColor = vec4(col, 1.0);
    }
  `;

  const SHADOW_VS = `
    attribute vec3 aPos;
    attribute float aSway;
    uniform mat4 uLightVP;
    uniform float uTime;
    uniform vec2 uWindVec;
    void main() {
      vec3 pos = aPos;
      if (aSway > 0.01) {
        float w = sin(uTime * 1.9 + pos.x * 0.35 + pos.z * 0.28) * 0.16 + 0.08;
        pos.x += (uWindVec.x * 0.14 + 0.12) * w * aSway;
        pos.z += (uWindVec.y * 0.14 + 0.08) * w * aSway;
      }
      gl_Position = uLightVP * vec4(pos, 1.0);
    }
  `;
  const SHADOW_FS = `
    precision highp float;
    vec4 packDepth(float d) {
      vec4 enc = vec4(1.0, 255.0, 65025.0, 16581375.0) * d;
      enc = fract(enc);
      enc -= enc.yzww * vec4(1.0 / 255.0, 1.0 / 255.0, 1.0 / 255.0, 0.0);
      return enc;
    }
    void main() {
      gl_FragColor = packDepth(gl_FragCoord.z);
    }
  `;

  const SCENE_VS = `
    attribute vec3 aPos;
    attribute vec3 aNorm;
    attribute vec3 aColor;
    attribute float aMat;
    attribute float aAo;
    attribute float aSway;

    uniform mat4 uVP;
    uniform mat4 uLightVP;
    uniform float uTime;
    uniform vec2 uWindVec;

    varying vec3 vPos;
    varying vec3 vNorm;
    varying vec3 vColor;
    varying float vMat;
    varying float vAo;
    varying vec4 vLightPos;

    void main() {
      vec3 pos = aPos;
      if (aSway > 0.01) {
        float phase = uTime * (1.75 + length(uWindVec) * 0.18) + pos.x * 0.34 + pos.z * 0.27;
        float gust = sin(phase) * 0.18 + sin(phase * 1.9 + 1.1) * 0.06;
        vec2 dir = length(uWindVec) > 0.2 ? normalize(uWindVec) : vec2(0.75, -0.45);
        float amp = (0.22 + min(length(uWindVec), 7.0) * 0.07) * aSway;
        pos.x += dir.x * gust * amp;
        pos.z += dir.y * gust * amp;
      }
      vPos = pos;
      vNorm = aNorm;
      vColor = aColor;
      vMat = aMat;
      vAo = aAo;
      vLightPos = uLightVP * vec4(pos, 1.0);
      gl_Position = uVP * vec4(pos, 1.0);
    }
  `;
  const SCENE_FS = `
    precision highp float;
    varying vec3 vPos;
    varying vec3 vNorm;
    varying vec3 vColor;
    varying float vMat;
    varying float vAo;
    varying vec4 vLightPos;

    uniform vec3 uSunDir;
    uniform vec3 uSunColor;
    uniform vec3 uAmbientSky;
    uniform vec3 uAmbientGround;
    uniform vec3 uShadowTint;
    uniform vec3 uSkyBottom;
    uniform vec3 uEye;
    uniform vec3 uFairwayB;
    uniform vec3 uGreenB;
    uniform sampler2D uShadowMap;
    uniform float uShadowSize;
    uniform float uUseShadow;

    float unpackDepth(vec4 rgba) {
      return dot(rgba, vec4(1.0, 1.0 / 255.0, 1.0 / 65025.0, 1.0 / 16581375.0));
    }

    float computeShadow(vec4 lp, float ndl) {
      if (uUseShadow < 0.5) return 1.0;
      vec3 proj = lp.xyz / lp.w * 0.5 + 0.5;
      if (proj.x < 0.01 || proj.x > 0.99 || proj.y < 0.01 || proj.y > 0.99 || proj.z > 0.995) return 1.0;
      float bias = max(0.0026 * (1.0 - ndl), 0.0013);
      float texel = 1.0 / uShadowSize;
      float lit = 0.0;
      for (int x = -1; x <= 1; x++) {
        for (int y = -1; y <= 1; y++) {
          float depth = unpackDepth(texture2D(uShadowMap, proj.xy + vec2(float(x), float(y)) * texel));
          lit += (proj.z - bias <= depth) ? 1.0 : 0.0;
        }
      }
      return lit / 9.0;
    }

    void main() {
      vec3 N = normalize(vNorm);
      vec3 L = normalize(uSunDir);
      vec3 V = normalize(uEye - vPos);
      vec3 base = vColor;

      // Dreamy soft cotton cloud material (vMat ~ 6.0)
      if (vMat > 5.5 && vMat < 6.5) {
        float up = clamp(N.y * 0.55 + 0.52, 0.0, 1.0);
        float sunWrap = clamp(dot(N, L) * 0.45 + 0.65, 0.0, 1.0);
        vec3 belly = mix(uSkyBottom * 0.94, uAmbientSky * 1.02, 0.35);
        vec3 col = mix(belly, vec3(1.0, 0.995, 0.985), up * 0.72 + sunWrap * 0.28);
        float rim = pow(1.0 - max(dot(N, V), 0.0), 2.2) * 0.16;
        col += uSunColor * rim;
        float dist = distance(uEye, vPos);
        col = mix(col, uSkyBottom, clamp((dist - 150.0) / 260.0, 0.0, 0.65));
        gl_FragColor = vec4(col, 1.0);
        return;
      }

      // Luminous soft UI guide pearls & landing target ring (vMat ~ 7.0)
      if (vMat > 6.5) {
        float rim = pow(1.0 - max(dot(N, V), 0.0), 2.0) * 0.28;
        float glow = clamp(dot(N, L) * 0.35 + 0.78, 0.0, 1.0);
        vec3 col = base * glow + vec3(0.18) * rim;
        gl_FragColor = vec4(col, 1.0);
        return;
      }

      // Subtle architectural mowed stripes & micro-materials
      if (vMat > 0.5 && vMat < 1.5) {
        float s = smoothstep(-0.22, 0.22, sin(vPos.z * 0.62));
        base = mix(base, uFairwayB, s * 0.68);
      } else if (vMat >= 1.5 && vMat < 2.5) {
        float s = smoothstep(-0.22, 0.22, sin((vPos.x + vPos.z) * 1.05));
        base = mix(base, uGreenB, s * 0.60);
      } else if (vMat >= 3.5 && vMat < 4.5) {
        // Delicate concentric raked-sand ripples in bunkers
        float rake = sin(vPos.x * 2.1 + sin(vPos.z * 0.85) * 1.5) * 0.5 + 0.5;
        base *= (0.965 + rake * 0.055);
      }

      float ndl = max(dot(N, L), 0.0);
      // Soft clay wrap diffuse — silky gradients without harsh black shadows
      float softWrap = clamp((dot(N, L) + 0.55) / 1.55, 0.0, 1.0);
      float shadow = computeShadow(vLightPos, ndl);
      float ao = clamp(vAo, 0.45, 1.0);

      vec3 hemi = mix(uAmbientGround, uAmbientSky, N.y * 0.5 + 0.5);
      vec3 direct = uSunColor * mix(softWrap * 0.62, ndl * 0.74, 0.45);
      vec3 lit = base * (hemi * 0.66 + direct * mix(0.50, 1.0, shadow)) * mix(0.74, 1.0, ao);
      // Soft luminous pastel shadow tint
      lit = mix(lit * mix(uShadowTint, vec3(1.0), 0.38), lit, mix(0.70, 1.0, shadow));

      // Soft warm foliage subsurface translucency + gentle sky rim (vMat ~ 5.0)
      if (vMat > 4.5 && vMat < 5.5) {
        float back = pow(clamp(dot(V, -L + N * 0.45), 0.0, 1.0), 2.4) * 0.18;
        float rim = pow(1.0 - max(dot(N, V), 0.0), 2.8) * 0.16;
        lit += base * uSunColor * back + uAmbientSky * rim;
      }

      // Glossy porcelain golf ball with subtle dimple specular shimmer (vMat ~ 3.0)
      if (vMat >= 2.5 && vMat < 3.5) {
        vec3 H = normalize(L + V);
        float dimple = 0.88 + 0.12 * sin(N.x * 26.0) * sin(N.y * 26.0) * sin(N.z * 26.0);
        float spec = pow(max(dot(N, H), 0.0), 46.0) * 0.62 * dimple;
        float rim = pow(1.0 - max(dot(N, V), 0.0), 2.6) * 0.25;
        lit += uSunColor * spec + uAmbientSky * rim;
      } else if (vMat < 0.5) {
        // Very subtle soft rim on rounded cliffs, stones & wood
        float rim = pow(1.0 - max(dot(N, V), 0.0), 3.4) * 0.08;
        lit += uAmbientSky * rim;
      }

      // Soft atmospheric horizon mist
      float dist = distance(uEye, vPos);
      float fog = clamp((dist - 125.0) / 255.0, 0.0, 0.70);
      vec3 finalCol = mix(lit, uSkyBottom, fog);
      gl_FragColor = vec4(finalCol, 1.0);
    }
  `;

  const WATER_VS = `
    attribute vec3 aPos;
    uniform mat4 uVP;
    varying vec3 vPos;
    void main() {
      vPos = aPos;
      gl_Position = uVP * vec4(aPos, 1.0);
    }
  `;
  const WATER_FS = `
    precision mediump float;
    varying vec3 vPos;
    uniform float uTime;
    uniform vec3 uEye;
    uniform vec3 uWaterShallow;
    uniform vec3 uWaterDeep;
    uniform vec3 uSkyBottom;
    uniform vec3 uSunColor;
    uniform vec3 uSunDir;
    uniform vec4 uIslandBox;   // cx, cz, hx, hz
    uniform float uCornerR;
    uniform float uArchipelago;

    float sdRoundBox(vec2 p, vec2 b, float r) {
      vec2 q = abs(p) - b + vec2(r);
      return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
    }

    void main() {
      // Silky flowing ocean bands (gentle stylized minimal water)
      float flow1 = sin(vPos.z * 0.20 + sin(vPos.x * 0.05 + uTime * 0.35) * 2.4 + uTime * 0.85);
      float flow2 = sin(vPos.z * 0.42 - vPos.x * 0.07 - uTime * 0.62) * 0.45;
      float wave = clamp((flow1 + flow2) * 0.32 + 0.5, 0.0, 1.0);

      float edgeDist = max(0.0, sdRoundBox(vPos.xz - uIslandBox.xy, uIslandBox.zw, uCornerR));
      float shallow = uArchipelago > 0.5
        ? exp(-length(vPos.xz) * 0.014) * 0.44
        : exp(-edgeDist * 0.085) * 0.82;
      vec3 col = mix(uWaterDeep, uWaterShallow, clamp(shallow + wave * 0.14, 0.0, 1.0));

      // Gentle sun specular shimmer path over the water
      vec3 V = normalize(uEye - vPos);
      vec3 L = normalize(uSunDir);
      vec3 H = normalize(L + V);
      vec3 wNorm = normalize(vec3(flow2 * 0.04, 1.0, flow1 * 0.05));
      float sunGlint = pow(max(dot(wNorm, H), 0.0), 72.0) * 0.26;
      float crest = smoothstep(0.84, 0.96, wave) * 0.09;

      // Delicate animated shoreline foam hugging the rounded island curve
      float foam = 0.0;
      if (uArchipelago < 0.5) {
        float pulse = 1.65 + 0.35 * sin(uTime * 1.7 + vPos.x * 0.14 + vPos.z * 0.14);
        foam = smoothstep(pulse, 0.0, edgeDist) * 0.30;
        float ring2 = smoothstep(0.45, 0.0, abs(edgeDist - (2.3 + 0.5 * sin(uTime * 1.4 + vPos.z * 0.1)))) * 0.14;
        foam += ring2;
      }

      col += uSunColor * (crest + sunGlint) + vec3(0.96, 0.99, 1.0) * foam;

      float dist = distance(uEye, vPos);
      float fog = clamp((dist - 105.0) / 255.0, 0.0, 0.96);
      col = mix(col, uSkyBottom, fog);
      float alpha = uArchipelago > 0.5 ? 0.89 : mix(0.85, 0.98, clamp(edgeDist * 0.05, 0.0, 1.0));
      gl_FragColor = vec4(col, alpha);
    }
  `;

  function compileShader(gl, type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(sh);
      gl.deleteShader(sh);
      throw new Error('Shader compile failed: ' + log);
    }
    return sh;
  }

  function createProgram(gl, vsSrc, fsSrc) {
    const p = gl.createProgram();
    const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
    gl.attachShader(p, vs);
    gl.attachShader(p, fs);
    gl.linkProgram(p);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(p);
      gl.deleteProgram(p);
      throw new Error('Program link failed: ' + log);
    }
    return p;
  }

  // --- Rich Soft Minimal 3D Prop Sculptors ---
  function addBush(mb, x, y, z, scale, theme, rng, blossomColor = null) {
    const baseCol = mixCol(theme.treeA, theme.treeB, 0.4 + rng() * 0.45);
    const darkCol = tintCol(baseCol, 0.82);
    const puffs = [
      [0, 0.42, 0, 0.72, 0.58, 0.72],
      [-0.45, 0.30, 0.28, 0.52, 0.44, 0.52],
      [0.44, 0.32, -0.22, 0.54, 0.45, 0.54],
      [0.12, 0.36, 0.42, 0.46, 0.40, 0.46]
    ];
    for (let i = 0; i < puffs.length; i++) {
      const [ox, oy, oz, rx, ry, rz] = puffs[i];
      const c = tintCol(baseCol, 0.94 + i * 0.04);
      mb.addSphere(x + ox * scale, y + oy * scale, z + oz * scale,
        rx * scale, ry * scale, rz * scale, 6, 9, c, true, 5, 0.68, 1.0, 0.32, darkCol);
    }
    if (blossomColor) {
      // Soft blooming pastel azalea flowers tucked into sunlit upper leaves
      const count = 6;
      for (let k = 0; k < count; k++) {
        const a = (k / count) * Math.PI * 2 + rng() * 0.6;
        const rad = (0.35 + rng() * 0.48) * scale;
        const fy = (0.62 + rng() * 0.32) * scale;
        const flCol = k % 2 === 0 ? blossomColor : mixCol(blossomColor, [1, 0.96, 0.94], 0.35);
        mb.addSphere(x + Math.cos(a) * rad, y + fy, z + Math.sin(a) * rad,
          0.19 * scale, 0.16 * scale, 0.19 * scale, 5, 7, flCol, true, 5, 0.85, 1.0, 0.36);
      }
    }
  }

  function addPebbleCluster(mb, x, y, z, scale, theme, rng) {
    const stoneBase = mixCol(theme.wall, theme.cliffTop, 0.45);
    const count = 2 + Math.floor(rng() * 3);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + rng() * 1.1;
      const d = i === 0 ? 0 : (0.55 + rng() * 0.55) * scale;
      const rx = (0.48 + rng() * 0.38) * scale * (i === 0 ? 1.15 : 0.78);
      const ry = rx * (0.48 + rng() * 0.22);
      const rz = rx * (0.76 + rng() * 0.32);
      const col = tintCol(stoneBase, 0.88 + rng() * 0.18);
      mb.addSphere(x + Math.cos(a) * d, y + ry * 0.42, z + Math.sin(a) * d,
        rx, ry, rz, 6, 9, col, true, 0, 0.68, 1.0, 0, tintCol(col, 0.82));
    }
  }

  function addLilyPad(mb, x, waterY, z, r, rot, withLotus) {
    const padCol = [0.32, 0.64, 0.44];
    const center = [x, waterY + 0.06, z];
    const up = [0, 1, 0];
    const segs = 12;
    for (let i = 0; i < segs - 1; i++) { // leave a cute V-notch like a real lily pad!
      const a0 = rot + (i / segs) * Math.PI * 2;
      const a1 = rot + ((i + 1) / segs) * Math.PI * 2;
      const p0 = [x + Math.cos(a0) * r, waterY + 0.06, z + Math.sin(a0) * r];
      const p1 = [x + Math.cos(a1) * r, waterY + 0.06, z + Math.sin(a1) * r];
      mb.tri(center, p1, p0, padCol, 5, false, up, up, up, 0.92, 0.96, 0.96);
    }
    if (withLotus) {
      mb.addSphere(x, waterY + 0.22, z, r * 0.30, r * 0.26, r * 0.30, 5, 8, [0.99, 0.74, 0.82], true, 5, 0.9, 1.0);
    }
  }

  function addSoftTree(mb, t, ty, ti, theme, rng) {
    const tiltX = (rng() - 0.5) * 0.55;
    const tiltZ = (rng() - 0.5) * 0.55;
    const baseCol = ti % 2 === 0 ? theme.treeA : theme.treeB;
    const lightCol = [
      clamp(baseCol[0] * 1.18 + 0.04, 0, 1),
      clamp(baseCol[1] * 1.16 + 0.04, 0, 1),
      clamp(baseCol[2] * 1.12 + 0.02, 0, 1)
    ];
    const darkCol = tintCol(baseCol, 0.78);

    // Subtle soft grass tuft around trunk root
    mb.addSphere(t.x, ty + 0.16, t.z, t.r * 0.52, 0.28, t.r * 0.52, 5, 8, tintCol(theme.rough, 0.9), true, 5, 0.65, 0.92);

    if (t.style === 'pine') {
      const trunkH = t.h * 0.34;
      mb.addSmoothCylinder(t.x, ty, t.z, t.x + tiltX * 0.3, ty + trunkH, t.z + tiltZ * 0.3,
        t.r * 0.24, t.r * 0.13, 10, theme.trunk, 0, 0.62, 0.88, 0, 0.08, false);
      // 4 soft curved bell-shaped foliage tiers
      const tiers = [
        {yf: 0.20, rf: 1.06, hf: 0.38, mix: 0.0, sw0: 0.14, sw1: 0.38},
        {yf: 0.42, rf: 0.88, hf: 0.34, mix: 0.33, sw0: 0.30, sw1: 0.58},
        {yf: 0.62, rf: 0.66, hf: 0.30, mix: 0.66, sw0: 0.48, sw1: 0.78},
        {yf: 0.80, rf: 0.42, hf: 0.25, mix: 1.0, sw0: 0.66, sw1: 0.98}
      ];
      for (const tier of tiers) {
        const yStart = ty + t.h * tier.yf;
        const cBot = mixCol(darkCol, baseCol, tier.mix * 0.7);
        const cTop = mixCol(baseCol, lightCol, tier.mix);
        mb.addSoftPineTier(
          t.x + tiltX * tier.yf, yStart, t.z + tiltZ * tier.yf,
          t.r * tier.rf, t.h * tier.hf, 12,
          cBot, cTop, tiltX * 0.28, tiltZ * 0.28,
          0.68, 1.0, tier.sw0, tier.sw1
        );
      }
    } else {
      // Fluffy cozy multi-puff canopy tree with Y-forked wooden branches
      const trunkH = t.h * 0.46;
      const topX = t.x + tiltX * 0.5, topY = ty + trunkH, topZ = t.z + tiltZ * 0.5;
      mb.addSmoothCylinder(t.x, ty, t.z, topX, topY, topZ,
        t.r * 0.24, t.r * 0.15, 10, theme.trunk, 0, 0.62, 0.86, 0, 0.14, false);
      // 2 short Y-forked branches peeking naturally into the fluffy foliage
      for (let b = 0; b < 2; b++) {
        const ba = b * Math.PI + rng() * 1.1;
        const bx = topX + Math.cos(ba) * t.r * 0.45;
        const bz = topZ + Math.sin(ba) * t.r * 0.45;
        mb.addSmoothCylinder(topX, topY - 0.55, topZ, bx, topY + 0.45, bz,
          t.r * 0.12, t.r * 0.08, 7, theme.trunk, 0, 0.72, 0.84, 0.12, 0.24, false);
      }
      // 6 overlapping smooth cotton-soft foliage puffs
      const cy = topY + t.r * 0.56;
      const puffs = [
        [0.0,  0.10,  0.0,  0.88, 0.80, 0.88, 0.55, 0.62],
        [0.54, -0.08, 0.22, 0.66, 0.58, 0.66, 0.35, 0.52],
        [-0.52, -0.06, 0.28, 0.64, 0.56, 0.64, 0.30, 0.50],
        [0.18, -0.04, -0.54, 0.68, 0.58, 0.68, 0.38, 0.54],
        [-0.36, 0.28, -0.34, 0.62, 0.55, 0.62, 0.72, 0.74],
        [0.24,  0.52,  0.14, 0.58, 0.52, 0.58, 0.96, 0.88]
      ];
      for (const [ox, oy, oz, rx, ry, rz, tintMix, sw] of puffs) {
        const cTop = mixCol(baseCol, lightCol, tintMix);
        const cBot = mixCol(darkCol, baseCol, tintMix * 0.6);
        mb.addSphere(topX + ox * t.r, cy + oy * t.r, topZ + oz * t.r,
          rx * t.r, ry * t.r, rz * t.r, 8, 12, cTop, true, 5, 0.66, 1.0, sw, cBot);
      }
    }
  }

  function addArchedBridge(mb, br, hole, theme, rng, golf) {
    const bg = golf.bridgeGeom(hole, br);
    const {rot, longAlongZ, span, width, y0, y1, archH} = bg;

    const toWorld = (across, along, y) => {
      const p = bg.toWorld(across, along);
      return [p.x, y, p.z];
    };
    const deckAt = (t) => y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * archH;
    const slopeAt = (t) => ((y1 - y0) + Math.cos(t * Math.PI) * Math.PI * archH) / (span || 1);

    // Smoothly PITCHED wooden planks following the exact arch tangent (zero jagged staircase steps!)
    const plankCount = Math.max(16, Math.round(span / 0.95));
    const plankStep = span / plankCount;
    const plankThick = 0.28;
    for (let i = 0; i < plankCount; i++) {
      const t = (i + 0.5) / plankCount;
      const along = (t - 0.5) * span;
      const yDeck = deckAt(t);
      const pitch = Math.atan(slopeAt(t));
      const pCol = tintCol(theme.bridge, 0.91 + (i % 3) * 0.048 + rng() * 0.03);
      const [wx, wy, wz] = toWorld(0, along, yDeck - plankThick * 0.5);
      const pw = longAlongZ ? width : plankStep * 0.96;
      const pd = longAlongZ ? plankStep * 0.96 : width;
      mb.addPitchedBox(wx, wy, wz, pw, plankThick, pd, rot, pitch, longAlongZ, pCol, 0, 0.76, 1.0);
    }

    // Twin curved underside timber arch stringers hugging both deck edges seamlessly
    const beamCol = tintCol(theme.bridge, 0.72);
    const beamSegs = Math.max(10, Math.round(span / 2.2));
    for (const side of [-1, 1]) {
      let prev = null;
      for (let i = 0; i <= beamSegs; i++) {
        const t = i / beamSegs;
        const along = (t - 0.5) * span;
        const cur = toWorld(side * width * 0.44, along, deckAt(t) - 0.26);
        if (prev) mb.addSmoothCylinder(prev[0], prev[1], prev[2], cur[0], cur[1], cur[2], 0.20, 0.20, 7, beamCol, 0, 0.70, 0.95, 0, 0, false);
        prev = cur;
      }
    }

    // Tapered timber support pilings with stone water collars & cross-braces
    const pierCol = tintCol(theme.bridge, 0.68);
    const collarCol = mixCol(theme.wall, theme.cliffTop, 0.45);
    const pierCount = Math.max(2, Math.round(span / 10.5));
    const sidePier = width * 0.40;
    for (let p = 1; p < pierCount; p++) {
      const t = p / pierCount;
      const along = (t - 0.5) * span;
      const yDeck = deckAt(t) - 0.20;
      const botY = hole.waterLevel - 1.9;
      const [lx, , lz] = toWorld(-sidePier, along, yDeck);
      const [rx, , rz] = toWorld(sidePier, along, yDeck);
      mb.addSmoothCylinder(lx, botY, lz, lx, yDeck, lz, 0.36, 0.26, 8, pierCol, 0, 0.58, 0.92, 0, 0, false);
      mb.addSmoothCylinder(rx, botY, rz, rx, yDeck, rz, 0.36, 0.26, 8, pierCol, 0, 0.58, 0.92, 0, 0, false);
      // Stone water collars around each piling at waterline
      mb.addSphere(lx, hole.waterLevel + 0.05, lz, 0.48, 0.26, 0.48, 5, 8, collarCol, true, 0, 0.72, 0.94);
      mb.addSphere(rx, hole.waterLevel + 0.05, rz, 0.48, 0.26, 0.48, 5, 8, collarCol, true, 0, 0.72, 0.94);
      mb.addSmoothCylinder(lx, yDeck - 0.36, lz, rx, yDeck - 0.36, rz, 0.20, 0.20, 7, pierCol, 0, 0.68, 0.94, 0, 0, false);
    }

    // Smooth curved side rails, rounded-cap timber posts & warm bridge-end lanterns!
    const postCount = Math.max(5, Math.round(span / 3.8));
    const railCol = tintCol(theme.bridge, 0.80);
    const capCol = tintCol(theme.bridge, 1.10);
    const lanternGlow = [1.0, 0.93, 0.66];
    const sideOffset = width * 0.46;
    for (const side of [-1, 1]) {
      let prevTop = null, prevMid = null;
      for (let i = 0; i <= postCount; i++) {
        const t = i / postCount;
        const along = (t - 0.5) * span;
        const yDeck = deckAt(t) - 0.06;
        const [px, py, pz] = toWorld(side * sideOffset, along, yDeck);
        const isEnd = i === 0 || i === postCount;
        const postH = isEnd ? 1.55 : 1.25;
        mb.addSmoothCylinder(px, py - 0.26, pz, px, py + postH, pz, isEnd ? 0.20 : 0.15, isEnd ? 0.17 : 0.13, 8, railCol, 0, 0.72, 0.96);
        if (isEnd) {
          mb.addSphere(px, py + postH + 0.20, pz, 0.26, 0.28, 0.26, 6, 9, lanternGlow, true, 7);
          mb.addSphere(px, py + postH + 0.46, pz, 0.32, 0.14, 0.32, 5, 9, railCol, true, 0);
        } else {
          mb.addSphere(px, py + postH + 0.08, pz, 0.19, 0.14, 0.19, 5, 8, capCol, true, 0);
        }
        const curTop = [px, py + 1.12, pz];
        const curMid = [px, py + 0.58, pz];
        if (prevTop) {
          mb.addSmoothCylinder(prevTop[0], prevTop[1], prevTop[2], curTop[0], curTop[1], curTop[2], 0.11, 0.11, 7, capCol, 0, 0.85, 1.0, 0, 0, false);
          mb.addSmoothCylinder(prevMid[0], prevMid[1], prevMid[2], curMid[0], curMid[1], curMid[2], 0.075, 0.075, 6, railCol, 0, 0.78, 0.94, 0, 0, false);
        }
        prevTop = curTop;
        prevMid = curMid;
      }
    }

    // Smooth beveled stone ramp abutments anchored seamlessly into each bank
    const stoneCol = mixCol(theme.wall, theme.cliffTop, 0.35);
    for (const [end, ey] of [[-0.5, y0], [0.5, y1]]) {
      const [ex, , ez] = toWorld(0, end * (span + 0.5), ey);
      mb.addSphere(ex, ey - 0.36, ez, width * 0.54, 0.48, 1.25, 6, 10, stoneCol, true, 0, 0.70, 0.96);
    }
  }

  // Smooth Polar Rounded Floating Island for Archipelago holes (ZERO jagged sawtooth cliffs!)
  function addArchipelagoIsland(mb, isl, hole, theme, rng, golf) {
    const rot = isl.rot || 0;
    const cs = Math.cos(rot), sn = Math.sin(rot);
    const segs = 48;
    const radRings = 8;
    const elevFn = golf.terrainElevationAt || golf.elevationAt;
    const gradFn = golf.terrainGradientAt || golf.gradientAt;
    const sampleTop = (rFrac, ang) => {
      const lx = Math.cos(ang) * isl.rx * rFrac;
      const lz = Math.sin(ang) * isl.rz * rFrac;
      const wx = isl.x + lx * cs - lz * sn;
      const wz = isl.z + lx * sn + lz * cs;
      // Keep island top gently domed near rim instead of dropping abruptly before the skirt
      const rawY = elevFn(hole, wx, wz);
      const y = Math.max(hole.waterLevel + 0.55, rawY);
      const g = gradFn(hole, wx, wz);
      const nl = Math.hypot(-g.dhdx, 1, -g.dhdz) || 1;
      const shade = clamp(0.95 + y * 0.022, 0.88, 1.06);
      return {
        p: [wx, y, wz],
        n: [-g.dhdx / nl, 1 / nl, -g.dhdz / nl],
        c: [theme.rough[0] * shade, theme.rough[1] * shade, theme.rough[2] * shade],
        ao: clamp(0.88 + (y - hole.waterLevel) * 0.05, 0.78, 1.0)
      };
    };

    const center = sampleTop(0, 0);
    let prev = null;
    for (let r = 1; r <= radRings; r++) {
      const rf = r / radRings;
      const cur = [];
      for (let i = 0; i <= segs; i++) cur.push(sampleTop(rf, (i / segs) * Math.PI * 2));
      if (r === 1) {
        for (let i = 0; i < segs; i++) {
          const a = cur[i + 1], b = cur[i];
          mb.tri(center.p, a.p, b.p, [center.c, a.c, b.c], 0, false, center.n, a.n, b.n, center.ao, a.ao, b.ao);
        }
      } else {
        for (let i = 0; i < segs; i++) {
          const p0 = prev[i], p1 = prev[i + 1], q0 = cur[i], q1 = cur[i + 1];
          mb.tri(p0.p, p1.p, q1.p, [p0.c, p1.c, q1.c], 0, false, p0.n, p1.n, q1.n, p0.ao, p1.ao, q1.ao);
          mb.tri(p0.p, q1.p, q0.p, [p0.c, q1.c, q0.c], 0, false, p0.n, q1.n, q0.n, p0.ao, q1.ao, q0.ao);
        }
      }
      prev = cur;
    }

    // Overhanging Turf Cushion Lip + Smooth Terraced Cliff Rings around the entire rounded perimeter!
    const lipGreen = tintCol(theme.rough, 0.96);
    const lipUnder = tintCol(theme.rough, 0.78);
    const cliffMid = mixCol(theme.cliffTop, theme.cliffBottom, 0.45);
    const skirt = [[], [], [], [], [], []];
    for (let i = 0; i <= segs; i++) {
      const ang = (i / segs) * Math.PI * 2;
      const topPt = prev[i];
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const oxL = ca / (isl.rx || 1), ozL = sa / (isl.rz || 1);
      const ol = Math.hypot(oxL, ozL) || 1;
      const nxL = oxL / ol, nzL = ozL / ol;
      const ox = nxL * cs - nzL * sn;
      const oz = nxL * sn + nzL * cs;
      const y0 = topPt.p[1];
      const px = topPt.p[0], pz = topPt.p[2];
      skirt[0].push({p: [px, y0, pz], n: [ox * 0.25, 0.96, oz * 0.25], c: lipGreen, ao: 1.0});
      skirt[1].push({p: [px + ox * 0.72, y0 - 0.30, pz + oz * 0.72], n: [ox * 0.86, 0.50, oz * 0.86], c: lipGreen, ao: 0.96});
      skirt[2].push({p: [px + ox * 0.22, y0 - 0.98, pz + oz * 0.22], n: [ox * 0.78, -0.62, oz * 0.78], c: lipUnder, ao: 0.66});
      skirt[3].push({p: [px - ox * 0.04, Math.min(y0 - 1.9, hole.waterLevel + 0.15), pz - oz * 0.04], n: [ox * 0.98, 0.15, oz * 0.98], c: theme.cliffTop, ao: 0.88});
      skirt[4].push({p: [px - ox * 0.52, hole.waterLevel - 1.4, pz - oz * 0.52], n: [ox * 0.98, -0.15, oz * 0.98], c: cliffMid, ao: 0.74});
      skirt[5].push({p: [px - ox * 1.45, hole.waterLevel - 4.2, pz - oz * 1.45], n: [ox * 0.92, -0.38, oz * 0.92], c: theme.cliffBottom, ao: 0.56});
    }
    for (let r = 0; r < skirt.length - 1; r++) {
      const ra = skirt[r], rb = skirt[r + 1];
      for (let i = 0; i < segs; i++) {
        const a = ra[i], b = rb[i], c = rb[i + 1], d = ra[i + 1];
        mb.tri(a.p, c.p, b.p, [a.c, c.c, b.c], 0, false, a.n, c.n, b.n, a.ao, c.ao, b.ao);
        mb.tri(a.p, d.p, c.p, [a.c, d.c, c.c], 0, false, a.n, d.n, c.n, a.ao, d.ao, c.ao);
      }
    }
  }

  // --- Phase 5 Soft Sculpted Minimal 3D Trap Static Builders (ZERO boxy 90-degree cubes!) ---
  function addStaticTraps(mb, hole, theme, rng, golf) {
    const elev = (x, z) => (golf.terrainElevationAt ? golf.terrainElevationAt(hole, x, z) : golf.elevationAt(hole, x, z));

    // 1. Pinball Mushroom Bumper Brass Bases (fluted stems + spotted caps animate dynamically for Squash & Stretch!)
    if (hole.bumpers && hole.bumpers.length) {
      const brass = [0.89, 0.74, 0.42];
      const stone = tintCol(theme.wall, 0.88);
      for (const b of hole.bumpers) {
        const y = elev(b.x, b.z);
        const r = b.r || 2.2;
        mb.addLathe(b.x, y - 0.08, b.z, [
          [0.0, r * 0.94], [0.16, r * 0.92], [0.28, r * 0.82], [0.34, r * 0.72]
        ], 16, stone, brass, 3, 0.70, 0.96);
      }
    }

    // 2. Organic Multi-Lobed Sticky Mud Pools (wavy silhouette + wet rim + rim pebbles & tiny reeds!)
    if (hole.mudPatches && hole.mudPatches.length) {
      const mudCol = theme.mud || [0.46, 0.32, 0.22];
      const mudDeep = tintCol(mudCol, 0.78);
      const rimCol = tintCol(mudCol, 1.24);
      const reedCol = tintCol(theme.treeB, 0.92);
      for (const m of hole.mudPatches) {
        const rim = {...m, rx: m.rx + 0.72, rz: m.rz + 0.72};
        mb.addConformedEllipse(hole, rim, 0.14, 34, 3, rimCol, 0, golf, 0.86, 0.96);
        mb.addConformedEllipse(hole, m, 0.20, 36, 6, mudCol, 3, golf, 0.68, 0.94);
        // 2 offset organic side lobes so it reads as a natural puddle rather than a rigid oval
        const rot = m.rot || 0, cs = Math.cos(rot), sn = Math.sin(rot);
        for (const [ox, oz, s] of [[0.42, 0.25, 0.62], [-0.40, -0.22, 0.58]]) {
          const lx = ox * m.rx, lz = oz * m.rz;
          const lobe = {
            x: m.x + lx * cs - lz * sn,
            z: m.z + lx * sn + lz * cs,
            rx: m.rx * s, rz: m.rz * s, rot: rot + ox
          };
          mb.addConformedEllipse(hole, lobe, 0.19, 24, 3, mudDeep, 3, golf, 0.72, 0.94);
        }
        // Rim pebbles & tiny swaying reeds around edge
        for (let k = 0; k < 4; k++) {
          const a = k * 1.55 + rng() * 0.45;
          const lx = Math.cos(a) * (m.rx + 0.45), lz = Math.sin(a) * (m.rz + 0.45);
          const wx = m.x + lx * cs - lz * sn, wz = m.z + lx * sn + lz * cs;
          const wy = elev(wx, wz);
          if (k % 2 === 0) {
            mb.addSphere(wx, wy + 0.12, wz, 0.48, 0.26, 0.38, 5, 8, tintCol(theme.wall, 0.92), true, 0, 0.76, 1.0);
          } else {
            mb.addSmoothCylinder(wx, wy, wz, wx + 0.18, wy + 1.25, wz - 0.12, 0.08, 0.04, 5, reedCol, 5, 0.75, 1.0, 0, 0.45);
            mb.addSphere(wx + 0.18, wy + 1.12, wz - 0.12, 0.11, 0.24, 0.11, 5, 6, mudCol, true, 5, 0.85, 1.0, 0.45);
          }
        }
      }
    }

    // 3. Cushioned 3D Sport-Minimal Boost Pads (beveled side curbs + glowing corner pegs, zero cliff clipping!)
    if (hole.boostPads && hole.boostPads.length) {
      const frameCol = [0.16, 0.30, 0.28];
      const deckCol = [0.15, 0.45, 0.39];
      const curbCol = [0.94, 0.91, 0.83];
      const pegCol = [0.42, 0.98, 0.76];
      for (const pad of hole.boostPads) {
        const outer = {...pad, w: pad.w + 0.85, d: pad.d + 0.85};
        mb.addConformedRoundedRect(hole, outer, 0.18, 1.35, frameCol, 0, golf);
        mb.addConformedRoundedRect(hole, pad, 0.23, 1.0, deckCol, 3, golf);
        // Sculpted smooth rounded side curbs & glowing light pegs hugging the terrain slope
        const rot = pad.rot || 0, cs = Math.cos(rot), sn = Math.sin(rot);
        const hw = pad.w * 0.52, hd = pad.d * 0.44;
        const toW = (lx, lz) => {
          const wx = pad.x + lx * cs - lz * sn;
          const wz = pad.z + lx * sn + lz * cs;
          return [wx, elev(wx, wz) + 0.26, wz];
        };
        for (const side of [-1, 1]) {
          const segs = 5;
          let prev = null;
          for (let i = 0; i <= segs; i++) {
            const lz = lerp(-hd, hd, i / segs);
            const cur = toW(side * hw, lz);
            if (prev) mb.addSmoothCylinder(prev[0], prev[1], prev[2], cur[0], cur[1], cur[2], 0.20, 0.20, 7, curbCol, 3, 0.80, 1.0, 0, 0, false);
            if (i === 0 || i === segs || i === Math.floor(segs / 2)) {
              mb.addSphere(cur[0], cur[1] + 0.14, cur[2], 0.22, 0.18, 0.22, 5, 8, pegCol, true, 7);
            }
            prev = cur;
          }
        }
      }
    }

    // 4. Sculpted Minimalist Wind Fan Housings (lathed ceramic stand + smooth Torus shroud + rear motor dome!)
    if (hole.fans && hole.fans.length) {
      const ceramic = [0.96, 0.96, 0.94];
      const ceramicLow = [0.85, 0.88, 0.90];
      const skyRim = [0.46, 0.83, 0.93];
      for (const f of hole.fans) {
        const fy = elev(f.x, f.z);
        const fx = Math.sin(f.angle), fz = -Math.cos(f.angle);
        // Sculpted tapered ceramic pedestal base
        mb.addLathe(f.x, fy - 0.08, f.z, [
          [0.0, 1.15], [0.22, 1.08], [0.55, 0.72], [1.45, 0.42], [2.15, 0.48]
        ], 14, ceramicLow, ceramic, 3, 0.68, 0.98);
        // Smooth 3D Torus shroud ring facing f.angle + pastel sky accent inner rim
        const hubY = fy + 2.65;
        mb.addTorus(f.x, hubY, f.z, 1.72, 0.28, 22, 8, f.angle, ceramic, 3, 0.78, 1.0, 0, Math.PI * 2, ceramicLow);
        mb.addTorus(f.x + fx * 0.14, hubY, f.z + fz * 0.14, 1.56, 0.13, 20, 7, f.angle, skyRim, 3, 0.86, 1.0);
        // Rear motor dome & nose cone
        mb.addSphere(f.x - fx * 0.36, hubY, f.z - fz * 0.36, 0.66, 0.66, 0.66, 8, 12, ceramic, true, 3, 0.78, 1.0, 0, ceramicLow);
        mb.addSphere(f.x + fx * 0.22, hubY, f.z + fz * 0.22, 0.48, 0.48, 0.48, 7, 10, skyRim, true, 3, 0.88, 1.0);
      }
    }

    // 5. Sculpted 3D Stone Torus Warp Portal Arches (full standing rounded ring arch + keystone crystal!)
    if (hole.portals && hole.portals.length) {
      const stoneTop = [0.95, 0.93, 0.89];
      const stoneLow = [0.80, 0.78, 0.75];
      for (const pt of hole.portals) {
        const col = hexToRgb(pt.color || '#38bdf8');
        const hi = mixCol(col, [1, 1, 1], 0.45);
        const r = pt.r || 2.5;
        const pairs = [
          [pt.ax, pt.az, pt.exitAngleA ?? 0],
          [pt.bx, pt.bz, pt.exitAngleB ?? 0]
        ];
        for (const [px, pz, rotY] of pairs) {
          const py = elev(px, pz);
          // Beveled circular stone base plinth
          mb.addLathe(px, py - 0.06, pz, [
            [0.0, r * 1.16], [0.18, r * 1.12], [0.30, r * 0.92]
          ], 22, stoneLow, stoneTop, 0, 0.72, 0.98);
          mb.addConformedRing(hole, px, pz, r * 0.64, r * 0.86, 0.24, 24, col, 7, golf);
          // Full standing 3D sculpted stone Torus Arch rising above the plinth!
          const archCy = py + r * 0.92;
          mb.addTorus(px, archCy, pz, r * 0.94, 0.32, 24, 9, rotY, stoneTop, 0, 0.74, 1.0, -0.22, Math.PI + 0.22, stoneLow);
          mb.addTorus(px, archCy, pz, r * 0.76, 0.12, 22, 7, rotY, hi, 7, 0.92, 1.0, -0.1, Math.PI + 0.1);
          // Glowing keystone gem at crown of the portal arch
          mb.addSphere(px, archCy + r * 0.96, pz, 0.36, 0.46, 0.36, 7, 10, hi, true, 7);
        }
      }
    }

    // 6. Ghibli-Style Sculpted Clay Windmill Towers (semicircular archway + lathed tapered tower + bell dome roof!)
    if (hole.windmills && hole.windmills.length) {
      const plasterTop = [0.98, 0.95, 0.90];
      const plasterBot = [0.90, 0.85, 0.78];
      const stoneCol = mixCol(theme.wall, plasterBot, 0.45);
      const roofBot = [0.85, 0.39, 0.33];
      const roofTop = [0.96, 0.54, 0.44];
      const brass = [0.94, 0.78, 0.40];
      const woodCol = tintCol(theme.bridge, 0.82);
      for (const wm of hole.windmills) {
        const rot = wm.rot || 0;
        const cs = Math.cos(rot), sn = Math.sin(rot);
        const base = elev(wm.x, wm.z);
        const w = wm.width || 10.5;
        const d = wm.depth || 3.5;
        const passW = wm.passWidth || 4.0;
        const pillarW = (w - passW) * 0.5;
        const h = wm.h || 7.4;
        const toW = (lx, ly, lz) => [wm.x + lx * cs - lz * sn, base + ly, wm.z + lx * sn + lz * cs];

        // Twin rounded stone/plaster side piers flanking the doorway
        for (const side of [-1, 1]) {
          const lx = side * (passW * 0.5 + pillarW * 0.52);
          const [px, , pz] = toW(lx, 0, 0);
          mb.addLathe(px, base - 0.15, pz, [
            [0.0, pillarW * 0.58], [0.8, pillarW * 0.54], [3.6, pillarW * 0.46], [4.5, pillarW * 0.44]
          ], 14, stoneCol, plasterTop, 0, 0.70, 0.98);
        }
        // Sculpted Semicircular Stone Archway framing the open center tunnel!
        const archR = passW * 0.54;
        mb.addTorus(wm.x, base + 2.45, wm.z, archR, 0.52, 16, 8, rot, stoneCol, 0, 0.76, 0.98, 0, Math.PI, plasterBot);

        // Smooth lathed tapered circular windmill upper tower sitting cleanly above the archway!
        const towerR = Math.min(w * 0.40, 3.8);
        mb.addLathe(wm.x, base + 3.55, wm.z, [
          [0.0, towerR * 1.06], [0.5, towerR * 1.02], [2.4, towerR * 0.86], [3.95, towerR * 0.78]
        ], 20, plasterBot, plasterTop, 0, 0.78, 1.0);

        // Soft Bell-Curved Terracotta Dome Roof + Brass Finial Orb!
        mb.addLathe(wm.x, base + h - 0.05, wm.z, [
          [0.0, towerR * 0.96], [0.35, towerR * 0.92], [1.15, towerR * 0.64], [2.05, towerR * 0.28], [2.55, 0.06]
        ], 20, roofBot, roofTop, 0, 0.82, 1.0);
        mb.addSphere(wm.x, base + h + 2.68, wm.z, 0.36, 0.36, 0.36, 7, 10, brass, true, 3);

        // Cozy round wooden-framed porthole window on the back & brass front hub socket
        const [bx, by, bz] = toW(0, 5.45, -towerR * 0.84);
        mb.addSphere(bx, by, bz, 0.58, 0.58, 0.24, 7, 10, woodCol, true, 0);
        mb.addSphere(bx - sn * 0.14, by, bz - cs * 0.14, 0.40, 0.40, 0.20, 6, 8, [0.99, 0.93, 0.68], true, 7);

        const [hx, hy, hz] = toW(0, 5.15, d * 0.56);
        mb.addSmoothCylinder(wm.x, base + 5.15, wm.z, hx, hy, hz, 0.48, 0.38, 10, woodCol, 0, 0.78, 0.98);
        mb.addSphere(hx, hy, hz, 0.64, 0.64, 0.46, 8, 12, brass, true, 3, 0.86, 1.0);
      }
    }

    // 7. Moving Gate Recessed Twin Stone Floor Rails + Rounded Brass-Capped End Bollards
    if (hole.movingWalls && hole.movingWalls.length) {
      const railCol = [0.24, 0.30, 0.33];
      const stoneCol = tintCol(theme.wall, 0.92);
      const brass = [0.95, 0.82, 0.46];
      for (const mw of hole.movingWalls) {
        const dx = mw.x2 - mw.x1, dz = mw.z2 - mw.z1;
        const len = Math.hypot(dx, dz) || 1;
        const ux = dx / len, uz = dz / len;
        const px = -uz, pz = ux;
        const hl = mw.halfLen || 4.5;
        const ax = mw.x1 - ux * hl, az = mw.z1 - uz * hl;
        const bx = mw.x2 + ux * hl, bz = mw.z2 + uz * hl;
        const segs = 10;
        for (const off of [-0.46, 0.46]) {
          for (let k = 0; k < segs; k++) {
            const t0 = k / segs, t1 = (k + 1) / segs;
            const x0 = lerp(ax, bx, t0) + px * off, z0 = lerp(az, bz, t0) + pz * off;
            const x1 = lerp(ax, bx, t1) + px * off, z1 = lerp(az, bz, t1) + pz * off;
            const y0 = elev(x0, z0) + 0.14;
            const y1 = elev(x1, z1) + 0.14;
            mb.addSmoothCylinder(x0, y0, z0, x1, y1, z1, 0.16, 0.16, 6, railCol, 0, 0.72, 0.92, 0, 0, false);
          }
        }
        for (const [ex, ez] of [[ax, az], [bx, bz]]) {
          const ey = elev(ex, ez);
          mb.addLathe(ex, ey - 0.05, ez, [[0, 0.56], [0.42, 0.48], [0.68, 0.34]], 10, stoneCol, stoneCol, 0, 0.74, 0.98);
          mb.addSphere(ex, ey + 0.74, ez, 0.34, 0.24, 0.34, 6, 8, brass, true, 3);
        }
      }
    }
  }

  function addDetailedWall(mb, w, hole, theme, rng, golf) {
    const len = Math.hypot(w.x2 - w.x1, w.z2 - w.z1);
    const ux = (w.x2 - w.x1) / (len || 1), uz = (w.z2 - w.z1) / (len || 1);
    const px = -uz, pz = ux;

    if (w.kind === 'wood') {
      // Curved row of individual rounded timber pilings (iconic TPC Sawgrass #17 bulkhead!)
      const count = Math.max(16, Math.round(len / 0.82));
      for (let i = 0; i <= count; i++) {
        const t = i / count;
        const arcBow = Math.sin(t * Math.PI) * 1.6; // gently curves along the front edge of the island
        const lx = lerp(w.x1, w.x2, t) + px * arcBow;
        const lz = lerp(w.z1, w.z2, t) + pz * arcBow;
        const botY = hole.waterLevel - 1.1;
        const topY = hole.waterLevel + 1.05 + (rng() - 0.5) * 0.22;
        const logCol = tintCol(theme.bridge, 0.80 + rng() * 0.22);
        mb.addSmoothCylinder(lx, botY, lz, lx, topY, lz, 0.44, 0.40, 8, logCol, 0, 0.62, 0.95);
        mb.addSphere(lx, topY, lz, 0.40, 0.14, 0.40, 5, 8, tintCol(logCol, 1.08), true, 0);
      }
      return;
    }

    // Stacked rounded cobblestones with moss tufts (iconic St. Andrews #17 Road Hole stone wall!)
    const cols = Math.max(8, Math.round(len / 1.45));
    const rows = Math.max(2, Math.round(w.h / 0.85));
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const t = (c + (r % 2 ? 0.5 : 0.25)) / cols;
        if (t > 1) continue;
        const sx = lerp(w.x1, w.x2, t) + px * (rng() - 0.5) * 0.18;
        const sz = lerp(w.z1, w.z2, t) + pz * (rng() - 0.5) * 0.18;
        const gy = golf.elevationAt(hole, sx, sz);
        const sy = gy + 0.35 + r * 0.72;
        const stoneCol = tintCol(theme.wall, 0.84 + rng() * 0.22);
        const ao = r === 0 ? 0.72 : 0.92;
        mb.addSphere(sx, sy, sz, 0.82 + rng() * 0.18, 0.46 + rng() * 0.08, 0.68 + rng() * 0.14,
          6, 9, stoneCol, true, 0, ao * 0.85, 1.0);
      }
    }
    // Cozy moss tufts resting on top of the stone wall
    for (let m = 0; m < 4; m++) {
      const t = 0.15 + m * 0.23 + rng() * 0.06;
      const mx = lerp(w.x1, w.x2, t), mz = lerp(w.z1, w.z2, t);
      const my = golf.elevationAt(hole, mx, mz) + rows * 0.72 + 0.22;
      mb.addSphere(mx, my, mz, 0.65, 0.25, 0.52, 5, 8, theme.treeB, true, 5, 0.80, 1.0, 0.2);
    }
  }

  function addTeeSignpost(mb, hole, theme, golf) {
    const rot = hole.teeBox?.rot || 0;
    const cs = Math.cos(rot), sn = Math.sin(rot);
    const sx = hole.tee.x - 6.8 * cs + 2.4 * sn;
    const sz = hole.tee.z - 6.8 * sn - 2.4 * cs;
    if (golf.surfaceAt(hole, sx, sz) === 'water' || !golf.inBounds(hole, sx, sz)) return;
    const sy = golf.elevationAt(hole, sx, sz);
    const wood = tintCol(theme.trunk, 1.06);
    const cream = [0.97, 0.94, 0.86];
    const green = theme.greenA;
    // Two slim wooden posts + warm angled cream signboard + tiny sage accent
    mb.addSmoothCylinder(sx - 0.65 * cs, sy, sz - 0.65 * sn, sx - 0.65 * cs, sy + 2.0, sz - 0.65 * sn, 0.11, 0.09, 7, wood, 0, 0.70, 0.96);
    mb.addSmoothCylinder(sx + 0.65 * cs, sy, sz + 0.65 * sn, sx + 0.65 * cs, sy + 2.0, sz + 0.65 * sn, 0.11, 0.09, 7, wood, 0, 0.70, 0.96);
    mb.addBox(sx, sy + 1.15, sz, 1.85, 1.05, 0.22, rot, wood, 0, 0.84, 1.0);
    mb.addBox(sx, sy + 1.24, sz, 1.62, 0.85, 0.26, rot, cream, 0, 0.92, 1.0);
    mb.addBox(sx, sy + 1.76, sz, 1.56, 0.22, 0.28, rot, green, 0, 0.94, 1.0);
  }

  // --- Static Hole Diorama Geometry Generator (Phase 2 Soft & Detailed!) ---
  function buildHoleMesh(hole, golf) {
    const theme = golf.themes[hole.course] || golf.themes.beginner;
    const rng = makeRng(hole.id);
    const mb = new MeshBuilder();
    const b = hole.bounds;
    const cx = (b.minX + b.maxX) * 0.5;
    const cz = (b.minZ + b.maxZ) * 0.5;
    const hx = (b.maxX - b.minX) * 0.5;
    const hz = (b.maxZ - b.minZ) * 0.5;
    const isArch = hole.islandMode === 'archipelago';
    const cornerR = isArch ? 0 : Math.min(13, hx * 0.34, hz * 0.26);

    const nx = 72, nz = 104;
    const posX = new Float32Array((nx + 1) * (nz + 1));
    const posZ = new Float32Array((nx + 1) * (nz + 1));
    const heights = new Float32Array((nx + 1) * (nz + 1));
    const norms = new Float32Array((nx + 1) * (nz + 1) * 3);
    const cols = new Float32Array((nx + 1) * (nz + 1) * 3);
    const aos = new Float32Array((nx + 1) * (nz + 1));

    const seabedCol = [
      theme.bunker[0] * 0.88,
      theme.bunker[1] * 0.90,
      theme.bunker[2] * 0.86
    ];

    if (isArch && hole.landIslands && hole.landIslands.length) {
      // Sculpt buttery-smooth rounded polar floating islands (ZERO jagged grid cliff triangles!)
      for (const isl of hole.landIslands) {
        addArchipelagoIsland(mb, isl, hole, theme, rng, golf);
      }
    } else {
      for (let j = 0; j <= nz; j++) {
        const v = j / nz;
        for (let i = 0; i <= nx; i++) {
          const u = i / nx;
          const idx = j * (nx + 1) + i;
          const [x, z] = mapRoundedIsland(u * 2 - 1, v * 2 - 1, cx, cz, hx, hz, cornerR);
          posX[idx] = x;
          posZ[idx] = z;
          // Sample terrain WITHOUT bridge override so creeks stay cleanly dipped under arched bridges!
          const y = golf.terrainElevationAt ? golf.terrainElevationAt(hole, x, z) : golf.elevationAt(hole, x, z);
          heights[idx] = y;
          const g = golf.terrainGradientAt ? golf.terrainGradientAt(hole, x, z) : golf.gradientAt(hole, x, z);
          const nl = Math.hypot(-g.dhdx, 1, -g.dhdz) || 1;
          norms[idx * 3] = -g.dhdx / nl;
          norms[idx * 3 + 1] = 1 / nl;
          norms[idx * 3 + 2] = -g.dhdz / nl;

          const sub = clamp((hole.waterLevel + 0.4 - y) / 1.25, 0, 1);
          const shade = clamp(0.95 + y * 0.022, 0.88, 1.06);
          cols[idx * 3] = lerp(theme.rough[0] * shade, seabedCol[0], sub);
          cols[idx * 3 + 1] = lerp(theme.rough[1] * shade, seabedCol[1], sub);
          cols[idx * 3 + 2] = lerp(theme.rough[2] * shade, seabedCol[2], sub);
          aos[idx] = clamp(0.84 + (y - hole.waterLevel) * 0.08, 0.72, 1.0);
        }
      }

      for (let j = 0; j < nz; j++) {
        for (let i = 0; i < nx; i++) {
          const i00 = j * (nx + 1) + i;
          const i10 = i00 + 1;
          const i01 = i00 + (nx + 1);
          const i11 = i01 + 1;
          const p00 = [posX[i00], heights[i00], posZ[i00]];
          const p10 = [posX[i10], heights[i10], posZ[i10]];
          const p01 = [posX[i01], heights[i01], posZ[i01]];
          const p11 = [posX[i11], heights[i11], posZ[i11]];
          const n00 = [norms[i00 * 3], norms[i00 * 3 + 1], norms[i00 * 3 + 2]];
          const n10 = [norms[i10 * 3], norms[i10 * 3 + 1], norms[i10 * 3 + 2]];
          const n01 = [norms[i01 * 3], norms[i01 * 3 + 1], norms[i01 * 3 + 2]];
          const n11 = [norms[i11 * 3], norms[i11 * 3 + 1], norms[i11 * 3 + 2]];
          const c00 = [cols[i00 * 3], cols[i00 * 3 + 1], cols[i00 * 3 + 2]];
          const c10 = [cols[i10 * 3], cols[i10 * 3 + 1], cols[i10 * 3 + 2]];
          const c01 = [cols[i01 * 3], cols[i01 * 3 + 1], cols[i01 * 3 + 2]];
          const c11 = [cols[i11 * 3], cols[i11 * 3 + 1], cols[i11 * 3 + 2]];
          mb.tri(p00, p01, p11, [c00, c01, c11], 0, false, n00, n01, n11, aos[i00], aos[i01], aos[i11]);
          mb.tri(p00, p11, p10, [c00, c11, c10], 0, false, n00, n11, n10, aos[i00], aos[i11], aos[i10]);
        }
      }
    }

    // Soft Rounded Diorama Skirt: Overhanging Turf Cushion Lip + Smooth Terraced Cliff Walls!
    if (!isArch) {
      const perim = [];
      for (let i = 0; i < nx; i++) { const k = nz * (nx + 1) + i; perim.push([posX[k], heights[k], posZ[k]]); }
      for (let j = nz; j > 0; j--) { const k = j * (nx + 1) + nx; perim.push([posX[k], heights[k], posZ[k]]); }
      for (let i = nx; i > 0; i--) { const k = i; perim.push([posX[k], heights[k], posZ[k]]); }
      for (let j = 0; j < nz; j++) { const k = j * (nx + 1); perim.push([posX[k], heights[k], posZ[k]]); }

      const m = perim.length;
      const outDirs = [];
      for (let k = 0; k < m; k++) {
        const prev = perim[(k - 1 + m) % m];
        const next = perim[(k + 1) % m];
        // South edge walks +X (outward = +Z), East walks -Z (outward = +X) -> outward normal is (-tz, +tx)
        const tx = next[0] - prev[0], tz = next[2] - prev[2];
        const tl = Math.hypot(tx, tz) || 1;
        outDirs.push([-tz / tl, tx / tl]);
      }

      const lipGreen = tintCol(theme.rough, 0.96);
      const lipUnder = tintCol(theme.rough, 0.80);
      const cliffMidCol = mixCol(theme.cliffTop, theme.cliffBottom, 0.45);
      const rings = [[], [], [], [], [], []];

      for (let k = 0; k < m; k++) {
        const p = perim[k];
        const [ox, oz] = outDirs[k];
        const y0 = p[1];
        const isWet = y0 < hole.waterLevel + 0.15;
        const turfTop = isWet ? seabedCol : lipGreen;
        const turfBot = isWet ? tintCol(seabedCol, 0.85) : lipUnder;
        const lipPush = isWet ? 0.15 : 0.72;
        rings[0].push({p: [p[0], y0, p[2]], n: [ox * 0.25, 0.96, oz * 0.25], c: turfTop, ao: 1.0});
        rings[1].push({p: [p[0] + ox * lipPush, y0 - 0.34, p[2] + oz * lipPush], n: [ox * 0.86, 0.50, oz * 0.86], c: turfTop, ao: 0.96});
        rings[2].push({p: [p[0] + ox * 0.14, y0 - 1.08, p[2] + oz * 0.14], n: [ox * 0.78, -0.62, oz * 0.78], c: turfBot, ao: 0.66});
        rings[3].push({p: [p[0] - ox * 0.06, Math.min(y0 - 2.2, -1.6), p[2] - oz * 0.06], n: [ox * 0.98, 0.16, oz * 0.98], c: theme.cliffTop, ao: 0.88});
        rings[4].push({p: [p[0] - ox * 0.55, -3.5, p[2] - oz * 0.55], n: [ox * 0.98, -0.16, oz * 0.98], c: cliffMidCol, ao: 0.76});
        rings[5].push({p: [p[0] - ox * 1.45, -7.2, p[2] - oz * 1.45], n: [ox * 0.92, -0.38, oz * 0.92], c: theme.cliffBottom, ao: 0.58});
      }

      for (let r = 0; r < rings.length - 1; r++) {
        const ra = rings[r], rb = rings[r + 1];
        for (let k = 0; k < m; k++) {
          const kn = (k + 1) % m;
          const a = ra[k], bPt = rb[k], c = rb[kn], d = ra[kn];
          mb.tri(a.p, bPt.p, c.p, [a.c, bPt.c, c.c], 0, false, a.n, bPt.n, c.n, a.ao, bPt.ao, c.ao);
          mb.tri(a.p, c.p, d.p, [a.c, c.c, d.c], 0, false, a.n, c.n, d.n, a.ao, c.ao, d.ao);
        }
      }

      // Scatter smooth coastal stones nestled securely on the rounded island grass edge
      const rockStep = Math.floor(m / 9);
      for (let k = 6; k < m; k += rockStep) {
        const p = perim[k];
        if (p[1] > hole.waterLevel + 0.25) {
          const [ox, oz] = outDirs[k];
          const rx = p[0] - ox * 2.1, rz = p[2] - oz * 2.1;
          if (golf.surfaceAt(hole, rx, rz) === 'rough') {
            addPebbleCluster(mb, rx, golf.elevationAt(hole, rx, rz) - 0.12, rz, 0.9 + rng() * 0.45, theme, rng);
          }
        }
      }
    }

    // Conformed Fairways (mat = 1 mowed stripes)
    for (const f of hole.fairways) {
      if (f.type === 'capsule') mb.addConformedCapsule(hole, f, 0.09, theme.fairwayA, 1, golf);
      else if (f.type === 'ellipse') mb.addConformedEllipse(hole, f, 0.09, 40, 5, theme.fairwayA, 1, golf);
    }

    // Rounded Tee Box + Stylized Tee Markers + Mini 3D Hole Signpost
    if (hole.teeBox) {
      mb.addConformedRoundedRect(hole, hole.teeBox, 0.13, 2.2, theme.tee, 1, golf);
      const rot = hole.teeBox.rot || 0;
      const cs = Math.cos(rot), sn = Math.sin(rot);
      for (const side of [-3.5, 3.5]) {
        const mx = hole.tee.x + side * cs;
        const mz = hole.tee.z + side * sn;
        const my = golf.elevationAt(hole, mx, mz) + 0.10;
        mb.addSmoothCylinder(mx, my, mz, mx, my + 0.32, mz, 0.24, 0.18, 8, theme.trunk, 0, 0.72, 0.95);
        mb.addSphere(mx, my + 0.44, mz, 0.34, 0.32, 0.34, 7, 10, [0.99, 0.95, 0.84], true, 3, 0.86, 1.0);
      }
      addTeeSignpost(mb, hole, theme, golf);
    }

    // Velvety Green Fringe + Smooth Green (mat = 2)
    if (hole.green) {
      const fringe = {...hole.green, rx: hole.green.rx + 1.25, rz: hole.green.rz + 1.25};
      mb.addConformedEllipse(hole, fringe, 0.12, 48, 3, theme.fairwayB, 0, golf);
      mb.addConformedEllipse(hole, hole.green, 0.15, 48, 6, theme.greenA, 2, golf);
    }

    // Sculpted Bunkers with Raked Sand Ripples (mat = 4) + soft interior AO
    const lipCol = [
      Math.min(1, theme.bunker[0] * 1.03),
      Math.min(1, theme.bunker[1] * 1.02),
      Math.min(1, theme.bunker[2] * 1.01)
    ];
    for (const bk of hole.bunkers) {
      const rim = {...bk, rx: bk.rx + 0.65, rz: bk.rz + 0.65};
      mb.addConformedEllipse(hole, rim, 0.21, 38, 4, lipCol, 0, golf, 0.94, 0.98);
      mb.addConformedEllipse(hole, bk, 0.28, 38, 8, theme.bunker, 4, golf, 0.82, 0.98);
    }

    // Deep 3D Recessed Cup with Pure-White Plastic Sleeve Rim
    const cupY = golf.elevationAt(hole, hole.cup.x, hole.cup.z);
    mb.addConformedRing(hole, hole.cup.x, hole.cup.z, golf.CUP_RADIUS * 0.88, golf.CUP_RADIUS + 0.24, 0.19, 28, [0.97, 0.98, 0.99], 0, golf);
    mb.addSmoothCylinder(hole.cup.x, cupY - 0.65, hole.cup.z, hole.cup.x, cupY + 0.18, hole.cup.z,
      golf.CUP_RADIUS * 0.88, golf.CUP_RADIUS * 0.88, 20, [0.92, 0.94, 0.95], 0, 0.55, 0.92, 0, 0, false);
    mb.addDisc(hole.cup.x, cupY + 0.18, hole.cup.z, golf.CUP_RADIUS * 0.84, golf.CUP_RADIUS * 0.84, 24, [0.10, 0.13, 0.15], 0, 0.55);

    // Arched Wooden Plank Bridges (bank-anchored + solid piers into water — never sunken!)
    for (const br of hole.bridges) {
      addArchedBridge(mb, br, hole, theme, rng, golf);
    }

    // Stacked Cobblestone Walls (h5, h11) & Curved Timber Pilings (h7)
    for (const w of hole.walls) {
      addDetailedWall(mb, w, hole, theme, rng, golf);
    }

    // Phase 4 Static Trap Bases (bumpers, mud, boost pads, fan housings, portals, windmill houses, gate rails)
    addStaticTraps(mb, hole, theme, rng, golf);

    // Soft Sculpted Trees (Swaying in Wind!) + Cozy Ground Shrubs
    const azaleaPink = [0.99, 0.58, 0.72];
    const azaleaCoral = [1.0, 0.68, 0.56];
    const hasAzaleas = hole.id === 'h4' || hole.id === 'h9';
    for (let ti = 0; ti < hole.trees.length; ti++) {
      const t = hole.trees[ti];
      const ty = golf.elevationAt(hole, t.x, t.z) - 0.18;
      addSoftTree(mb, t, ty, ti, theme, rng);
      // Nestle a cozy shrub or blooming azalea beside alternating trees
      if (ti % 2 === 0) {
        const ba = rng() * Math.PI * 2;
        const bx = t.x + Math.cos(ba) * (t.r * 0.95);
        const bz = t.z + Math.sin(ba) * (t.r * 0.95);
        if (golf.surfaceAt(hole, bx, bz) === 'rough') {
          const bloom = hasAzaleas ? (ti % 4 === 0 ? azaleaPink : azaleaCoral)
            : (hole.id === 'h1' || hole.id === 'h6') && ti % 4 === 0 ? azaleaCoral : null;
          addBush(mb, bx, golf.elevationAt(hole, bx, bz) - 0.1, bz, 1.35 + rng() * 0.45, theme, rng, bloom);
        }
      }
    }

    // Iconic Blooming Azalea Clusters along Augusta #12 & #13 greens/creeks!
    if (hasAzaleas) {
      const spots = hole.id === 'h4'
        ? [[-18, -32], [-15, -45], [18, -34], [16, -46], [-12, 16], [14, 14]]
        : [[-36, -58], [-12, -74], [12, -32], [28, 30], [-28, -70], [2, -52]];
      for (let i = 0; i < spots.length; i++) {
        const [ax, az] = spots[i];
        const surf = golf.surfaceAt(hole, ax, az);
        if (surf === 'rough' || surf === 'fairway') {
          addBush(mb, ax, golf.elevationAt(hole, ax, az) - 0.1, az, 1.65 + rng() * 0.5, theme, rng, i % 2 ? azaleaCoral : azaleaPink);
        }
      }
    }

    // Cozy Pond Lily Pads & Coastal Stones around inland water hazards
    if (hole.waters && hole.waters.length) {
      for (const w of hole.waters) {
        if (w.type === 'ellipse' && w.rx < 15 && w.rz < 18) {
          for (let l = 0; l < 5; l++) {
            const a = (l / 5) * Math.PI * 2 + rng() * 0.6;
            const rr = 0.35 + rng() * 0.32;
            const lx = w.x + Math.cos(a) * w.rx * rr;
            const lz = w.z + Math.sin(a) * w.rz * rr;
            if (golf.surfaceAt(hole, lx, lz) === 'water') {
              addLilyPad(mb, lx, hole.waterLevel, lz, 0.9 + rng() * 0.45, rng() * Math.PI * 2, l < 2);
            }
          }
        }
      }
    }

    return {verts: mb.toFloat32(), cx, cz, hx, hz, cornerR};
  }

  function buildWaterMesh(hole) {
    const y = hole.waterLevel;
    const extent = 680;
    return new Float32Array([
      -extent, y, -extent,
      -extent, y,  extent,
       extent, y,  extent,
      -extent, y, -extent,
       extent, y,  extent,
       extent, y, -extent
    ]);
  }

  // --- Main Renderer Factory ---
  function createGolfRenderer(canvas, golf, options = {}) {
    const gl = canvas.getContext('webgl2', {antialias: true, alpha: false, preserveDrawingBuffer: false})
      || canvas.getContext('webgl', {antialias: true, alpha: false, preserveDrawingBuffer: false})
      || canvas.getContext('experimental-webgl', {antialias: true, alpha: false});

    if (!gl) {
      return createFallback2DRenderer(canvas, golf, options);
    }

    const skyProg = createProgram(gl, SKY_VS, SKY_FS);
    const shadowProg = createProgram(gl, SHADOW_VS, SHADOW_FS);
    const sceneProg = createProgram(gl, SCENE_VS, SCENE_FS);
    const waterProg = createProgram(gl, WATER_VS, WATER_FS);

    const skyBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, skyBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);

    const SHADOW_SIZE = 1024;
    const shadowTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, shadowTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, SHADOW_SIZE, SHADOW_SIZE, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    const shadowDepthRb = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, shadowDepthRb);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, SHADOW_SIZE, SHADOW_SIZE);

    const shadowFbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, shadowTex, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, shadowDepthRb);
    const useShadows = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    const staticBuf = gl.createBuffer();
    const dynamicBuf = gl.createBuffer();
    const guideBuf = gl.createBuffer();
    const waterBuf = gl.createBuffer();

    let staticVertCount = 0;
    let islandMeta = {cx: 0, cz: 0, hx: 36, hz: 50, cornerR: 12};
    let currentHole = null;
    let currentTheme = golf.themes.beginner;
    let lightVP = mat4Identity();

    const sunDir = [0.56, 0.78, 0.36];
    const sLen = Math.hypot(...sunDir);
    sunDir[0] /= sLen; sunDir[1] /= sLen; sunDir[2] /= sLen;

    const camEye = [0, 32, 62];
    const camTarget = [0, 1, 0];
    let camInit = false;
    let cameraMode = 'follow';
    let orbitYaw = 0;
    let orbitPitch = 0;

    const particles = [];
    const ripples = [];
    const bursts = []; // Phase 5 3D VFX bursts: portal pillars/starbursts/helixes, shock rings, speed streaks!
    const bumperPulses = []; // Elastic Squash & Stretch timers per mushroom bumper
    let cachedPreviewKey = '';
    let cachedPreview = null;
    const clouds = [
      {x: -74, y: 44, z: -96,  s: 1.35, sp: 0.45},
      {x: 64,  y: 46, z: -110, s: 1.50, sp: 0.38},
      {x: -36, y: 50, z: -140, s: 1.65, sp: 0.34},
      {x: 84,  y: 40, z: -48,  s: 1.25, sp: 0.42},
      {x: 16,  y: 52, z: -158, s: 1.70, sp: 0.30}
    ];

    let dragPtr = null, dragLastX = 0, dragLastY = 0;
    const onPointerDown = (e) => {
      if (e.button && e.button !== 0) return;
      dragPtr = e.pointerId;
      dragLastX = e.clientX;
      dragLastY = e.clientY;
    };
    const onPointerMove = (e) => {
      if (e.pointerId !== dragPtr) return;
      const dx = e.clientX - dragLastX;
      const dy = e.clientY - dragLastY;
      dragLastX = e.clientX;
      dragLastY = e.clientY;
      if (options.onDrag && options.onDrag(dx, dy)) {
        orbitYaw = 0;
        return;
      }
      orbitYaw = clamp(orbitYaw - dx * 0.006, -1.6, 1.6);
      orbitPitch = clamp(orbitPitch + dy * 0.004, -0.35, 0.55);
    };
    const onPointerUp = (e) => { if (e.pointerId === dragPtr) dragPtr = null; };
    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);

    function setHole(hole) {
      if (!hole || currentHole?.id === hole.id) return;
      currentHole = hole;
      currentTheme = golf.themes[hole.course] || golf.themes.beginner;
      const built = buildHoleMesh(hole, golf);
      islandMeta = {cx: built.cx, cz: built.cz, hx: built.hx, hz: built.hz, cornerR: built.cornerR};
      staticVertCount = built.verts.length / STRIDE_FLOATS;
      gl.bindBuffer(gl.ARRAY_BUFFER, staticBuf);
      gl.bufferData(gl.ARRAY_BUFFER, built.verts, gl.STATIC_DRAW);

      const waterVerts = buildWaterMesh(hole);
      gl.bindBuffer(gl.ARRAY_BUFFER, waterBuf);
      gl.bufferData(gl.ARRAY_BUFFER, waterVerts, gl.STATIC_DRAW);

      const radius = Math.hypot(built.hx, built.hz) + 26;
      const lightDist = Math.max(145, radius * 1.18);
      const lightEye = [built.cx + sunDir[0] * lightDist, 2 + sunDir[1] * lightDist, built.cz + sunDir[2] * lightDist];
      const lv = mat4LookAt(lightEye, [built.cx, 1, built.cz], [0, 1, 0]);
      const lp = mat4Ortho(-radius, radius, -radius, radius, 15, lightDist * 2.4);
      lightVP = mat4Multiply(lp, lv);
      camInit = false;
      orbitYaw = 0;
      orbitPitch = 0;
      particles.length = 0;
      ripples.length = 0;
      bursts.length = 0;
      bumperPulses.length = 0;
      for (let i = 0; i < (hole.bumpers?.length || 0); i++) bumperPulses.push(0);
    }

    function setCameraMode(mode) {
      cameraMode = mode === 'overview' ? 'overview' : 'follow';
      orbitYaw = 0;
      orbitPitch = 0;
    }
    function resetOrbit() { orbitYaw = 0; orbitPitch = 0; }
    function nudgePitch(delta) { orbitPitch = clamp(orbitPitch + delta, -0.25, 0.45); }

    function spawnSplash(x, z) {
      if (!currentHole) return;
      ripples.push({x, z, y: currentHole.waterLevel + 0.08, age: 0, maxAge: 1.45});
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2 + Math.random() * 0.3;
        const sp = 4 + Math.random() * 6;
        particles.push({
          x, y: currentHole.waterLevel + 0.2, z,
          vx: Math.cos(a) * sp, vy: 7 + Math.random() * 6, vz: Math.sin(a) * sp,
          size: 0.24 + Math.random() * 0.16,
          color: [0.88, 0.97, 1.0],
          age: 0, maxAge: 0.95
        });
      }
    }

    function spawnCelebrate(x, y, z) {
      const palette = [
        [1.0, 0.86, 0.35],
        [0.99, 0.48, 0.56],
        [0.38, 0.90, 0.68],
        [0.52, 0.82, 1.0],
        [0.99, 0.98, 0.95]
      ];
      for (let i = 0; i < 30; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 3 + Math.random() * 8;
        particles.push({
          x, y: y + 0.6, z,
          vx: Math.cos(a) * sp, vy: 9 + Math.random() * 9, vz: Math.sin(a) * sp,
          size: 0.28 + Math.random() * 0.18,
          color: palette[i % palette.length],
          age: 0, maxAge: 1.5
        });
      }
    }

    // Phase 5 Tailored 3D VFX Spawners!
    function spawnBumperHit(x, z, bumperIdx) {
      if (!currentHole) return;
      if (typeof bumperIdx === 'number' && bumperIdx >= 0 && bumperIdx < bumperPulses.length) {
        bumperPulses[bumperIdx] = 1.0;
      }
      const y = golf.elevationAt(currentHole, x, z);
      bursts.push({type: 'ring', x, y: y + 0.9, z, r0: 1.4, r1: 5.4, color: [1.0, 0.90, 0.48], age: 0, maxAge: 0.55});
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + Math.random() * 0.3;
        const sp = 5 + Math.random() * 6;
        particles.push({
          x, y: y + 1.5, z,
          vx: Math.cos(a) * sp, vy: 5 + Math.random() * 5, vz: Math.sin(a) * sp,
          size: 0.24 + Math.random() * 0.12,
          color: i % 2 ? [1.0, 0.92, 0.52] : [1.0, 0.52, 0.48],
          age: 0, maxAge: 0.65
        });
      }
    }

    function spawnBoostBurst(x, z, dirAngle = 0) {
      if (!currentHole) return;
      const y = golf.elevationAt(currentHole, x, z);
      bursts.push({type: 'speed', x, y: y + 0.7, z, angle: dirAngle, age: 0, maxAge: 0.52});
      const fx = Math.sin(dirAngle), fz = -Math.cos(dirAngle);
      for (let i = 0; i < 10; i++) {
        const spread = (Math.random() - 0.5) * 3.5;
        particles.push({
          x: x - fx * 1.5 + (-fz) * spread, y: y + 0.6, z: z - fz * 1.5 + fx * spread,
          vx: fx * (10 + Math.random() * 8), vy: 2.5 + Math.random() * 3, vz: fz * (10 + Math.random() * 8),
          size: 0.20 + Math.random() * 0.12,
          color: i % 2 ? [0.38, 0.98, 0.76] : [1.0, 0.94, 0.46],
          age: 0, maxAge: 0.55
        });
      }
    }

    function spawnMudSplash(x, z) {
      if (!currentHole) return;
      const y = golf.elevationAt(currentHole, x, z);
      const mudC = currentTheme.mud || [0.46, 0.32, 0.22];
      bursts.push({type: 'ring', x, y: y + 0.24, z, r0: 0.5, r1: 3.1, color: tintCol(mudC, 1.25), age: 0, maxAge: 0.65});
      for (let i = 0; i < 12; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 2.5 + Math.random() * 4.5;
        particles.push({
          x, y: y + 0.35, z,
          vx: Math.cos(a) * sp, vy: 5 + Math.random() * 5, vz: Math.sin(a) * sp,
          size: 0.22 + Math.random() * 0.14,
          color: tintCol(mudC, 0.85 + Math.random() * 0.35),
          age: 0, maxAge: 0.72
        });
      }
    }

    function spawnWoodPuff(x, z) {
      if (!currentHole) return;
      const y = golf.elevationAt(currentHole, x, z);
      for (let i = 0; i < 10; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 3 + Math.random() * 5;
        particles.push({
          x, y: y + 1.2, z,
          vx: Math.cos(a) * sp, vy: 4 + Math.random() * 4, vz: Math.sin(a) * sp,
          size: 0.22 + Math.random() * 0.12,
          color: i % 2 ? [0.98, 0.93, 0.82] : [0.95, 0.80, 0.46],
          age: 0, maxAge: 0.6
        });
      }
    }

    // Color-differentiated Portal Warp VFX! (Blue = Aqua Crystal Pillar + Shock Rings | Red/Pink = Starburst Flare + Spiral Helix | Purple = Starlight Aura!)
    function spawnPortalVfx(fromX, fromZ, toX, toZ, colorHex = '#38bdf8') {
      if (!currentHole) return;
      const col = hexToRgb(colorHex);
      const isWarm = col[0] > col[2] + 0.15; // Red/Pink/Coral portal (#fb7185)
      const isCool = col[2] > col[0] + 0.15; // Blue/Aqua portal (#38bdf8)
      const style = isWarm ? 'ember' : isCool ? 'aqua' : 'starlight';
      const spots = [[fromX, fromZ], [toX, toZ]];
      for (const [sx, sz] of spots) {
        if (sx === undefined || sz === undefined) continue;
        const sy = golf.elevationAt(currentHole, sx, sz);
        if (style === 'aqua') {
          // Aqua Blue: tall crystal light pillar + 2 expanding cool shock rings + rising frost crystals
          bursts.push({type: 'pillar', x: sx, y: sy, z: sz, color: [0.46, 0.88, 1.0], h: 12.5, r: 1.9, age: 0, maxAge: 0.82});
          bursts.push({type: 'ring', x: sx, y: sy + 0.4, z: sz, r0: 1.2, r1: 7.4, color: [0.55, 0.92, 1.0], age: 0, maxAge: 0.72});
          bursts.push({type: 'ring', x: sx, y: sy + 1.6, z: sz, r0: 0.8, r1: 5.5, color: [0.92, 0.98, 1.0], age: 0, maxAge: 0.60});
          for (let i = 0; i < 16; i++) {
            const a = (i / 16) * Math.PI * 2;
            const sp = 2.5 + Math.random() * 5.0;
            particles.push({
              x: sx + Math.cos(a) * 1.1, y: sy + 0.6 + Math.random() * 2.2, z: sz + Math.sin(a) * 1.1,
              vx: Math.cos(a) * sp, vy: 8 + Math.random() * 7, vz: Math.sin(a) * sp,
              size: 0.24 + Math.random() * 0.14,
              color: i % 2 ? [0.42, 0.86, 1.0] : [0.94, 0.99, 1.0],
              age: 0, maxAge: 0.95
            });
          }
        } else if (style === 'ember') {
          // Red / Coral Pink: fiery radial starburst rays + twin spiral helix vortex + warm gold-pink sparks!
          bursts.push({type: 'starburst', x: sx, y: sy + 2.0, z: sz, color: [1.0, 0.48, 0.56], colorB: [1.0, 0.86, 0.44], age: 0, maxAge: 0.78});
          bursts.push({type: 'helix', x: sx, y: sy, z: sz, color: [1.0, 0.56, 0.66], colorB: [1.0, 0.88, 0.52], age: 0, maxAge: 0.95});
          for (let i = 0; i < 20; i++) {
            const a = Math.random() * Math.PI * 2;
            const sp = 4.5 + Math.random() * 7.5;
            particles.push({
              x: sx, y: sy + 1.2 + Math.random() * 1.6, z: sz,
              vx: Math.cos(a) * sp, vy: 7 + Math.random() * 8, vz: Math.sin(a) * sp,
              size: 0.26 + Math.random() * 0.16,
              color: i % 3 === 0 ? [1.0, 0.88, 0.42] : i % 3 === 1 ? [1.0, 0.42, 0.52] : [1.0, 0.74, 0.80],
              age: 0, maxAge: 1.05
            });
          }
        } else {
          // Starlight Purple: mystical lavender pillar + twin helix + silver stars
          bursts.push({type: 'pillar', x: sx, y: sy, z: sz, color: [0.76, 0.64, 1.0], h: 11.5, r: 1.7, age: 0, maxAge: 0.85});
          bursts.push({type: 'helix', x: sx, y: sy, z: sz, color: [0.80, 0.68, 1.0], colorB: [0.96, 0.95, 1.0], age: 0, maxAge: 0.92});
          for (let i = 0; i < 16; i++) {
            const a = (i / 16) * Math.PI * 2;
            const sp = 3.5 + Math.random() * 5.5;
            particles.push({
              x: sx, y: sy + 1.0, z: sz,
              vx: Math.cos(a) * sp, vy: 8 + Math.random() * 6, vz: Math.sin(a) * sp,
              size: 0.24 + Math.random() * 0.14,
              color: i % 2 ? [0.78, 0.66, 1.0] : [0.98, 0.96, 1.0],
              age: 0, maxAge: 0.95
            });
          }
        }
      }
    }

    function buildDynamicMeshes(sceneState, time) {
      const hole = currentHole;
      const theme = currentTheme;
      const mb = new MeshBuilder(); // Shadow-casting actors (golf balls, detailed flag, distant sailboat)
      const gb = new MeshBuilder(); // Dreamy soft clouds & luminous UI guides (aim pearls, landing ring, trail, VFX)
      const wind = sceneState.wind || {speed: 0, angle: 0};

      // 1. Dreamy Smooth Fluffy Cotton Clouds (mat = 6, zero gray facets!)
      const cloudPuffs = [
        [0, 0.3, 0, 4.6, 2.4, 3.2],
        [3.4, 0.6, 0.5, 3.4, 2.1, 2.6],
        [-3.4, 0.2, -0.4, 3.2, 1.9, 2.4],
        [1.4, 1.4, -0.3, 2.9, 2.0, 2.4],
        [-1.6, 1.2, 0.6, 2.7, 1.8, 2.2],
        [5.6, -0.1, 0.1, 2.2, 1.4, 1.9]
      ];
      for (const cl of clouds) {
        const cx = ((cl.x + time * cl.sp + 135) % 270) - 135;
        const s = cl.s;
        for (const [ox, oy, oz, rx, ry, rz] of cloudPuffs) {
          gb.addSphere(cx + ox * s, cl.y + oy * s, cl.z + oz * s,
            rx * s, ry * s, rz * s, 7, 11, [1, 1, 1], true, 6);
        }
      }

      // 2. Distant Cozy Minimalist Sailboat gliding peacefully across the pastel ocean
      const boatAngle = time * 0.045 + 0.8;
      const boatR = Math.max(islandMeta.hx, islandMeta.hz) + 48;
      const bx = islandMeta.cx + Math.cos(boatAngle) * boatR;
      const bz = islandMeta.cz + Math.sin(boatAngle) * boatR * 0.72 - 18;
      const bYaw = -boatAngle;
      const bcs = Math.cos(bYaw), bsn = Math.sin(bYaw);
      const bob = Math.sin(time * 1.9) * 0.14;
      const by = hole.waterLevel + 0.22 + bob;
      const bPt = (lx, ly, lz) => [bx + lx * bcs - lz * bsn, by + ly, bz + lx * bsn + lz * bcs];
      // Smooth hull + mast + 2 soft cream sails
      gb.addSphere(bx, by, bz, 1.2, 0.52, 3.2, 6, 10, [0.97, 0.96, 0.94], true, 0, 0.85, 1.0);
      gb.addSmoothCylinder(bx, by + 0.2, bz, bx, by + 5.8, bz, 0.09, 0.06, 6, [0.68, 0.54, 0.40], 0);
      const sailCream = [1.0, 0.97, 0.92];
      const sailCoral = mixCol(theme.flag, [1, 0.95, 0.92], 0.35);
      gb.tri(bPt(0, 5.5, 0), bPt(0, 1.0, 0), bPt(0, 1.2, -2.6), sailCream, 6, true);
      gb.tri(bPt(0, 5.5, 0), bPt(0, 1.2, -2.6), bPt(0, 1.0, 0), sailCream, 6, true);
      gb.tri(bPt(0, 4.9, 0.15), bPt(0, 1.1, 0.15), bPt(0, 1.1, 2.1), sailCoral, 6, true);
      gb.tri(bPt(0, 4.9, 0.15), bPt(0, 1.1, 2.1), bPt(0, 1.1, 0.15), sailCoral, 6, true);

      // 3. Detailed 3D Flagstick + Smooth Satin Waving Pennant (8 x 3 smooth mesh with gold trim!)
      const cupY = golf.elevationAt(hole, hole.cup.x, hole.cup.z);
      const focusBall = sceneState.focusBall;
      const ballDistCup = focusBall ? Math.hypot(focusBall.x - hole.cup.x, focusBall.z - hole.cup.z) : 99;
      const liftFlag = ballDistCup < 4.5 ? 2.4 : 0;
      const poleY0 = cupY + 0.08 + liftFlag;
      const poleH = 8.6;
      const goldCol = [0.98, 0.83, 0.42];
      // Base ferrule collar, slender smooth pearl pole, finial orb
      mb.addSmoothCylinder(hole.cup.x, poleY0, hole.cup.z, hole.cup.x, poleY0 + 0.55, hole.cup.z, 0.16, 0.14, 8, goldCol, 3);
      mb.addSmoothCylinder(hole.cup.x, poleY0 + 0.5, hole.cup.z, hole.cup.x, poleY0 + poleH, hole.cup.z, 0.12, 0.09, 10, [0.98, 0.98, 0.97], 3);
      mb.addSphere(hole.cup.x, poleY0 + poleH + 0.16, hole.cup.z, 0.24, 0.24, 0.24, 7, 10, goldCol, true, 3);

      // Smooth multi-segment waving cloth pennant
      const wAng = wind.speed > 0.2 ? wind.angle : 0.65;
      const wx = Math.sin(wAng), wz = -Math.cos(wAng);
      const px = -wz, pz = wx;
      const waveFreq = 3.4 + wind.speed * 0.65;
      const waveAmp = 0.25 + Math.min(wind.speed, 8) * 0.065;
      const flagTopY = poleY0 + poleH - 0.18;
      const flagH = 2.15;
      const flagLen = 3.9;
      const uSegs = 8, vSegs = 3;
      const grid = [];
      for (let iu = 0; iu <= uSegs; iu++) {
        const u = iu / uSegs;
        const sway = Math.sin(time * waveFreq - u * 3.8) * waveAmp * u;
        const dSway = Math.cos(time * waveFreq - u * 3.8) * (-3.8) * waveAmp * u / flagLen;
        const curH = flagH * (1 - u * 0.92);
        const midY = flagTopY - flagH * 0.5 + Math.sin(time * waveFreq * 0.7 - u * 2.2) * 0.08 * u;
        const fx = hole.cup.x + wx * flagLen * u + px * sway;
        const fz = hole.cup.z + wz * flagLen * u + pz * sway;
        // Smooth wave normal perpendicular to cloth
        const nx = px - wx * dSway, nz = pz - wz * dSway;
        const nl = Math.hypot(nx, 0.15, nz) || 1;
        const nF = [nx / nl, 0.15 / nl, nz / nl];
        const nB = [-nx / nl, 0.15 / nl, -nz / nl];
        const col = [];
        for (let iv = 0; iv <= vSegs; iv++) {
          const v = iv / vSegs;
          const y = midY + (0.5 - v) * curH;
          const c = iv === 0 ? mixCol(theme.flag, goldCol, 0.45) : mixCol(theme.flag, tintCol(theme.flag, 0.88), v);
          col.push({p: [fx, y, fz], nF, nB, c});
        }
        grid.push(col);
      }
      for (let iu = 0; iu < uSegs; iu++) {
        for (let iv = 0; iv < vSegs; iv++) {
          const a = grid[iu][iv], b = grid[iu][iv + 1], c = grid[iu + 1][iv + 1], d = grid[iu + 1][iv];
          mb.tri(a.p, b.p, c.p, [a.c, b.c, c.c], 5, false, a.nF, b.nF, c.nF);
          mb.tri(a.p, c.p, d.p, [a.c, c.c, d.c], 5, false, a.nF, c.nF, d.nF);
          mb.tri(a.p, c.p, b.p, [a.c, c.c, b.c], 5, false, a.nB, c.nB, b.nB);
          mb.tri(a.p, d.p, c.p, [a.c, d.c, c.c], 5, false, a.nB, d.nB, c.nB);
        }
      }

      // 3.5 Phase 5 Soft Animated Minimal 3D Traps & Real VFX (synced identically to physics time!)
      // (a) Spotted Porcelain Mushroom Bumpers with live Squash & Stretch on impact!
      if (hole.bumpers && hole.bumpers.length) {
        const stemBot = [0.90, 0.86, 0.78];
        const stemTop = [0.99, 0.97, 0.92];
        const capBot = [0.96, 0.36, 0.36];
        const capTop = [1.0, 0.56, 0.48];
        const spotCol = [0.99, 0.97, 0.90];
        const glowCol = [1.0, 0.90, 0.52];
        for (let bi = 0; bi < hole.bumpers.length; bi++) {
          const b = hole.bumpers[bi];
          const y = golf.elevationAt(hole, b.x, b.z);
          const r = b.r || 2.2;
          const p = bumperPulses[bi] || 0;
          const wobble = p > 0 ? Math.sin(p * Math.PI * 3.5) * p * 0.28 : 0;
          const sx = 1 + wobble;
          const sy = 1 - wobble * 0.75;
          // Fluted organic mushroom stem
          mb.addLathe(b.x, y + 0.26, b.z, [
            [0.0, r * 0.62 * sx], [0.55 * sy, r * 0.50 * sx], [1.15 * sy, r * 0.58 * sx], [1.45 * sy, r * 0.72 * sx]
          ], 14, stemBot, stemTop, 3, 0.74, 0.98);
          // Glossy coral-red mushroom dome + 6 cute cream toadstool spots!
          const capY = y + 0.26 + 1.48 * sy;
          const capRx = r * 1.04 * sx, capRy = r * 0.58 * sy;
          mb.addSphere(b.x, capY, b.z, capRx, capRy, capRx, 9, 16, capTop, true, 3, 0.74, 1.0, 0, capBot);
          mb.addSphere(b.x, capY + capRy * 0.88, b.z, r * 0.28 * sx, r * 0.14 * sy, r * 0.28 * sx, 5, 9, spotCol, true, 3, 0.94, 1.0);
          for (let s = 0; s < 5; s++) {
            const sa = (s / 5) * Math.PI * 2 + 0.4;
            mb.addSphere(
              b.x + Math.cos(sa) * capRx * 0.68,
              capY + capRy * 0.48,
              b.z + Math.sin(sa) * capRx * 0.68,
              r * 0.21 * sx, r * 0.14 * sy, r * 0.21 * sx, 5, 8, spotCol, true, 3, 0.90, 1.0
            );
          }
          const ringR = r * (0.92 + Math.sin(time * 4.2 + bi) * 0.06 + p * 0.35);
          gb.addConformedRing(hole, b.x, b.z, ringR * 0.88, ringR * 1.04, 0.34, 18, glowCol, 7, golf);
        }
      }

      // (a2) Slow Animated Mud Bubbles on Sticky Mud Patches
      if (hole.mudPatches && hole.mudPatches.length) {
        const mudHi = tintCol(theme.mud || [0.46, 0.32, 0.22], 1.24);
        for (let mi = 0; mi < hole.mudPatches.length; mi++) {
          const m = hole.mudPatches[mi];
          for (let k = 0; k < 3; k++) {
            const cyc = (time * 0.42 + mi * 0.31 + k * 0.33) % 1;
            const ang = k * 2.15 + mi;
            const bx = m.x + Math.cos(ang) * m.rx * 0.42;
            const bz = m.z + Math.sin(ang) * m.rz * 0.42;
            const by = (golf.terrainElevationAt ? golf.terrainElevationAt(hole, bx, bz) : golf.elevationAt(hole, bx, bz)) + 0.22;
            const rad = Math.sin(cyc * Math.PI) * 0.38;
            if (rad > 0.06) mb.addSphere(bx, by + rad * 0.35, bz, rad * 1.15, rad * 0.72, rad * 1.15, 5, 8, mudHi, true, 3, 0.88, 1.0);
          }
        }
      }

      // (b) 3D Rounded Glowing Beveled Chevrons pulsing sequentially on Boost Pads!
      if (hole.boostPads && hole.boostPads.length) {
        const chevLow = [0.22, 0.74, 0.58];
        const chevHi = [0.68, 1.0, 0.62];
        const chevGold = [1.0, 0.94, 0.46];
        const elev = (x, z) => (golf.terrainElevationAt ? golf.terrainElevationAt(hole, x, z) : golf.elevationAt(hole, x, z));
        for (const pad of hole.boostPads) {
          const fx = Math.sin(pad.dirAngle), fz = -Math.cos(pad.dirAngle);
          const px = -fz, pz = fx;
          const span = Math.max(pad.d, pad.w) * 0.68;
          const halfW = Math.min(pad.w, pad.d) * 0.32;
          for (let c = 0; c < 3; c++) {
            const wave = Math.sin(time * 4.8 - c * 1.45) * 0.5 + 0.5;
            const along = ((c / 2) - 0.5) * span;
            const col = wave > 0.65 ? mixCol(chevHi, chevGold, (wave - 0.65) / 0.35) : mixCol(chevLow, chevHi, wave / 0.65);
            const cx = pad.x + fx * along, cz = pad.z + fz * along;
            const cy = elev(cx, cz) + 0.34 + wave * 0.06;
            const tip = [cx + fx * 1.15, cy, cz + fz * 1.15];
            const lPt = [cx - fx * 0.65 - px * halfW, cy, cz - fz * 0.65 - pz * halfW];
            const rPt = [cx - fx * 0.65 + px * halfW, cy, cz - fz * 0.65 + pz * halfW];
            const barR = 0.22 + wave * 0.05;
            gb.addSmoothCylinder(lPt[0], lPt[1], lPt[2], tip[0], tip[1], tip[2], barR, barR, 7, col, 7, 0.95, 1.0);
            gb.addSmoothCylinder(rPt[0], rPt[1], rPt[2], tip[0], tip[1], tip[2], barR, barR, 7, col, 7, 0.95, 1.0);
            gb.addSphere(tip[0], tip[1], tip[2], barR * 1.05, barR * 0.9, barR * 1.05, 5, 7, col, true, 7);
          }
        }
      }

      // (c) Sculpted Fan Paddle Blades + REAL Flowing Curved Wind Ribbons (ZERO round balls!)
      if (hole.fans && hole.fans.length) {
        const bladeCol = [0.54, 0.89, 0.97];
        const bladeTip = [0.82, 0.97, 1.0];
        const ribColA = [0.95, 0.99, 1.0];
        const ribColB = [0.76, 0.94, 1.0];
        const leafCol = hole.course === 'master' ? [1.0, 0.78, 0.86] : [0.78, 0.94, 0.72];
        const elev = (x, z) => (golf.terrainElevationAt ? golf.terrainElevationAt(hole, x, z) : golf.elevationAt(hole, x, z));
        for (const f of hole.fans) {
          const fy = elev(f.x, f.z);
          const hubY = fy + 2.65;
          const fx = Math.sin(f.angle), fz = -Math.cos(f.angle);
          const px = -fz, pz = fx;
          const spin = time * 11.0;
          // 4 sculpted teardrop paddle blades inside the Torus shroud
          for (let k = 0; k < 4; k++) {
            const a = spin + k * Math.PI * 0.5;
            const ca = Math.cos(a), sa = Math.sin(a);
            const midX = f.x + fx * 0.16 + px * ca * 0.88;
            const midY = hubY + sa * 0.88;
            const midZ = f.z + fz * 0.16 + pz * ca * 0.88;
            const tipX = f.x + fx * 0.22 + px * ca * 1.38;
            const tipY = hubY + sa * 1.38;
            const tipZ = f.z + fz * 0.22 + pz * ca * 1.38;
            mb.addSmoothCylinder(f.x + fx * 0.1, hubY, f.z + fz * 0.1, tipX, tipY, tipZ, 0.12, 0.16, 6, bladeCol, 3, 0.86, 1.0);
            mb.addSphere(midX, midY, midZ, 0.34, 0.34, 0.18, 5, 7, bladeTip, true, 3, 0.90, 1.0);
          }
          // 6 Flowing Tapering Curved Wind Ribbons (Ghibli/Zelda wavy air streamlines!)
          for (let s = 0; s < 6; s++) {
            const pHead = (time * 0.56 + s / 6) % 1;
            const ribLen = 0.26;
            const lane = ((s % 3) - 1) * (f.width * 0.28) + Math.sin(s * 3.7) * 1.1;
            const hBase = 0.95 + (s % 2) * 1.15;
            const segPts = [];
            const segW = [];
            const steps = 10;
            for (let j = 0; j <= steps; j++) {
              const frac = j / steps; // 0 = tail, 1 = head
              const p = pHead - (1 - frac) * ribLen;
              if (p < 0.02 || p > 0.98) continue;
              const along = 1.6 + p * (f.range - 2.0);
              const wave = Math.sin(p * 12.5 - time * 5.5 + s * 2.1) * (0.95 + p * 0.65);
              // Gentle upward curl at the very tip of each wind ribbon!
              const curlY = Math.sin(frac * Math.PI) * 0.42 + (frac > 0.78 ? Math.sin((frac - 0.78) * 14) * 0.35 : 0);
              const rx = f.x + fx * along + px * (lane + wave);
              const rz = f.z + fz * along + pz * (lane + wave);
              const ry = elev(rx, rz) + hBase + curlY;
              segPts.push([rx, ry, rz]);
              const env = Math.sin(frac * Math.PI) * Math.sin(p * Math.PI);
              segW.push(Math.max(0.03, env * 0.24));
            }
            if (segPts.length >= 2) {
              gb.addCurvedRibbon(segPts, segW, s % 2 ? ribColB : ribColA, 7);
            }
          }
          // 3 tiny drifting leaves/petals carried along the wind stream
          for (let lf = 0; lf < 3; lf++) {
            const p = (time * 0.44 + lf * 0.34 + 0.15) % 1;
            const along = 2.0 + p * (f.range - 2.4);
            const across = Math.sin(p * 9 + lf * 2.2) * (f.width * 0.34);
            const lx = f.x + fx * along + px * across;
            const lz = f.z + fz * along + pz * across;
            const ly = elev(lx, lz) + 1.35 + Math.cos(p * 10 + lf) * 0.55;
            gb.addSphere(lx, ly, lz, 0.22, 0.07, 0.15, 4, 6, leafCol, true, 7);
          }
        }
      }

      // (d) Shimmering Warp Portal Vortex & Color-Distinct Idle Effects (Blue Aqua vs Red/Pink Ember!)
      if (hole.portals && hole.portals.length) {
        for (const pt of hole.portals) {
          const col = hexToRgb(pt.color || '#38bdf8');
          const hi = mixCol(col, [1, 1, 1], 0.58);
          const isWarm = col[0] > col[2] + 0.15;
          const r = pt.r || 2.5;
          const pairs = [
            [pt.ax, pt.az, pt.exitAngleA ?? 0],
            [pt.bx, pt.bz, pt.exitAngleB ?? 0]
          ];
          for (const [px, pz, rotY] of pairs) {
            const py = golf.elevationAt(hole, px, pz);
            const archCy = py + r * 0.92;
            const pulse = 0.78 + Math.sin(time * (isWarm ? 5.8 : 3.4)) * 0.10;
            // Ground luminous pool + upright shimmering vortex rings inside the Torus arch!
            gb.addDisc(px, py + 0.26, pz, r * 0.64 * pulse, r * 0.64 * pulse, 18, hi, 7);
            gb.addTorus(px, archCy, pz, r * 0.58 * pulse, 0.09, 18, 6, rotY + Math.sin(time * 2) * 0.12, hi, 7);
            gb.addTorus(px, archCy, pz, r * 0.36 * (1.1 - pulse * 0.2), 0.07, 14, 5, rotY, col, 7);
            // Color-distinct idle floating particles!
            const pCount = isWarm ? 5 : 4;
            for (let k = 0; k < pCount; k++) {
              const spd = isWarm ? 3.8 : 1.9;
              const a = time * spd + k * (Math.PI * 2 / pCount);
              const ox = px + Math.cos(a) * r * (isWarm ? 0.82 : 0.70);
              const oz = pz + Math.sin(a) * r * (isWarm ? 0.82 : 0.70);
              const oy = py + 0.6 + ((time * (isWarm ? 1.4 : 0.75) + k / pCount) % 1) * (r * 1.45);
              const pCol = isWarm ? (k % 2 ? [1.0, 0.88, 0.44] : hi) : hi;
              gb.addSphere(ox, oy, oz, isWarm ? 0.22 : 0.18, isWarm ? 0.16 : 0.28, 0.18, 5, 7, pCol, true, 7);
            }
          }
        }
      }

      // (e) Rotating 4-Blade Latticed Windmill Sails (EXACT match to golf.windmillState(wm, time)!)
      if (hole.windmills && hole.windmills.length) {
        const armCol = tintCol(theme.bridge, 0.78);
        const sailCream = [0.99, 0.96, 0.89];
        const sailCoral = [0.96, 0.52, 0.44];
        const brass = [0.95, 0.80, 0.42];
        for (const wm of hole.windmills) {
          const rot = wm.rot || 0;
          const cs = Math.cos(rot), sn = Math.sin(rot);
          const base = (golf.terrainElevationAt ? golf.terrainElevationAt(hole, wm.x, wm.z) : golf.elevationAt(hole, wm.x, wm.z));
          const d = wm.depth || 3.5;
          const hubY = base + 5.15;
          const hubLz = d * 0.64;
          const toW = (lx, ly, lz) => [wm.x + lx * cs - lz * sn, hubY + ly, wm.z + lx * sn + lz * cs];
          const wmSt = golf.windmillState(wm, time);
          const bladeLen = 4.65;
          for (let k = 0; k < 4; k++) {
            const a = wmSt.bladeAngle + k * Math.PI * 0.5;
            const sa = Math.sin(a), ca = Math.cos(a);
            const p0 = toW(0, 0, hubLz);
            const p1 = toW(sa * bladeLen, -ca * bladeLen, hubLz);
            mb.addSmoothCylinder(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], 0.17, 0.11, 7, armCol, 0, 0.82, 1.0);
            mb.addSphere(p1[0], p1[1], p1[2], 0.15, 0.15, 0.15, 5, 7, brass, true, 3);
            // Wooden cross-slats + soft cloth sail panel
            const perpLx = ca * 0.98, perpLy = sa * 0.98;
            for (const rFrac of [1.4, 2.5, 3.6, 4.55]) {
              const rA = toW(sa * rFrac, -ca * rFrac, hubLz + 0.04);
              const rB = toW(sa * rFrac + perpLx, -ca * rFrac + perpLy, hubLz + 0.04);
              mb.addSmoothCylinder(rA[0], rA[1], rA[2], rB[0], rB[1], rB[2], 0.06, 0.06, 5, armCol, 0, 0.86, 1.0, 0, 0, false);
            }
            const s0 = toW(sa * 1.25, -ca * 1.25, hubLz + 0.06);
            const s1 = toW(sa * (bladeLen - 0.1), -ca * (bladeLen - 0.1), hubLz + 0.06);
            const s2 = toW(sa * (bladeLen - 0.1) + perpLx * 0.96, -ca * (bladeLen - 0.1) + perpLy * 0.96, hubLz + 0.06);
            const s3 = toW(sa * 1.25 + perpLx * 0.96, -ca * 1.25 + perpLy * 0.96, hubLz + 0.06);
            const sCol = k % 2 === 0 ? sailCream : mixCol(sailCream, sailCoral, 0.30);
            mb.quad(s0, s1, s2, s3, sCol, 5, 0.96);
            mb.quad(s0, s3, s2, s1, tintCol(sCol, 0.94), 5, 0.92);
          }
        }
      }

      // (f) Sculpted Pillow-Rounded Moving Gates (ZERO sharp 90° edges! Exact match to movingWallSegment!)
      if (hole.movingWalls && hole.movingWalls.length) {
        const bodyBot = [0.76, 0.37, 0.30];
        const bodyTop = [0.92, 0.52, 0.42];
        const beltCol = [0.99, 0.94, 0.84];
        const brass = [0.95, 0.80, 0.42];
        const runnerCol = [0.22, 0.27, 0.30];
        for (const mw of hole.movingWalls) {
          const seg = golf.movingWallSegment(mw, time);
          const gy = (golf.terrainElevationAt ? golf.terrainElevationAt(hole, seg.cx, seg.cz) : golf.elevationAt(hole, seg.cx, seg.cz));
          const h = mw.h || 3.2;
          const thick = (mw.thickness || 0.95) * 1.35;
          const rEnd = thick * 0.52;
          // Dark rounded runner sled along the twin rails
          mb.addSmoothCylinder(seg.ax, gy + 0.28, seg.az, seg.bx, gy + 0.28, seg.bz, 0.36, 0.36, 8, runnerCol, 0, 0.72, 0.96);
          // Smooth sculpted rounded pillow body made of stacked horizontal capsules + rounded vertical end columns!
          mb.addSmoothCylinder(seg.ax, gy + 1.05, seg.az, seg.bx, gy + 1.05, seg.bz, rEnd, rEnd, 10, bodyBot, 3, 0.76, 0.98);
          mb.addSmoothCylinder(seg.ax, gy + 1.85, seg.az, seg.bx, gy + 1.85, seg.bz, rEnd * 0.96, rEnd * 0.96, 10, bodyTop, 3, 0.84, 1.0);
          mb.addSmoothCylinder(seg.ax, gy + h - 0.55, seg.az, seg.bx, gy + h - 0.55, seg.bz, rEnd * 0.82, rEnd * 0.82, 10, beltCol, 3, 0.90, 1.0);
          // Cream-gold horizontal decorative center stripe
          mb.addSmoothCylinder(seg.ax, gy + 1.48, seg.az, seg.bx, gy + 1.48, seg.bz, rEnd * 1.02, rEnd * 1.02, 8, brass, 3, 0.88, 1.0);
          // Rounded dome-capped vertical end pillars
          for (const [ex, ez] of [[seg.ax, seg.az], [seg.bx, seg.bz]]) {
            mb.addSmoothCylinder(ex, gy + 0.30, ez, ex, gy + h - 0.45, ez, rEnd, rEnd * 0.86, 10, bodyTop, 3, 0.74, 0.98);
            mb.addSphere(ex, gy + h - 0.42, ez, rEnd * 0.86, 0.48, rEnd * 0.86, 6, 10, beltCol, true, 3, 0.90, 1.0);
          }
        }
      }

      // 4. Sleek 3D Aiming Guide Arc + Soft Ground Landing Ring while Charging!
      if (sceneState.showAim && focusBall) {
        const pwr = sceneState.charging ? sceneState.chargePower : 0.42;
        const aimAngle = sceneState.aimAngle || 0;
        const shotType = sceneState.shotType || 'loft';
        const hasMoving = (hole.windmills && hole.windmills.length) || (hole.movingWalls && hole.movingWalls.length);
        const qTime = hasMoving ? Math.round(time * 12) / 12 : 0;
        const pKey = `${hole.id}|${focusBall.x.toFixed(2)}|${focusBall.z.toFixed(2)}|${aimAngle.toFixed(3)}|${pwr.toFixed(3)}|${shotType}|${qTime}`;
        let preview = cachedPreview;
        if (pKey !== cachedPreviewKey || !preview) {
          preview = golf.simulateShot(hole, focusBall, aimAngle, pwr, {speed: 0, angle: 0}, shotType, qTime);
          cachedPreviewKey = pKey;
          cachedPreview = preview;
        }
        const pts = preview.frames;
        const maxShow = sceneState.charging ? Math.min(pts.length, 68) : Math.min(pts.length, 28);
        const dotCount = sceneState.charging ? 15 : 9;
        const dotCol = !sceneState.charging
          ? [0.99, 0.99, 0.97]
          : pwr < 0.65 ? [0.36, 0.94, 0.72]
          : pwr < 0.88 ? [0.99, 0.83, 0.34]
          : [1.0, 0.46, 0.44];
        for (let k = 1; k <= dotCount; k++) {
          const idx = Math.min(pts.length - 1, Math.floor((k / dotCount) * (maxShow - 1)));
          const pt = pts[idx];
          const rad = lerp(0.24, 0.13, k / dotCount) * (sceneState.charging ? 1.08 : 0.94);
          gb.addSphere(pt.x, pt.y + 0.44, pt.z, rad, rad, rad, 6, 9, dotCol, true, 7);
        }
        // Soft pulsing ring around active ball (follows bridges too!)
        const pulse = 1.02 + Math.sin(time * 4.5) * 0.12;
        gb.addConformedRing(hole, focusBall.x, focusBall.z, pulse * 0.76, pulse * 1.06, 0.21, 24, [0.99, 0.98, 0.92], 7, golf, true);

        // High-contrast crisp 3D Landing Target Ring on the terrain while charging power!
        if (sceneState.charging && preview.impactPos) {
          const imp = preview.impactPos;
          const surf = preview.outcome === 'water' || preview.outcome === 'ob'
            ? 'danger'
            : golf.surfaceAt(hole, imp.x, imp.z);
          const ringCol = surf === 'danger' ? [1.0, 0.36, 0.36]
            : surf === 'bunker' || surf === 'mud' ? [0.99, 0.76, 0.22]
            : [1.0, 0.96, 0.42];
          const rPulse = 1.9 + Math.sin(time * 7.5) * 0.20;
          if (golf.inBounds(hole, imp.x, imp.z)) {
            if (surf === 'danger') {
              gb.addDisc(imp.x, hole.waterLevel + 0.12, imp.z, rPulse, rPulse, 22, ringCol, 7);
            } else {
              gb.addConformedRing(hole, imp.x, imp.z, rPulse * 0.86, rPulse * 1.18, 0.24, 26, [1.0, 1.0, 1.0], 7, golf, true);
              gb.addConformedRing(hole, imp.x, imp.z, rPulse * 0.48, rPulse * 0.86, 0.26, 26, ringCol, 7, golf, true);
            }
          }
        }
      }

      // 5. Smooth Shot Trail Beads
      if (sceneState.trail && sceneState.trail.length > 1) {
        const tr = sceneState.trail;
        const step = Math.max(1, Math.floor(tr.length / 28));
        for (let i = 0; i < tr.length; i += step) {
          const t = i / tr.length;
          const p = tr[i];
          const r = 0.11 + t * 0.15;
          gb.addSphere(p.x, p.y + 0.36, p.z, r, r, r, 5, 7, [0.99, 0.99, 0.98], true, 7);
        }
      }

      // 6. High-Detail Porcelain Golf Balls (14 x 20 smooth!) + Soft Contact Shadows
      const balls = sceneState.balls || [];
      for (const b of balls) {
        if (b.hidden) continue;
        const gy = golf.elevationAt(hole, b.x, b.z);
        const by = b.y !== undefined ? b.y : gy;
        const altitude = Math.max(0, by - gy);
        const shRad = clamp(0.56 + altitude * 0.045, 0.56, 1.35);
        if (gy > hole.waterLevel - 0.1) {
          const shCol = [theme.shadowTint[0] * 0.48, theme.shadowTint[1] * 0.50, theme.shadowTint[2] * 0.54];
          gb.addDisc(b.x, gy + 0.20, b.z, shRad, shRad, 18, shCol, 0, 0.65);
        }
        const rgb = hexToRgb(b.color || '#ffffff');
        mb.addSphere(b.x, by + 0.48, b.z, 0.52, 0.52, 0.52, 12, 18, rgb, true, 3, 0.88, 1.0);
      }

      // 7. Water Splash Ripples, 3D Trap Impact Bursts & Particles
      for (const rp of ripples) {
        const t = rp.age / rp.maxAge;
        const r = 0.8 + t * 6.5;
        gb.addDisc(rp.x, rp.y, rp.z, r, r, 22, [0.93, 0.98, 1.0], 7);
      }
      for (const br of bursts) {
        const t = br.age / br.maxAge;
        const fade = Math.max(0, 1 - t);
        if (br.type === 'ring') {
          const rad = lerp(br.r0, br.r1, 1 - fade * fade);
          const thick = Math.max(0.10, 0.42 * fade);
          const segs = 22;
          for (let k = 0; k < segs; k++) {
            const a0 = (k / segs) * Math.PI * 2, a1 = ((k + 1) / segs) * Math.PI * 2;
            const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
            const rIn = Math.max(0.05, rad - thick), rOut = rad + thick;
            const i0 = [br.x + c0 * rIn, br.y, br.z + s0 * rIn];
            const i1 = [br.x + c1 * rIn, br.y, br.z + s1 * rIn];
            const o0 = [br.x + c0 * rOut, br.y, br.z + s0 * rOut];
            const o1 = [br.x + c1 * rOut, br.y, br.z + s1 * rOut];
            gb.tri(i0, i1, o1, br.color, 7, true);
            gb.tri(i0, o1, o0, br.color, 7, true);
          }
        } else if (br.type === 'pillar') {
          // Aqua / Starlight Vertical Crystal Light Pillar!
          const curR = br.r * (0.35 + fade * 0.85);
          const curH = br.h * (0.35 + Math.sin(Math.min(1, t * 2.2) * Math.PI * 0.5) * 0.65);
          gb.addSmoothCylinder(br.x, br.y + 0.2, br.z, br.x, br.y + curH, br.z, curR, curR * 0.25, 14, br.color, 7, 1, 1, 0, 0, false);
          gb.addSmoothCylinder(br.x, br.y + 0.2, br.z, br.x, br.y + curH * 0.75, br.z, curR * 0.45, curR * 0.12, 10, [1, 1, 1], 7, 1, 1, 0, 0, false);
        } else if (br.type === 'starburst') {
          // Red/Pink Ember Radial Starburst Rays!
          const rayLen = (2.2 + t * 6.5) * fade;
          for (let k = 0; k < 8; k++) {
            const a = (k / 8) * Math.PI * 2 + t * 1.4;
            const elevA = (k % 2 ? 0.35 : -0.1) + 0.25;
            const rx = Math.cos(a) * rayLen, ry = Math.sin(elevA) * rayLen, rz = Math.sin(a) * rayLen;
            const col = k % 2 ? br.color : br.colorB;
            gb.addSmoothCylinder(br.x, br.y, br.z, br.x + rx, br.y + ry, br.z + rz, 0.24 * fade, 0.04, 6, col, 7);
          }
          gb.addSphere(br.x, br.y, br.z, 1.5 * fade, 1.5 * fade, 1.5 * fade, 7, 10, br.colorB, true, 7);
        } else if (br.type === 'helix') {
          // Twin Rising Spiral Helix Energy Ribbons!
          for (let strand = 0; strand < 2; strand++) {
            const pts = [], ws = [];
            const baseA = strand * Math.PI + t * 9.5;
            for (let j = 0; j <= 10; j++) {
              const f = j / 10;
              const h = f * (4.5 + t * 7.5);
              const ang = baseA + f * 5.2;
              const rad = (2.2 - f * 1.1) * (0.6 + fade * 0.5);
              pts.push([br.x + Math.cos(ang) * rad, br.y + 0.4 + h, br.z + Math.sin(ang) * rad]);
              ws.push(Math.max(0.03, Math.sin(f * Math.PI) * 0.28 * fade));
            }
            gb.addCurvedRibbon(pts, ws, strand === 0 ? br.color : br.colorB, 7);
          }
        } else if (br.type === 'speed') {
          // Boost Pad Mint-Gold Speed Streaks!
          const fx = Math.sin(br.angle), fz = -Math.cos(br.angle);
          const px = -fz, pz = fx;
          for (let k = -2; k <= 2; k++) {
            const lat = k * 0.95;
            const shift = t * 11;
            const p0 = [br.x + px * lat + fx * (shift - 2.4), br.y + Math.abs(k) * 0.12, br.z + pz * lat + fz * (shift - 2.4)];
            const p1 = [br.x + px * lat + fx * (shift + 2.8), br.y + Math.abs(k) * 0.12, br.z + pz * lat + fz * (shift + 2.8)];
            const col = k % 2 === 0 ? [1.0, 0.95, 0.48] : [0.36, 0.98, 0.74];
            gb.addCurvedRibbon([p0, p1], [0.04, 0.24 * fade], col, 7);
          }
        }
      }
      for (const pt of particles) {
        const s = pt.size * (1 - pt.age / pt.maxAge);
        if (s > 0.03) gb.addSphere(pt.x, pt.y, pt.z, s, s, s, 5, 7, pt.color, true, 7);
      }

      return {solid: mb.toFloat32(), guide: gb.toFloat32()};
    }

    function updateEffects(dt) {
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.age += dt;
        if (p.age >= p.maxAge) { particles.splice(i, 1); continue; }
        p.vy -= 22 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
      }
      for (let i = ripples.length - 1; i >= 0; i--) {
        ripples[i].age += dt;
        if (ripples[i].age >= ripples[i].maxAge) ripples.splice(i, 1);
      }
      for (let i = bursts.length - 1; i >= 0; i--) {
        bursts[i].age += dt;
        if (bursts[i].age >= bursts[i].maxAge) bursts.splice(i, 1);
      }
      for (let i = 0; i < bumperPulses.length; i++) {
        if (bumperPulses[i] > 0) bumperPulses[i] = Math.max(0, bumperPulses[i] - dt * 1.9);
      }
    }

    function updateCamera(sceneState, dt) {
      const hole = currentHole;
      const b = hole.bounds;
      const cx = (b.minX + b.maxX) * 0.5;
      const cz = (b.minZ + b.maxZ) * 0.5;
      const span = Math.max(b.maxX - b.minX, b.maxZ - b.minZ);

      let wantEye, wantTarget;
      if (cameraMode === 'overview' || sceneState.overviewOnly) {
        const yaw = 0.42 + orbitYaw;
        const dist = span * 0.82;
        const pitchH = span * (0.64 + orbitPitch * 0.4);
        wantTarget = [cx, 1.0, cz];
        wantEye = [cx + Math.sin(yaw) * dist, pitchH, cz + Math.cos(yaw) * dist];
      } else if (sceneState.animBall) {
        const ab = sceneState.animBall;
        const ang = sceneState.animAngle ?? 0;
        const backX = -Math.sin(ang);
        const backZ = Math.cos(ang);
        const isPutt = sceneState.animShotType === 'putt';
        const distBack = isPutt ? 16.5 : 25.0;
        const lookAhead = isPutt ? 5.0 : 4.5;
        const camH = isPutt ? Math.max(9.0, ab.y + 8.0) : Math.max(13.8, ab.y + 11.5);
        wantTarget = [ab.x - backX * lookAhead, Math.max(0.8, ab.y * 0.55), ab.z - backZ * lookAhead];
        wantEye = [ab.x + backX * distBack, camH, ab.z + backZ * distBack];
      } else if (sceneState.focusBall) {
        const fb = sceneState.focusBall;
        const ang = (sceneState.aimAngle ?? golf.angleToCup(hole, fb)) + orbitYaw;
        const onGreen = golf.surfaceAt(hole, fb.x, fb.z) === 'green';
        const distBack = onGreen ? 15.5 : 24.5;
        const camH = (onGreen ? 8.8 : 13.5) + orbitPitch * 16;
        const lookAhead = onGreen ? 7.5 : 18.0;
        const fy = golf.elevationAt(hole, fb.x, fb.z);
        wantTarget = [
          fb.x + Math.sin(ang) * lookAhead,
          fy + (onGreen ? 0.6 : 1.6),
          fb.z - Math.cos(ang) * lookAhead
        ];
        wantEye = [
          fb.x - Math.sin(ang) * distBack,
          fy + clamp(camH, 5.5, 38),
          fb.z + Math.cos(ang) * distBack
        ];
      } else {
        wantTarget = [cx, 1.0, cz];
        wantEye = [cx + 22, 42, cz + 68];
      }

      if (!camInit) {
        camEye[0] = wantEye[0]; camEye[1] = wantEye[1]; camEye[2] = wantEye[2];
        camTarget[0] = wantTarget[0]; camTarget[1] = wantTarget[1]; camTarget[2] = wantTarget[2];
        camInit = true;
      } else {
        const smooth = 1 - Math.exp(-Math.min(dt, 0.08) * 6.5);
        for (let i = 0; i < 3; i++) {
          camEye[i] = lerp(camEye[i], wantEye[i], smooth);
          camTarget[i] = lerp(camTarget[i], wantTarget[i], smooth);
        }
      }
    }

    // Locations remain valid for the lifetime of each linked program.
    function cacheLocations(lookup) {
      const programs = new Map();
      return (program, name) => {
        if (!programs.has(program)) programs.set(program, new Map());
        const locations = programs.get(program);
        if (!locations.has(name)) locations.set(name, lookup.call(gl, program, name));
        return locations.get(name);
      };
    }
    const uniformLocation = cacheLocations(gl.getUniformLocation);
    const attribLocation = cacheLocations(gl.getAttribLocation);

    function bindSceneAttribs(prog, buf) {
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      const stride = STRIDE_FLOATS * 4;
      const bind = (name, size, offset) => {
        const loc = attribLocation(prog, name);
        if (loc >= 0) {
          gl.enableVertexAttribArray(loc);
          gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, offset * 4);
        }
      };
      bind('aPos', 3, 0);
      bind('aNorm', 3, 3);
      bind('aColor', 3, 6);
      bind('aMat', 1, 9);
      bind('aAo', 1, 10);
      bind('aSway', 1, 11);
    }

    function bindShadowAttribs(prog, buf) {
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      const stride = STRIDE_FLOATS * 4;
      const aPos = attribLocation(prog, 'aPos');
      const aSway = attribLocation(prog, 'aSway');
      if (aPos >= 0) { gl.enableVertexAttribArray(aPos); gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, stride, 0); }
      if (aSway >= 0) { gl.enableVertexAttribArray(aSway); gl.vertexAttribPointer(aSway, 1, gl.FLOAT, false, stride, 11 * 4); }
    }

    function resize() {
      // Limit scene fill cost to Full HD while keeping DOM controls at native resolution.
      const pixels = Math.max(1, canvas.clientWidth * canvas.clientHeight);
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5, Math.sqrt(1920 * 1080 / pixels));
      const w = Math.max(1, Math.floor(canvas.clientWidth * dpr));
      const h = Math.max(1, Math.floor(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    }

    function render(sceneState, time, dt) {
      if (!currentHole) return;
      resize();
      if (canvas.width < 2 || canvas.height < 2) return;
      updateEffects(dt);
      updateCamera(sceneState, dt);

      const wind = sceneState.wind || {speed: 0, angle: 0};
      const windVec = [Math.sin(wind.angle || 0) * (wind.speed || 0), -Math.cos(wind.angle || 0) * (wind.speed || 0)];

      const {solid: dynVerts, guide: guideVerts} = buildDynamicMeshes(sceneState, time);
      const dynVertCount = dynVerts.length / STRIDE_FLOATS;
      const guideVertCount = guideVerts.length / STRIDE_FLOATS;
      gl.bindBuffer(gl.ARRAY_BUFFER, dynamicBuf);
      gl.bufferData(gl.ARRAY_BUFFER, dynVerts, gl.DYNAMIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, guideBuf);
      gl.bufferData(gl.ARRAY_BUFFER, guideVerts, gl.DYNAMIC_DRAW);

      // 1. Shadow Pass
      if (useShadows) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFbo);
        gl.viewport(0, 0, SHADOW_SIZE, SHADOW_SIZE);
        gl.enable(gl.DEPTH_TEST);
        gl.disable(gl.BLEND);
        gl.clearColor(1, 1, 1, 1);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.useProgram(shadowProg);
        gl.uniformMatrix4fv(uniformLocation(shadowProg, 'uLightVP'), false, lightVP);
        gl.uniform1f(uniformLocation(shadowProg, 'uTime'), time);
        gl.uniform2fv(uniformLocation(shadowProg, 'uWindVec'), windVec);
        bindShadowAttribs(shadowProg, staticBuf);
        gl.drawArrays(gl.TRIANGLES, 0, staticVertCount);
        if (dynVertCount > 0) {
          bindShadowAttribs(shadowProg, dynamicBuf);
          gl.drawArrays(gl.TRIANGLES, 0, dynVertCount);
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      }

      // 2. Main Pass
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      // 2a. Sky Gradient Dome
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.useProgram(skyProg);
      gl.bindBuffer(gl.ARRAY_BUFFER, skyBuf);
      const skyPos = attribLocation(skyProg, 'aPos');
      gl.enableVertexAttribArray(skyPos);
      gl.vertexAttribPointer(skyPos, 2, gl.FLOAT, false, 0, 0);
      gl.uniform3fv(uniformLocation(skyProg, 'uSkyTop'), currentTheme.skyTop);
      gl.uniform3fv(uniformLocation(skyProg, 'uSkyBottom'), currentTheme.skyBottom);
      gl.uniform3fv(uniformLocation(skyProg, 'uSunColor'), currentTheme.sunColor);
      gl.uniform2f(uniformLocation(skyProg, 'uSunScreen'), 0.78, 0.80);
      gl.drawArrays(gl.TRIANGLES, 0, 6);

      const aspect = canvas.width / canvas.height;
      const fov = aspect < 0.85 ? 52 * Math.PI / 180 : 44 * Math.PI / 180;
      const proj = mat4Perspective(fov, aspect, 0.8, 840);
      const view = mat4LookAt(camEye, camTarget, [0, 1, 0]);
      const vp = mat4Multiply(proj, view);

      // 2b. Soft Stylized 3D Diorama + Solid Actors
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.useProgram(sceneProg);
      gl.uniformMatrix4fv(uniformLocation(sceneProg, 'uVP'), false, vp);
      gl.uniformMatrix4fv(uniformLocation(sceneProg, 'uLightVP'), false, lightVP);
      gl.uniform1f(uniformLocation(sceneProg, 'uTime'), time);
      gl.uniform2fv(uniformLocation(sceneProg, 'uWindVec'), windVec);
      gl.uniform3fv(uniformLocation(sceneProg, 'uSunDir'), sunDir);
      gl.uniform3fv(uniformLocation(sceneProg, 'uSunColor'), currentTheme.sunColor);
      gl.uniform3fv(uniformLocation(sceneProg, 'uAmbientSky'), currentTheme.ambientSky);
      gl.uniform3fv(uniformLocation(sceneProg, 'uAmbientGround'), currentTheme.ambientGround);
      gl.uniform3fv(uniformLocation(sceneProg, 'uShadowTint'), currentTheme.shadowTint);
      gl.uniform3fv(uniformLocation(sceneProg, 'uSkyBottom'), currentTheme.skyBottom);
      gl.uniform3fv(uniformLocation(sceneProg, 'uEye'), camEye);
      gl.uniform3fv(uniformLocation(sceneProg, 'uFairwayB'), currentTheme.fairwayB);
      gl.uniform3fv(uniformLocation(sceneProg, 'uGreenB'), currentTheme.greenB);
      gl.uniform1f(uniformLocation(sceneProg, 'uShadowSize'), SHADOW_SIZE);
      gl.uniform1f(uniformLocation(sceneProg, 'uUseShadow'), useShadows ? 1 : 0);
      if (useShadows) {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, shadowTex);
        gl.uniform1i(uniformLocation(sceneProg, 'uShadowMap'), 0);
      }

      bindSceneAttribs(sceneProg, staticBuf);
      gl.drawArrays(gl.TRIANGLES, 0, staticVertCount);
      if (dynVertCount > 0) {
        bindSceneAttribs(sceneProg, dynamicBuf);
        gl.drawArrays(gl.TRIANGLES, 0, dynVertCount);
      }
      if (guideVertCount > 0) {
        gl.uniform1f(uniformLocation(sceneProg, 'uUseShadow'), 0);
        bindSceneAttribs(sceneProg, guideBuf);
        gl.drawArrays(gl.TRIANGLES, 0, guideVertCount);
      }

      // 2c. Translucent Flowing Pastel Water Plane
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.useProgram(waterProg);
      gl.bindBuffer(gl.ARRAY_BUFFER, waterBuf);
      const wPos = attribLocation(waterProg, 'aPos');
      gl.enableVertexAttribArray(wPos);
      gl.vertexAttribPointer(wPos, 3, gl.FLOAT, false, 0, 0);
      gl.uniformMatrix4fv(uniformLocation(waterProg, 'uVP'), false, vp);
      gl.uniform1f(uniformLocation(waterProg, 'uTime'), time);
      gl.uniform3fv(uniformLocation(waterProg, 'uEye'), camEye);
      gl.uniform3fv(uniformLocation(waterProg, 'uWaterShallow'), currentTheme.waterShallow);
      gl.uniform3fv(uniformLocation(waterProg, 'uWaterDeep'), currentTheme.waterDeep);
      gl.uniform3fv(uniformLocation(waterProg, 'uSkyBottom'), currentTheme.skyBottom);
      gl.uniform3fv(uniformLocation(waterProg, 'uSunColor'), currentTheme.sunColor);
      gl.uniform3fv(uniformLocation(waterProg, 'uSunDir'), sunDir);
      gl.uniform4f(uniformLocation(waterProg, 'uIslandBox'), islandMeta.cx, islandMeta.cz, islandMeta.hx, islandMeta.hz);
      gl.uniform1f(uniformLocation(waterProg, 'uCornerR'), islandMeta.cornerR);
      gl.uniform1f(uniformLocation(waterProg, 'uArchipelago'), currentHole.islandMode === 'archipelago' ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }

    function destroy() {
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      gl.deleteBuffer(skyBuf);
      gl.deleteBuffer(staticBuf);
      gl.deleteBuffer(dynamicBuf);
      gl.deleteBuffer(guideBuf);
      gl.deleteBuffer(waterBuf);
      gl.deleteTexture(shadowTex);
      gl.deleteRenderbuffer(shadowDepthRb);
      gl.deleteFramebuffer(shadowFbo);
      gl.deleteProgram(skyProg);
      gl.deleteProgram(shadowProg);
      gl.deleteProgram(sceneProg);
      gl.deleteProgram(waterProg);
    }

    return {
      isWebGL: true,
      setHole,
      setCameraMode,
      getCameraMode: () => cameraMode,
      resetOrbit,
      nudgePitch,
      spawnSplash,
      spawnCelebrate,
      spawnBumperHit,
      spawnBoostBurst,
      spawnMudSplash,
      spawnWoodPuff,
      spawnPortalVfx,
      render,
      destroy
    };
  }

  // --- Graceful 2D Fallback (when WebGL is unavailable) ---
  function createFallback2DRenderer(canvas, golf, options = {}) {
    const ctx = canvas.getContext('2d');
    let currentHole = null;
    let cameraMode = 'follow';
    let dragPtr = null, lastX = 0, lastY = 0;
    const onDown = (e) => { dragPtr = e.pointerId; lastX = e.clientX; lastY = e.clientY; };
    const onMove = (e) => {
      if (e.pointerId !== dragPtr) return;
      const dx = e.clientX - lastX, dy = e.clientY - lastY;
      lastX = e.clientX; lastY = e.clientY;
      options.onDrag?.(dx, dy);
    };
    const onUp = (e) => { if (e.pointerId === dragPtr) dragPtr = null; };
    canvas.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    const rgbCss = c => `rgb(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)})`;
    function setHole(h) { currentHole = h; }
    function render(sceneState) {
      if (!currentHole || !ctx) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.floor(canvas.clientWidth * dpr));
      const h = Math.max(1, Math.floor(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      const theme = golf.themes[currentHole.course] || golf.themes.beginner;
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, rgbCss(theme.skyTop));
      grad.addColorStop(1, rgbCss(theme.waterDeep));
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      const b = currentHole.bounds;
      const bw = b.maxX - b.minX, bd = b.maxZ - b.minZ;
      const scale = Math.min((w * 0.82) / bw, (h * 0.82) / bd);
      const ox = w * 0.5 - ((b.minX + b.maxX) * 0.5) * scale;
      const oz = h * 0.5 - ((b.minZ + b.maxZ) * 0.5) * scale;
      const tx = x => ox + x * scale;
      const tz = z => oz + z * scale;
      ctx.fillStyle = currentHole.islandMode === 'archipelago' ? rgbCss(theme.waterShallow) : rgbCss(theme.rough);
      ctx.fillRect(tx(b.minX), tz(b.minZ), bw * scale, bd * scale);
      ctx.fillStyle = '#1b2428';
      ctx.beginPath();
      ctx.arc(tx(currentHole.cup.x), tz(currentHole.cup.z), golf.CUP_RADIUS * scale, 0, Math.PI * 2);
      ctx.fill();
      for (const ball of (sceneState.balls || [])) {
        ctx.fillStyle = ball.color || '#fff';
        ctx.beginPath();
        ctx.arc(tx(ball.x), tz(ball.z), Math.max(4, 0.8 * scale), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    return {
      isWebGL: false,
      setHole,
      setCameraMode: m => { cameraMode = m; },
      getCameraMode: () => cameraMode,
      resetOrbit: () => {},
      nudgePitch: () => {},
      spawnSplash: () => {},
      spawnCelebrate: () => {},
      spawnBumperHit: () => {},
      spawnBoostBurst: () => {},
      spawnMudSplash: () => {},
      spawnWoodPuff: () => {},
      spawnPortalVfx: () => {},
      render,
      destroy: () => {
        canvas.removeEventListener('pointerdown', onDown);
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
      }
    };
  }

  window.createGolfRenderer = createGolfRenderer;
})();
