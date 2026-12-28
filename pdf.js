// PDF ohne fremde Bibliothek: Ein Blatt sammelt Zeichenbefehle (Einheit pt, Ursprung oben links, A4 = 595 x 842).
// Daraus entsteht sowohl die Vorschau (Canvas) als auch die PDF-Datei (echte Schrift, scharf im Druck).
(function () {
  'use strict';
  const B = 595.28, H = 841.89;
  // Zeichenbreiten von Helvetica / Helvetica-Bold (Zeichen 32 bis 126), in 1/1000 der Schriftgröße
  const NORMAL = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
  const FETT = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584];
  const GRUND = { 'ä': 'a', 'ö': 'o', 'ü': 'u', 'Ä': 'A', 'Ö': 'O', 'Ü': 'U', 'é': 'e', 'è': 'e', 'á': 'a', 'à': 'a', 'ó': 'o', 'ç': 'c', 'ñ': 'n' };
  const SONDER = { 'ß': 611, 'Ø': 778, '–': 556, '·': 278, '°': 400 };
  const WIN = { '–': 0x96, '„': 0x84, '“': 0x93, '”': 0x94, '’': 0x92, '€': 0x80 };
  const breite = (t, g, fett) => {
    let s = 0;
    for (const z of t) {
      const c = (GRUND[z] || z).charCodeAt(0);
      s += SONDER[z] || (c >= 32 && c <= 126 ? (fett ? FETT : NORMAL)[c - 32] : 556);
    }
    return s * g / 1000;
  };

  class Dokument {
    constructor() { this.seiten = []; }
    seite() { this.seiten.push([]); return this; }
    get s() { return this.seiten[this.seiten.length - 1]; }
    // o: { g: Größe, fett, farbe: [r,g,b] 0..1, al: 'l' | 'm' | 'r', max: größte Breite }
    text(t, x, y, o = {}) {
      t = String(t); let g = o.g || 9.5;
      let w = breite(t, g, o.fett);
      if (o.max && w > o.max) { g *= o.max / w; w = o.max; }
      this.s.push({ k: 't', t, g, w, fett: !!o.fett, farbe: o.farbe || [0, 0, 0], x: o.al === 'm' ? x - w / 2 : o.al === 'r' ? x - w : x, y });
      return this;
    }
    linie(punkte, o = {}) { if (punkte.length > 1) this.s.push({ k: 'l', punkte, d: o.d || 0.6, farbe: o.farbe || [0, 0, 0], strich: o.strich || [] }); return this; }
    flaeche(x, y, b, h, farbe) { this.s.push({ k: 'f', x, y, b, h, farbe }); return this; }
    punkt(x, y, r, farbe, hohl) { this.s.push({ k: 'p', x, y, r, farbe, hohl: !!hohl }); return this; }

    malen(seite, breitePx) {
      const c = document.createElement('canvas'), f = breitePx / B;
      c.width = Math.round(B * f); c.height = Math.round(H * f);
      const x = c.getContext('2d');
      x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
      x.scale(f, f); x.lineJoin = 'round';
      const rgb = (a) => `rgb(${a.map((v) => Math.round(v * 255)).join(',')})`;
      for (const b of this.seiten[seite]) {
        x.fillStyle = x.strokeStyle = rgb(b.farbe);
        if (b.k === 't') {
          x.font = `${b.fett ? 'bold ' : ''}${b.g}px Helvetica, Arial, sans-serif`;
          const ist = x.measureText(b.t).width;
          x.save(); x.translate(b.x, b.y); if (ist) x.scale(b.w / ist, 1); x.fillText(b.t, 0, 0); x.restore();
        } else if (b.k === 'l') {
          x.lineWidth = b.d; x.setLineDash(b.strich); x.beginPath();
          b.punkte.forEach(([px, py], i) => (i ? x.lineTo(px, py) : x.moveTo(px, py))); x.stroke(); x.setLineDash([]);
        } else if (b.k === 'f') x.fillRect(b.x, b.y, b.b, b.h);
        else {
          x.beginPath(); x.arc(b.x, b.y, b.r, 0, 7);
          if (b.hohl) { x.fillStyle = '#fff'; x.fill(); x.lineWidth = 1.1; x.stroke(); } else x.fill();
        }
      }
      return c;
    }

    bytes(titel) {
      const n = (v) => (Math.round(v * 100) / 100).toString();
      const farbe = (a, op) => a.map(n).join(' ') + ' ' + op + '\n';
      // Text als WinAnsi-Hex: keine Sonderfälle mit Klammern oder Umlauten
      const hex = (t) => '<' + [...t].map((z) => { let c = WIN[z] || z.charCodeAt(0); if (c > 255) c = 63; return c.toString(16).padStart(2, '0'); }).join('') + '>';
      const inhalt = this.seiten.map((befehle) => {
        let s = '1 j 1 J\n';
        for (const b of befehle) {
          if (b.k === 't') s += `BT ${farbe(b.farbe, 'rg')}/F${b.fett ? 2 : 1} ${n(b.g)} Tf ${n(b.x)} ${n(H - b.y)} Td ${hex(b.t)} Tj ET\n`;
          else if (b.k === 'l') s += `${farbe(b.farbe, 'RG')}${n(b.d)} w ${b.strich.length ? '0 J' : '1 J'} [${b.strich.join(' ')}] 0 d ` + b.punkte.map(([x, y], i) => `${n(x)} ${n(H - y)} ${i ? 'l' : 'm'}`).join(' ') + ' S\n';
          else if (b.k === 'f') s += `${farbe(b.farbe, 'rg')}${n(b.x)} ${n(H - b.y - b.h)} ${n(b.b)} ${n(b.h)} re f\n`;
          else {
            const r = b.r, k = r * 0.5523, x = b.x, y = H - b.y, p = (...a) => a.map(n).join(' ');
            s += (b.hohl ? `1 1 1 rg ${farbe(b.farbe, 'RG')}1.1 w [] 0 d ` : farbe(b.farbe, 'rg')) +
              `${p(x + r, y)} m ${p(x + r, y + k, x + k, y + r, x, y + r)} c ${p(x - k, y + r, x - r, y + k, x - r, y)} c ${p(x - r, y - k, x - k, y - r, x, y - r)} c ${p(x + k, y - r, x + r, y - k, x + r, y)} c ${b.hohl ? 'b' : 'f'}\n`;
          }
        }
        return s;
      });
      // Alles ist reines ASCII, daher Zeichen = Bytes
      const obj = [];
      const N = this.seiten.length;
      obj.push('<< /Type /Catalog /Pages 2 0 R /Lang (de-DE) >>');
      obj.push(`<< /Type /Pages /Count ${N} /Kids [${this.seiten.map((_, i) => `${6 + i * 2} 0 R`).join(' ')}] >>`);
      ['Helvetica', 'Helvetica-Bold'].forEach((f) => obj.push(`<< /Type /Font /Subtype /Type1 /BaseFont /${f} /Encoding /WinAnsiEncoding >>`));
      obj.push(`<< /Title ${hex(titel)} >>`);
      inhalt.forEach((s, i) => {
        obj.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${B} ${H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${7 + i * 2} 0 R >>`);
        obj.push(`<< /Length ${s.length} >>\nstream\n${s}endstream`);
      });
      let aus = '%PDF-1.4\n'; const orte = [];
      obj.forEach((o, i) => { orte.push(aus.length); aus += `${i + 1} 0 obj\n${o}\nendobj\n`; });
      const xref = aus.length;
      aus += `xref\n0 ${obj.length + 1}\n0000000000 65535 f \n` + orte.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('');
      aus += `trailer\n<< /Size ${obj.length + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
      return new TextEncoder().encode(aus);
    }
  }
  window.Pdf = { Dokument, breite, B, H };
})();
