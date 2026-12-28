// Liest SYS, DIA und Puls vom Foto des Blutdruckmessgeräts (visomat comfort eco). Läuft komplett auf dem Handy.
// 1. Blaue Blende suchen, die Anzeige ist das Feld in ihrer Mitte   2. Anzeige gerade rechnen (700 x 1000)
// 3. An festen Stellen prüfen, welche der sieben Balken jeder Ziffer dunkel sind
(function (global) {
  'use strict';
  const B = 700, H = 1000;
  //        a b c d e f g   (a oben, dann im Uhrzeigersinn, g Mitte). 6, 7 und 9 gibt es in zwei Schreibweisen
  const MUSTER = [['0', '1111110'], ['1', '0110000'], ['2', '1101101'], ['3', '1111001'], ['4', '0110011'], ['5', '1011011'], ['6', '1011111'], ['6', '0011111'],
    ['7', '1110000'], ['7', '1110010'], ['8', '1111111'], ['9', '1111011'], ['9', '1110011'], ['', '0000000']].map(([z, m]) => [z, [...m].map(Number)]);
  // Ziffernfelder in der geraden Anzeige: linke Kante je Stelle (Hunderter, Zehner, Einer), Breite, oben, Höhe
  const ZEILEN = {
    sys: { x: [149, 306, 463], b: 140, y: 158, h: 263 },
    dia: { x: [151, 308, 464], b: 139, y: 465, h: 263 },
    puls: { x: [405, 473, 541], b: 59, y: 757, h: 103 },
  };
  // Mitte und halbe Größe der Messfelder je Balken, in Anteilen des Ziffernfelds; am Ende zwei Stellen, die immer hell sind
  const BALKEN = [[.52, .06, .2, .025], [.885, .26, .055, .1], [.85, .74, .055, .1], [.46, .945, .2, .025], [.1, .74, .055, .1], [.13, .26, .055, .1], [.5, .5, .2, .025]];
  const HELL = [[.5, .27, .12, .1], [.49, .72, .12, .1]];

  // ---------- 1. Anzeige finden ----------
  function maske(bild, schwelle) {
    const { data, width: w, height: h } = bild, m = new Uint8Array(w * h);
    for (let i = 0, p = 0; i < m.length; i++, p += 4) { const r = data[p], b = data[p + 2]; m[i] = b > 45 && (b - r) / b > schwelle && b > data[p + 1] * 1.12 ? 1 : 0; }
    // kleine Lücken in der Blende schließen
    const breit = (q, r, wert) => {
      const t = new Uint8Array(q.length), z = new Uint8Array(q.length);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let t1 = 1 - wert; for (let k = -r; k <= r; k++) { const xx = x + k; if (xx >= 0 && xx < w && q[y * w + xx] === wert) { t1 = wert; break; } } t[y * w + x] = t1; }
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let t1 = 1 - wert; for (let k = -r; k <= r; k++) { const yy = y + k; if (yy >= 0 && yy < h && t[yy * w + x] === wert) { t1 = wert; break; } } z[y * w + x] = t1; }
      return z;
    };
    return breit(breit(m, 2, 1), 2, 0);
  }
  // Die größten blauen Flächen, jeweils mit ihrer Hülle als Punkteliste
  function flaechen(m, w, h) {
    const nr = new Int32Array(w * h), stapel = new Int32Array(w * h), aus = []; let k = 0;
    for (let s = 0; s < m.length; s++) {
      if (!m[s] || nr[s]) continue;
      let n = 0, ende = 0; stapel[ende++] = s; nr[s] = ++k;
      const links = new Int32Array(h).fill(w), rechts = new Int32Array(h).fill(-1);
      while (n < ende) {
        const i = stapel[n++], x = i % w, y = (i / w) | 0; if (x < links[y]) links[y] = x; if (x > rechts[y]) rechts[y] = x;
        if (x > 0 && m[i - 1] && !nr[i - 1]) { nr[i - 1] = k; stapel[ende++] = i - 1; } if (x < w - 1 && m[i + 1] && !nr[i + 1]) { nr[i + 1] = k; stapel[ende++] = i + 1; }
        if (y > 0 && m[i - w] && !nr[i - w]) { nr[i - w] = k; stapel[ende++] = i - w; } if (y < h - 1 && m[i + w] && !nr[i + w]) { nr[i + w] = k; stapel[ende++] = i + w; }
      }
      if (ende < w * h * .008) continue;
      const p = []; for (let y = 0; y < h; y++) if (rechts[y] >= 0) { p.push([links[y], y]); p.push([rechts[y], y]); }
      aus.push({ n: ende, k, p });
    }
    return { nr, liste: aus.sort((a, b) => b.n - a.n).slice(0, 3) };
  }
  // Vier Ecken der Anzeige: von der Mitte nach außen laufen bis zur blauen Blende, je Seite eine Gerade durch die Treffer.
  // Fehlende Stücke (Spiegelung) und Ausreißer sind erlaubt.
  function ecken(fl, nr, w, h) {
    let r = null;
    for (let g = -44; g <= 44; g += 2) {
      const c = Math.cos(g * Math.PI / 180), s = Math.sin(g * Math.PI / 180); let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
      for (const [x, y] of fl.p) { const u = x * c + y * s, v = -x * s + y * c; if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v; }
      const f = (u1 - u0) * (v1 - v0); if (!r || f < r.f) r = { f, c, s, u0, u1, v0, v1 };
    }
    const um = (r.u0 + r.u1) / 2, vm = (r.v0 + r.v1) / 2, bb = (r.u1 - r.u0) * .33, hh = (r.v1 - r.v0) * .36;
    let q = [[um - bb, vm - hh], [um + bb, vm - hh], [um + bb, vm + hh], [um - bb, vm + hh]].map(([u, v]) => [u * r.c - v * r.s, u * r.s + v * r.c]);
    for (const [von, bis] of [[.25, .75], [.1, .9], [.06, .94]]) {
      const f = abbildung(q), lang = Math.hypot(q[3][0] - q[0][0], q[3][1] - q[0][1]), schritt = Math.max(.0008, .5 / lang);
      const seite = (dx, dy) => {
        const treffer = [];
        for (let i = 0; i <= 60; i++) {
          const t = von + (bis - von) * i / 60;
          for (let a = .12; a < .95; a += schritt) {
            const [x, y] = dx ? f(B * (.5 + dx * a), H * t) : f(B * t, H * (.5 + dy * a)), xi = Math.round(x), yi = Math.round(y);
            if (xi < 0 || yi < 0 || xi >= w || yi >= h) break;
            if (nr[yi * w + xi] === fl.k) { treffer.push([x, y]); break; }
          }
        }
        if (treffer.length < 12) return null;
        // Gerade mit den meisten Treffern, dann Ausgleich über diese Treffer
        let best = [], tol = Math.max(1, lang * .004);
        for (let i = 0; i < treffer.length; i += 2) for (let j = i + 8; j < treffer.length; j += 3) {
          const [x0, y0] = treffer[i], nx = -(treffer[j][1] - y0), ny = treffer[j][0] - x0, n = Math.hypot(nx, ny) || 1, l = treffer.filter(([x, y]) => Math.abs((x - x0) * nx + (y - y0) * ny) / n <= tol);
          if (l.length > best.length) best = l;
        }
        if (best.length < 12) return null;
        const mx = best.reduce((s, p) => s + p[0], 0) / best.length, my = best.reduce((s, p) => s + p[1], 0) / best.length; let xx = 0, xy = 0, yy = 0;
        best.forEach(([x, y]) => { xx += (x - mx) ** 2; xy += (x - mx) * (y - my); yy += (y - my) ** 2; });
        const wi = .5 * Math.atan2(2 * xy, xx - yy); return [mx, my, Math.cos(wi), Math.sin(wi)];
      };
      const li = seite(-1, 0), re = seite(1, 0), ob = seite(0, -1), un = seite(0, 1); if (!li || !re || !ob || !un) return null;
      const schnitt = ([x, y, dx, dy], [X, Y, DX, DY]) => { const t = ((X - x) * DY - (Y - y) * DX) / (dx * DY - dy * DX); return [x + t * dx, y + t * dy]; };
      q = [schnitt(ob, li), schnitt(ob, re), schnitt(un, re), schnitt(un, li)];
      const br = (Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) + Math.hypot(q[2][0] - q[3][0], q[2][1] - q[3][1])) / 2, ho = (Math.hypot(q[3][0] - q[0][0], q[3][1] - q[0][1]) + Math.hypot(q[2][0] - q[1][0], q[2][1] - q[1][1])) / 2;
      if (!(br > 20 && br / ho > .42 && br / ho < 1.05) || q.some(([x, y]) => x < -w * .1 || y < -h * .1 || x > w * 1.1 || y > h * 1.1)) return null;
    }
    return q;
  }

  // ---------- 2. Gerade rechnen ----------
  function abbildung(q) {   // Rechteck 700 x 1000 -> Viereck im Foto
    const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q, dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
    const n = dx1 * dy2 - dx2 * dy1, g = (dx3 * dy2 - dx2 * dy3) / n, h = (dx1 * dy3 - dx3 * dy1) / n;
    const a = x1 - x0 + g * x1, b = x3 - x0 + h * x3, d = y1 - y0 + g * y1, e = y3 - y0 + h * y3;
    return (x, y) => { const u = x / B, v = y / H, w = g * u + h * v + 1; return [(a * u + b * v + x0) / w, (d * u + e * v + y0) / w]; };
  }
  function gerade(bild, q) {
    const { data, width: w, height: h } = bild, f = abbildung(q), aus = new Uint8ClampedArray(B * H * 4);
    for (let y = 0, p = 0; y < H; y++) for (let x = 0; x < B; x++, p += 4) {
      let [sx, sy] = f(x + .5, y + .5); sx = Math.max(0, Math.min(w - 1.01, sx - .5)); sy = Math.max(0, Math.min(h - 1.01, sy - .5));
      const xi = sx | 0, yi = sy | 0, fx = sx - xi, fy = sy - yi, i = (yi * w + xi) * 4;
      for (let k = 0; k < 3; k++) aus[p + k] = (data[i + k] * (1 - fx) + data[i + 4 + k] * fx) * (1 - fy) + (data[i + w * 4 + k] * (1 - fx) + data[i + w * 4 + 4 + k] * fx) * fy;
      aus[p + 3] = 255;
    }
    return { data: aus, width: B, height: H };
  }

  // ---------- 3. Ziffern lesen ----------
  // Dunkelheit gegenüber der Umgebung (0 = Hintergrund, 1 = schwarz) als Summenbild, damit Schatten nicht stören
  function dunkel(bild) {
    const g = new Float32Array(B * H), K = 50, nx = B / K, ny = H / K, hell = new Float32Array(nx * ny);
    for (let i = 0, p = 0; i < g.length; i++, p += 4) g[i] = .3 * bild.data[p] + .59 * bild.data[p + 1] + .11 * bild.data[p + 2];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const l = []; for (let y = Math.max(0, j * K - 25); y < Math.min(H, j * K + 75); y += 5) for (let x = Math.max(0, i * K - 25); x < Math.min(B, i * K + 75); x += 5) l.push(g[y * B + x]);
      l.sort((a, b) => a - b); hell[j * nx + i] = Math.max(12, l[Math.floor(l.length * .8)]);
    }
    const s = new Float64Array((B + 1) * (H + 1));
    for (let y = 0; y < H; y++) {
      let z = 0; const v = Math.max(0, Math.min(ny - 1.001, y / K - .5)), j = v | 0, fv = v - j;
      for (let x = 0; x < B; x++) {
        const u = Math.max(0, Math.min(nx - 1.001, x / K - .5)), i = u | 0, fu = u - i, a = j * nx + i;
        const hg = (hell[a] * (1 - fu) + hell[a + 1] * fu) * (1 - fv) + (hell[a + nx] * (1 - fu) + hell[a + nx + 1] * fu) * fv;
        z += Math.max(0, Math.min(1, 1 - g[y * B + x] / hg)); s[(y + 1) * (B + 1) + x + 1] = s[y * (B + 1) + x + 1] + z;
      }
    }
    return (x0, y0, x1, y1) => {
      x0 = Math.max(0, Math.round(x0)); y0 = Math.max(0, Math.round(y0)); x1 = Math.min(B, Math.round(x1)); y1 = Math.min(H, Math.round(y1));
      if (x1 <= x0 || y1 <= y0) return 0;
      const W = B + 1; return (s[y1 * W + x1] - s[y0 * W + x1] - s[y1 * W + x0] + s[y0 * W + x0]) / ((x1 - x0) * (y1 - y0));
    };
  }
  function ziffer(mittel, x, y, b, h, t, hunderter) {
    const mess = ([u, v, du, dv]) => mittel(x + (u - du) * b, y + (v - dv) * h, x + (u + du) * b, y + (v + dv) * h);
    const d = BALKEN.map(mess), stoer = HELL.reduce((s, f) => s + mess(f), 0);
    let best = null;
    for (const [z, m] of MUSTER) {
      if (hunderter && !/^[12]?$/.test(z)) continue;   // vorn steht nur 1, 2 oder nichts; Balken f liegt dort auf der Schrift „SYS“
      let p = 0, rand = 1; for (let i = 0; i < 7; i++) { if (hunderter && i === 5) continue; const e = m[i] ? d[i] - t : t - d[i]; p += e; const r = m[i] ? e : e * .6; if (r < rand) rand = r; }   // „aus“ muss eindeutiger sein als „an“: eine Spiegelung kann einen Balken verschlucken
      if (!best || p > best.p) best = { z, p, rand, m };
    }
    if (!hunderter) best.p -= stoer;
    best.rand = Math.min(best.rand, 1.6 * t - stoer / 2); best.d = d; return best;
  }
  function zeile(mittel, z, dx, dy, sx, sy, t) {
    const teile = z.x.map((x, i) => ziffer(mittel, x * sx + dx, z.y * sy + dy, z.b * sx, z.h * sy, t, i === 0));
    return { teile, p: teile.reduce((s, e) => s + e.p, 0) - (teile[2].z === '' ? 3 : 0) - (teile[1].z === '' ? 3 : 0) };
  }
  // Eigene Schwelle je Zeile: Spiegelt das Glas, sind die Balken unten viel blasser als oben.
  // Gesucht ist die größte Lücke zwischen hellen und dunklen Messfeldern, ungefähr in der Mitte dazwischen.
  function schwelle(teile, t) {
    const l = [...teile[0].d.filter((_, i) => i !== 5), ...teile[1].d, ...teile[2].d].sort((a, b) => a - b), L = (l[l.length - 1] + l[l.length - 2] + l[l.length - 3] + l[l.length - 4]) / 4;
    if (L < .16) return t;
    let best = 0, aus = L * .5;
    for (let i = 1; i < l.length; i++) { const m = (l[i] + l[i - 1]) / 2; if (m > L * .3 && m < L * .7 && l[i] - l[i - 1] > best) { best = l[i] - l[i - 1]; aus = m; } }
    return aus;
  }
  function ziffern(bild) {
    const mittel = dunkel(bild);
    // Schwarzwert der Balken: dunkelste kleine Felder im Bereich der großen Ziffern
    const l = []; for (let y = 160; y < 730; y += 12) for (let x = 230; x < 610; x += 12) l.push(mittel(x, y, x + 12, y + 12));
    l.sort((a, b) => a - b); const schwarz = l[Math.floor(l.length * .93)], t = schwarz * .5;
    if (schwarz < .22) return null;   // kaum Kontrast
    let best = null;
    const such = (dxs, dys, sxs, sys) => { for (const sx of sxs) for (const sy of sys) for (const dx of dxs) for (const dy of dys) { const p = zeile(mittel, ZEILEN.sys, dx, dy, sx, sy, t).p + zeile(mittel, ZEILEN.dia, dx, dy, sx, sy, t).p + zeile(mittel, ZEILEN.puls, dx, dy, sx, sy, t).p; if (!best || p > best.p) best = { p, dx, dy, sx, sy }; } };
    const um = (m, r, s) => { const a = []; for (let v = m - r; v <= m + r + 1e-9; v += s) a.push(v); return a; };
    such(um(0, 35, 7), um(0, 35, 7), [.95, 1, 1.05], [.95, 1, 1.05]);
    such(um(best.dx, 8, 4), um(best.dy, 8, 4), um(best.sx, .03, .015), um(best.sy, .03, .015));
    const aus = { schwarz };
    for (const [name, z] of Object.entries(ZEILEN)) {
      let r, tz = t;
      for (let k = 0; k < 2; k++) {
        r = null; for (const dx of um(best.dx, 8, 2)) for (const dy of um(best.dy, 8, 2)) { const e = zeile(mittel, z, dx, dy, best.sx, best.sy, tz); if (!r || e.p > r.p) r = { ...e, t: tz }; }
        tz = schwelle(r.teile, tz);
      }
      // Vorn leer nur, wenn dort wirklich nichts ist: sonst würde aus einer überstrahlten 161 eine 61
      const rest = r.teile[0].z === '' && Math.max(r.teile[0].d[1], r.teile[0].d[2]) > r.t * .4;
      const text = r.teile.map((e) => e.z).join(''), sicher = rest ? 0 : Math.min(...r.teile.map((e) => e.rand)) / r.t;
      aus[name] = { wert: /^\d{2,3}$/.test(text) && r.teile[1].z !== '' && r.teile[2].z !== '' && !(text.length === 3 && !/^[12]/.test(text)) ? Number(text) : null, sicher, p: r.p };
    }
    aus.p = (aus.sys.p + aus.dia.p + aus.puls.p) / t;
    return aus;
  }

  // Foto als { data, width, height } (RGBA). Ergebnis: null (kein Gerät gefunden) oder { sys, dia, puls (Zahl oder null, wenn unsicher), anzeige }
  function lies(bild, grenze = .3) {
    // zum Suchen verkleinern
    const f = Math.max(1, Math.ceil(Math.max(bild.width, bild.height) / 750)), w = (bild.width / f) | 0, h = (bild.height / f) | 0, klein = { data: new Uint8ClampedArray(w * h * 4), width: w, height: h };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let k = 0; k < 3; k++) { let s = 0; for (let j = 0; j < f; j++) for (let i = 0; i < f; i++) s += bild.data[((y * f + j) * bild.width + x * f + i) * 4 + k]; klein.data[(y * w + x) * 4 + k] = s / (f * f); }
    let best = null;
    for (const s of [.55, .45, .65, .75, .38]) {
      const m = maske(klein, s);
      const { nr, liste } = flaechen(m, w, h);
      for (const fl of liste) {
        const q = ecken(fl, nr, w, h); if (!q) continue;
        const anzeige = gerade(bild, q.map(([x, y]) => [(x + .5) * f, (y + .5) * f])), z = ziffern(anzeige);
        if (z && (!best || z.p > best.p)) best = { ...z, anzeige };
      }
      if (best && Math.min(best.sys.sicher, best.dia.sicher, best.puls.sicher) > .5) break;
    }
    if (!best) return null;
    const wert = (n, a, b) => (best[n].sicher >= grenze && best[n].wert >= a && best[n].wert <= b ? best[n].wert : null);
    const aus = { sys: wert('sys', 50, 280), dia: wert('dia', 25, 180), puls: wert('puls', 25, 250), anzeige: best.anzeige, genau: { sys: best.sys, dia: best.dia, puls: best.puls } };
    if (aus.sys !== null && aus.dia !== null && aus.dia >= aus.sys) aus.sys = aus.dia = null;
    return aus;
  }
  global.Lesen = { lies, ZEILEN, BALKEN, MUSTER, _: { maske, flaechen, ecken, dunkel, ziffer, ziffern } };
})(typeof window === 'undefined' ? globalThis : window);
