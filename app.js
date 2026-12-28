'use strict';
// Private Blutdruck-App. Alle Werte liegen nur im Speicher dieses Geräts (localStorage), nichts geht ins Netz.
const APP_VERSION = '3';
const SPEICHER = 'blutdruck-v1';
const $ = (id) => document.getElementById(id);
const FACH = { m: 'Morgens', i: 'Mittags', a: 'Abends' };
const FAECHER = ['m', 'i', 'a'];
const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const TAGE = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];

// ---------- Datum ----------
const zwei = (n) => String(n).padStart(2, '0');
const iso = (d) => `${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}`;
const alsDatum = (s) => { const [j, m, t] = s.split('-').map(Number); return new Date(j, m - 1, t, 12); };
const plusTage = (s, n) => { const d = alsDatum(s); d.setDate(d.getDate() + n); return iso(d); };
const kurz = (s) => { const [j, m, t] = s.split('-'); return `${t}.${m}.${j}`; };
const wt = (s) => TAGE[alsDatum(s).getDay()];
const heute = () => iso(new Date());
const fachVon = (zeit) => { const h = Number(zeit.slice(0, 2)); return h < 11 ? 'm' : h < 17 ? 'i' : 'a'; };
const esc = (s) => String(s).replace(/[&<>"']/g, (z) => `&#${z.charCodeAt(0)};`);
const kg = (n) => n.toLocaleString('de-DE', { maximumFractionDigits: 1 });

// ---------- Speicher ----------
// messungen: [{ id, d: 'JJJJ-MM-TT', z: 'HH:MM', f: 'm'|'i'|'a', sys, dia, puls (oder null), t: geändert }]
// gewicht: { 'JJJJ-MM-TT': kg }
const leer = () => ({ v: 1, messungen: [], gewicht: {}, einst: { name: '', geb: '', geraet: 'visomat comfort eco', gSys: 135, gDia: 85 }, gesichert: 0, seitSicherung: 0, spanne: 30 });
const istDatum = (s) => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && iso(alsDatum(s)) === s;
const imBereich = (n, a, b) => typeof n === 'number' && Number.isInteger(n) && n >= a && n <= b;
const gueltig = (m) => m && typeof m.id === 'string' && istDatum(m.d) && /^([01]\d|2[0-3]):[0-5]\d$/.test(m.z) && FAECHER.includes(m.f) &&
  imBereich(m.sys, 50, 280) && imBereich(m.dia, 25, 180) && m.dia < m.sys && (m.puls === null || imBereich(m.puls, 25, 250));

function saeubern(roh) {
  if (!roh || roh.v !== 1 || !Array.isArray(roh.messungen)) throw new Error('unbekannter Inhalt');
  const d = leer();
  d.messungen = roh.messungen.filter(gueltig).map(({ id, d: tag, z, f, sys, dia, puls, t }) => ({ id, d: tag, z, f, sys, dia, puls, t: Number(t) || 0 }));
  Object.entries(roh.gewicht || {}).forEach(([k, w]) => { if (istDatum(k) && w >= 20 && w <= 350) d.gewicht[k] = w; });
  const e = roh.einst || {};
  ['name', 'geraet'].forEach((k) => { if (typeof e[k] === 'string') d.einst[k] = e[k].slice(0, 60); });
  if (istDatum(e.geb)) d.einst.geb = e.geb;
  if (imBereich(e.gSys, 80, 220)) d.einst.gSys = e.gSys;
  if (imBereich(e.gDia, 40, 140)) d.einst.gDia = e.gDia;
  d.gesichert = Number(roh.gesichert) || 0;
  d.seitSicherung = Number(roh.seitSicherung) || 0;
  d.spanne = [7, 30, 90].includes(roh.spanne) ? roh.spanne : 30;
  return d;
}

let data = leer();
function laden() {
  const text = localStorage.getItem(SPEICHER);
  if (!text) { data = leer(); return; }
  try { data = saeubern(JSON.parse(text)); } catch (e) {
    // Unlesbar: Inhalt beiseitelegen statt überschreiben
    try { localStorage.setItem(`${SPEICHER}-defekt-${Date.now()}`, text); } catch (e2) { /* voll */ }
    data = leer();
    setTimeout(() => alert('Die gespeicherten Werte waren nicht lesbar. Sie wurden beiseitegelegt. Bitte unter Einstellungen die letzte Sicherung einlesen.'), 300);
  }
}
function speichern() {
  try { localStorage.setItem(SPEICHER, JSON.stringify(data)); return true; } catch (e) {
    alert('Speichern hat nicht geklappt, der Speicher des Browsers ist voll oder gesperrt. Der letzte Eintrag ist NICHT gesichert.');
    return false;
  }
}
// Änderung ausführen und speichern; klappt das Speichern nicht, bleibt der alte Stand
function aendern(tun) {
  const vorher = JSON.stringify(data);
  tun();
  if (speichern()) { zeichnen(); return true; }
  data = JSON.parse(vorher); zeichnen();
  return false;
}

// ---------- Auswertung ----------
const sortiert = (l) => [...l].sort((a, b) => (a.d + a.z).localeCompare(b.d + b.z) || a.t - b.t);
const zeitraum = (von, bis) => sortiert(data.messungen.filter((m) => m.d >= von && m.d <= bis));
const istHoch = (m) => m.sys >= data.einst.gSys || m.dia >= data.einst.gDia;
function schnitt(l) {
  if (!l.length) return null;
  const mw = (a) => (a.length ? Math.round(a.reduce((s, n) => s + n, 0) / a.length) : null);
  return { n: l.length, sys: mw(l.map((m) => m.sys)), dia: mw(l.map((m) => m.dia)), puls: mw(l.map((m) => m.puls).filter((p) => p !== null)) };
}

// ---------- Anzeige ----------
let tagGezeichnet = '';
function zeichnen() {
  const h = heute(); tagGezeichnet = h;
  $('heuteDatum').textContent = `${wt(h)}, ${kurz(h)}`;
  $('heute').innerHTML = FAECHER.map((f) => {
    const l = zeitraum(h, h).filter((m) => m.f === f), m = l[l.length - 1];
    return m
      ? `<button class="fach" data-id="${esc(m.id)}"><span class="t">${FACH[f]}</span><span class="w">${m.sys}/${m.dia}</span><span class="n">${m.puls === null ? '' : 'Puls ' + m.puls + ' · '}${m.z}</span></button>`
      : `<button class="fach" data-neu="${f}" aria-label="${FACH[f]} eintragen"><span class="t">${FACH[f]}</span><span class="plus">+</span><span class="n">eintragen</span></button>`;
  }).join('');

  const gibtWas = data.messungen.length > 0;
  $('leer').hidden = gibtWas; $('uebersicht').hidden = !gibtWas; $('pdfBtn').disabled = !gibtWas;
  zeichneUebersicht(); zeichneVerlauf(); zeichneHinweis();
}

function zeichneUebersicht() {
  document.querySelectorAll('#spanne button').forEach((b) => b.setAttribute('aria-pressed', Number(b.dataset.tage) === data.spanne));
  const l = zeitraum(plusTage(heute(), 1 - data.spanne), heute()), s = schnitt(l);
  if (!s) { $('schnitt').innerHTML = `<p class="leise">In den letzten ${data.spanne} Tagen nichts gemessen.</p>`; $('diagramm').innerHTML = ''; return; }
  const hoch = l.filter(istHoch).length;
  $('schnitt').innerHTML = `<div class="gross"><b>${s.sys}/${s.dia}</b><span class="leise">mmHg${s.puls === null ? '' : ` · Puls ${s.puls}`}</span></div>
    <p class="leise">${s.n} ${s.n === 1 ? 'Messung' : 'Messungen'}, ${hoch ? `${hoch} davon` : 'keine'} ab ${data.einst.gSys}/${data.einst.gDia}</p>
    <div class="je">${FAECHER.map((f) => { const x = schnitt(l.filter((m) => m.f === f)); return `<div><span>${FACH[f]}</span><b>${x ? `${x.sys}/${x.dia}` : '–'}</b></div>`; }).join('')}</div>`;
  zeichneDiagramm(l);
}

const minuten = (m) => alsDatum(m.d).getTime() / 60000 + Number(m.z.slice(0, 2)) * 60 + Number(m.z.slice(3));
// Gemeinsame Achsenrechnung für App und PDF
function achsen(l, x0, x1, y0, y1) {
  const { gSys, gDia } = data.einst;
  const min = Math.floor((Math.min(gDia, ...l.map((m) => m.dia)) - 5) / 20) * 20, max = Math.ceil((Math.max(gSys, ...l.map((m) => m.sys)) + 5) / 20) * 20;
  const a = minuten(l[0]), b = minuten(l[l.length - 1]);
  const stufen = []; for (let v = min; v <= max; v += 20) stufen.push(v);
  return { stufen, x: (m) => (b > a ? x0 + (minuten(m) - a) / (b - a) * (x1 - x0) : (x0 + x1) / 2), y: (v) => y1 - (v - min) / (max - min) * (y1 - y0) };
}

function zeichneDiagramm(l) {
  const box = $('diagramm');
  if (l.length < 2) { box.innerHTML = '<p class="leise">Ab der zweiten Messung erscheint hier die Kurve.</p>'; return; }
  const B = 340, H = 176, x0 = 30, x1 = B - 10, y0 = 10, y1 = H - 22, { gSys, gDia } = data.einst;
  const k = achsen(l, x0 + 6, x1 - 4, y0, y1), punkte = l.length <= 45;
  const reihe = (feld, farbe, hohl) => `<polyline points="${l.map((m) => `${k.x(m).toFixed(1)},${k.y(m[feld]).toFixed(1)}`).join(' ')}" fill="none" stroke="${farbe}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>` +
    (punkte ? l.map((m) => `<circle cx="${k.x(m).toFixed(1)}" cy="${k.y(m[feld]).toFixed(1)}" r="${hohl ? 3.2 : 4}" fill="${hohl ? 'var(--card)' : farbe}" stroke="${hohl ? farbe : 'var(--card)'}" stroke-width="${hohl ? 2 : 1.5}"/>`).join('') : '');
  const grenze = (v) => `<line x1="${x0}" x2="${x1}" y1="${k.y(v)}" y2="${k.y(v)}" stroke="var(--leise)" stroke-width="1.5" stroke-dasharray="6 4"/>`;
  const von = l[0].d, bis = l[l.length - 1].d;
  box.innerHTML = `<svg viewBox="0 0 ${B} ${H}" role="img" aria-label="Verlauf von oberem und unterem Wert">
    ${k.stufen.map((v) => `<line x1="${x0}" x2="${x1}" y1="${k.y(v)}" y2="${k.y(v)}" stroke="var(--line)"/><text x="${x0 - 5}" y="${k.y(v) + 4}" text-anchor="end">${v}</text>`).join('')}
    ${grenze(gSys)}${grenze(gDia)}
    <line id="faden" y1="${y0}" y2="${y1}" stroke="var(--leise)" visibility="hidden"/>
    ${reihe('sys', 'var(--sys)')}${reihe('dia', 'var(--dia)', true)}
    <text x="${x0}" y="${H - 5}">${kurz(von).slice(0, 6)}</text>${bis !== von ? `<text x="${x1}" y="${H - 5}" text-anchor="end">${kurz(bis).slice(0, 6)}</text>` : ''}
  </svg><div class="legende"><span><i style="background:var(--sys)"></i>Oberer Wert</span><span><i class="hohl"></i>Unterer Wert</span><span>- - Richtwert ${gSys}/${gDia}</span></div><div class="tip" hidden></div>`;
  // Finger oder Maus: nächste Messung anzeigen
  const svg = box.querySelector('svg'), tip = box.querySelector('.tip'), faden = box.querySelector('#faden');
  const zeig = (e) => {
    const r = svg.getBoundingClientRect(), px = (e.clientX - r.left) / r.width * B;
    const m = l.reduce((a, b) => (Math.abs(k.x(b) - px) < Math.abs(k.x(a) - px) ? b : a)), x = k.x(m);
    faden.setAttribute('x1', x); faden.setAttribute('x2', x); faden.setAttribute('visibility', 'visible');
    tip.hidden = false; tip.textContent = `${kurz(m.d).slice(0, 6)} ${m.z}  ${m.sys}/${m.dia}${m.puls === null ? '' : '  P ' + m.puls}`;
    tip.style.left = Math.max(0, Math.min(r.width - tip.offsetWidth, x / B * r.width - tip.offsetWidth / 2)) + 'px';
  };
  const weg = () => { tip.hidden = true; faden.setAttribute('visibility', 'hidden'); };
  svg.onpointerdown = svg.onpointermove = zeig; svg.onpointerleave = svg.onpointercancel = weg;
}

let monateOffen = 2;
function zeichneVerlauf() {
  const tage = new Map();
  sortiert(data.messungen).forEach((m) => { if (!tage.has(m.d)) tage.set(m.d, []); tage.get(m.d).push(m); });
  const monate = new Map();
  [...tage.keys()].sort().reverse().forEach((d) => { const k = d.slice(0, 7); if (!monate.has(k)) monate.set(k, []); monate.get(k).push(d); });
  const alle = [...monate];
  $('verlauf').innerHTML = alle.slice(0, monateOffen).map(([k, ds]) => `<h2 class="monat">${MONATE[Number(k.slice(5)) - 1]} ${k.slice(0, 4)}</h2><div class="tage">` +
    ds.map((d) => `<div class="tag"><div class="d"><b>${d.slice(8)}.</b><small>${wt(d)}</small></div><div>` +
      tage.get(d).map((m) => `<button class="mess" data-id="${esc(m.id)}"><span class="z"><em>${FACH[m.f]}</em>${m.z}</span><span><b>${m.sys}/${m.dia}</b>${istHoch(m) ? '<span class="hoch">erhöht</span>' : ''}</span><span class="p">${m.puls === null ? '' : 'Puls ' + m.puls}</span></button>`).join('') +
      (data.gewicht[d] ? `<div class="kg">Gewicht ${kg(data.gewicht[d])} kg</div>` : '') + '</div></div>').join('') + '</div>').join('') +
    (alle.length > monateOffen ? '<div class="knoepfe"><button class="neben" id="mehr">Ältere Monate zeigen</button></div>' : '');
  if ($('mehr')) $('mehr').onclick = () => { monateOffen += 6; zeichneVerlauf(); };
}

function zeichneHinweis() {
  // An die Sicherung erinnern: ab 20 ungesicherten Messungen
  const n = data.seitSicherung;
  $('hinweis').hidden = n < 20;
  $('hinweis').textContent = `${n} Messungen sind noch nicht gesichert. Hier tippen und die Sicherung zum Beispiel an dich selbst schicken.`;
}

let toastUhr;
function toast(text, knopf, tun) {
  const t = $('toast'); t.textContent = text;
  if (knopf) { const b = document.createElement('button'); b.textContent = knopf; b.onclick = () => { t.classList.remove('show'); tun(); }; t.append(b); }
  t.classList.add('show'); clearTimeout(toastUhr); toastUhr = setTimeout(() => t.classList.remove('show'), knopf ? 6000 : 3000);
}

// ---------- Eintragen ----------
let offen = null, fach = 'm', fachGewaehlt = false;
const WERTE = ['eSys', 'eDia', 'ePuls'];
function setzeFach(f) { fach = f; document.querySelectorAll('#eZeitfach button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.fach === f)); }
function setzeGewicht() { const g = data.gewicht[$('eDatum').value]; $('eGewicht').value = g ? kg(g) : ''; }
function oeffneEintrag(m, f, foto) {
  offen = m || null; $('toast').classList.remove('show');
  const jetzt = foto ? foto.wann : new Date();
  $('eFoto').hidden = !foto;
  $('eTitel').textContent = m ? 'Messung ändern' : 'Messung eintragen';
  $('eSys').value = m ? m.sys : ''; $('eDia').value = m ? m.dia : ''; $('ePuls').value = m && m.puls !== null ? m.puls : '';
  $('eDatum').value = m ? m.d : iso(jetzt); $('eDatum').max = heute();
  $('eZeit').value = m ? m.z : `${zwei(jetzt.getHours())}:${zwei(jetzt.getMinutes())}`;
  setzeGewicht();
  fachGewaehlt = !!(m || f); setzeFach(m ? m.f : f || fachVon($('eZeit').value));
  $('eMeldung').textContent = ''; $('eLoeschen').hidden = !m; $('eSichern').textContent = 'Speichern';
  $('eintrag').hidden = false;
  if (!m && !foto) $('eSys').focus({ preventScroll: true });   // Zahlentastatur gleich offen
}
// ---------- Foto vom Messgerät ----------
// Das Foto wird nur zum Ablesen benutzt und danach vergessen
async function fotoLesen(datei) {
  const alt = Date.now() - datei.lastModified;   // Zeitpunkt des Fotos; bei unbrauchbarer Angabe zählt jetzt
  oeffneEintrag(null, null, { wann: alt > 0 && alt < 864e5 ? new Date(datei.lastModified) : new Date() });
  const bild = $('eBild'), x = bild.getContext('2d'), text = (t) => { $('eFotoText').textContent = t; };
  x.clearRect(0, 0, bild.width, bild.height); text('Foto wird gelesen …'); $('eSichern').disabled = true;
  await new Promise((r) => setTimeout(r, 60));   // erst anzeigen, dann rechnen
  let e = null, c = null;
  try {
    const b = await createImageBitmap(datei, { imageOrientation: 'from-image' }), f = Math.min(1, 1500 / Math.max(b.width, b.height));
    c = document.createElement('canvas'); c.width = Math.round(b.width * f); c.height = Math.round(b.height * f);
    const cx = c.getContext('2d', { willReadFrequently: true }); cx.imageSmoothingQuality = 'high'; cx.drawImage(b, 0, 0, c.width, c.height); b.close();
    e = Lesen.lies(cx.getImageData(0, 0, c.width, c.height));
  } catch (err) { console.warn(err); }
  $('eSichern').disabled = false;
  if ($('eintrag').hidden) return;
  if (!e) {
    if (c) { const f = Math.min(bild.width / c.width, bild.height / c.height); x.drawImage(c, (bild.width - c.width * f) / 2, (bild.height - c.height * f) / 2, c.width * f, c.height * f); }
    text('Die Anzeige war nicht zu finden. Das Gerät mit dem ganzen blauen Rahmen gerade und ohne Spiegelung fotografieren, oder die Werte eintippen.'); return;
  }
  const a = document.createElement('canvas'); a.width = 700; a.height = 1000; a.getContext('2d').putImageData(new ImageData(e.anzeige.data, 700, 1000), 0, 0);
  x.drawImage(a, 0, 120, 700, 783, 0, 0, bild.width, bild.height);
  const fehlt = [];
  [['eSys', e.sys, 'SYS'], ['eDia', e.dia, 'DIA'], ['ePuls', e.puls, 'Puls']].forEach(([id, w, n]) => { $(id).value = w === null ? '' : w; if (w === null) fehlt.push([id, n]); });
  text(fehlt.length ? `${fehlt.map((t) => t[1]).join(' und ')} war nicht sicher zu lesen. Bitte eintippen.` : 'Stimmt das mit der Anzeige überein? Dann speichern.');
  if (fehlt.length) $(fehlt[0][0]).focus({ preventScroll: true });
}
function eintragSichern(e) {
  e.preventDefault();
  const zahl = (id) => { const t = $(id).value.trim(); return t === '' ? null : Number(t); };
  const meld = (t, id) => { $('eMeldung').textContent = t; if (id) $(id).focus(); };
  const m = { id: offen ? offen.id : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`, d: $('eDatum').value, z: $('eZeit').value.slice(0, 5), f: fach, sys: zahl('eSys'), dia: zahl('eDia'), puls: zahl('ePuls'), t: Date.now() };
  if (m.sys === null) return meld('Der obere Wert (SYS) fehlt.', 'eSys');
  if (!imBereich(m.sys, 50, 280)) return meld('SYS muss zwischen 50 und 280 liegen.', 'eSys');
  if (m.dia === null) return meld('Der untere Wert (DIA) fehlt.', 'eDia');
  if (!imBereich(m.dia, 25, 180)) return meld('DIA muss zwischen 25 und 180 liegen.', 'eDia');
  if (m.dia >= m.sys) return meld('DIA muss kleiner sein als SYS. Vertauscht?', 'eDia');
  if (m.puls !== null && !imBereich(m.puls, 25, 250)) return meld('Der Puls muss zwischen 25 und 250 liegen.', 'ePuls');
  if (!istDatum(m.d) || !gueltig(m)) return meld('Bitte Datum und Uhrzeit prüfen.');
  if (m.d + m.z > iso(new Date()) + `${zwei(new Date().getHours())}:${zwei(new Date().getMinutes())}`) return meld('Der Zeitpunkt liegt in der Zukunft.');
  const gText = $('eGewicht').value.trim().replace(',', '.'), g = gText === '' ? null : Math.round(Number(gText) * 10) / 10;
  if (g !== null && !(g >= 20 && g <= 350)) return meld('Das Gewicht muss zwischen 20 und 350 kg liegen.', 'eGewicht');
  const neu = !offen;
  const ok = aendern(() => {
    data.messungen = data.messungen.filter((x) => x.id !== m.id).concat(m);
    if (g === null) delete data.gewicht[m.d]; else data.gewicht[m.d] = g;
    data.seitSicherung++;
  });
  if (!ok) return;
  document.activeElement.blur(); $('eintrag').hidden = true;
  if (neu && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});   // Browser soll nichts von selbst aufräumen
  if (m.sys >= 180 || m.dia >= 110) {
    setTimeout(() => alert(`${m.sys}/${m.dia} ist ein sehr hoher Wert.\n\nFünf Minuten ruhig sitzen und noch einmal messen. Bleibt er so hoch, noch heute einen Arzt anrufen (außerhalb der Sprechzeiten 116 117).\n\nBei Brustschmerz, Atemnot, Lähmung, Seh- oder Sprachstörung sofort 112.`), 350);
  } else toast('Gespeichert');
}
function eintragLoeschen() {
  const weg = offen;
  if (!aendern(() => { data.messungen = data.messungen.filter((x) => x.id !== weg.id); })) return;
  $('eintrag').hidden = true;
  toast('Messung gelöscht', 'Rückgängig', () => aendern(() => { data.messungen.push(weg); }));
}

// ---------- PDF ----------
function bauePdf(von, bis) {
  const l = zeitraum(von, bis), e = data.einst, d = new Pdf.Dokument();
  const L = 45, R = Pdf.B - 45, GRAU = [.38, .38, .42], LINIE = [.62, .62, .66], HELL = [.93, .94, .96], BLAU = [.145, .49, .878], ORANGE = [.86, .37, .1];
  d.seite();
  d.text('Blutdruckwerte', L, 62, { g: 20, fett: true });
  d.text(`${kurz(von)} – ${kurz(bis)}`, R, 62, { g: 12, fett: true, al: 'r' });
  let y = 80;
  const person = [e.name, e.geb && `geb. ${kurz(e.geb)}`].filter(Boolean).join(', ');
  if (person) d.text(person, L, y, { g: 11, max: 330 });
  d.text(`Selbstmessung${e.geraet ? ', ' + e.geraet : ''}`, person ? R : L, y, { g: 9, farbe: GRAU, al: person ? 'r' : 'l', max: 230 });

  // Übersicht: Durchschnitt je Tageszeit
  y = 96;
  const tage = new Set(l.map((m) => m.d)).size, hoch = l.filter(istHoch).length;
  const spalten = [['Durchschnitt gesamt', l], ...FAECHER.map((f) => [FACH[f], l.filter((m) => m.f === f)])], sb = (R - L) / 4;
  d.flaeche(L, y, R - L, 47, HELL);
  spalten.forEach(([titel, ll], i) => {
    const s = schnitt(ll), x = L + sb * i + 10;
    d.text(titel, x, y + 14, { g: 8.5, farbe: GRAU });
    d.text(s ? `${s.sys}/${s.dia}` : '–', x, y + 30, { g: 15, fett: true });
    if (s) d.text(`${s.puls === null ? '' : `Puls ${s.puls} · `}${s.n} ${s.n === 1 ? 'Messung' : 'Messungen'}`, x, y + 41, { g: 8, farbe: GRAU });
  });
  y += 61;
  const hMax = l.reduce((a, m) => (m.sys > a.sys ? m : a)), hMin = l.reduce((a, m) => (m.sys < a.sys ? m : a));
  d.text(`Höchster: ${hMax.sys}/${hMax.dia} (${kurz(hMax.d)})   Niedrigster: ${hMin.sys}/${hMin.dia} (${kurz(hMin.d)})   Ab ${e.gSys}/${e.gDia}: ${hoch} von ${l.length}   Gemessen an ${tage} ${tage === 1 ? 'Tag' : 'Tagen'}`, L, y, { g: 9, max: R - L });
  y += 12;

  // Kurve
  if (l.length > 1) {
    const y0 = y + 4, y1 = y + 96, x0 = L + 24, k = achsen(l, x0 + 6, R - 6, y0, y1);
    k.stufen.forEach((v) => { d.linie([[x0, k.y(v)], [R, k.y(v)]], { d: .4, farbe: [.85, .85, .88] }); d.text(v, x0 - 5, k.y(v) + 2.7, { g: 7.5, farbe: GRAU, al: 'r' }); });
    [e.gSys, e.gDia].forEach((v) => d.linie([[x0, k.y(v)], [R, k.y(v)]], { d: .8, farbe: GRAU, strich: [4, 3] }));
    [['sys', BLAU, false], ['dia', ORANGE, true]].forEach(([feld, farbe, hohl]) => {
      d.linie(l.map((m) => [k.x(m), k.y(m[feld])]), { d: 1.2, farbe });
      if (l.length <= 90) l.forEach((m) => d.punkt(k.x(m), k.y(m[feld]), 1.9, farbe, hohl));
    });
    const ly = y1 + 12;
    d.text(kurz(l[0].d), x0, ly, { g: 7.5, farbe: GRAU }); d.text(kurz(l[l.length - 1].d), R, ly, { g: 7.5, farbe: GRAU, al: 'r' });
    const mx = 205;
    d.punkt(mx, ly - 2.6, 2.2, BLAU); d.text('Systole', mx + 6, ly, { g: 7.5, farbe: GRAU });
    d.punkt(mx + 46, ly - 2.6, 2.2, ORANGE, true); d.text('Diastole', mx + 52, ly, { g: 7.5, farbe: GRAU });
    d.linie([[mx + 98, ly - 2.6], [mx + 114, ly - 2.6]], { d: .8, farbe: GRAU, strich: [4, 3] }); d.text(`Richtwert ${e.gSys}/${e.gDia}`, mx + 118, ly, { g: 7.5, farbe: GRAU });
    y = ly + 12;
  }

  // Tabelle wie auf dem Zettel vom Hausarzt
  const X = [L, L + 82, L + 220, L + 358, L + 452 + 0]; X[4] = R - 48;
  const W3 = (X[4] - X[1]) / 3; X[2] = X[1] + W3; X[3] = X[1] + 2 * W3;
  const zeile = 14, unten = Pdf.H - 52;
  let oben;
  const kopf = () => {
    oben = y;
    d.flaeche(L, y, R - L, 29, HELL); d.linie([[L, y], [R, y]], { d: .9 });
    d.text('Datum', L + 6, y + 18, { g: 9.5, fett: true });
    FAECHER.forEach((f, i) => {
      const x = X[1 + i];
      d.text(FACH[f].toLowerCase(), x + W3 / 2, y + 12, { g: 9.5, fett: true, al: 'm' });
      d.text('Uhrzeit', x + 6, y + 24, { g: 7.5, farbe: GRAU }); d.text('Sys/Dia', x + W3 * .57, y + 24, { g: 7.5, farbe: GRAU, al: 'm' }); d.text('Puls', x + W3 - 7, y + 24, { g: 7.5, farbe: GRAU, al: 'r' });
    });
    d.text('Gewicht', (X[4] + R) / 2, y + 12, { g: 9, fett: true, al: 'm' }); d.text('kg', (X[4] + R) / 2, y + 24, { g: 7.5, farbe: GRAU, al: 'm' });
    y += 29; d.linie([[L, y], [R, y]], { d: .9 });
  };
  const rahmen = () => { [L, ...X.slice(1), R].forEach((x) => d.linie([[x, oben], [x, y]], { d: x === L || x === R ? .9 : .5, farbe: x === L || x === R ? [0, 0, 0] : LINIE })); d.linie([[L, y], [R, y]], { d: .9 }); };
  kopf();
  const proTag = new Map(); l.forEach((m) => { if (!proTag.has(m.d)) proTag.set(m.d, { m: [], i: [], a: [] }); proTag.get(m.d)[m.f].push(m); });
  let erste = true;
  proTag.forEach((faecher, tag) => {
    const n = Math.max(...FAECHER.map((f) => faecher[f].length)), h = n * zeile + 3;
    if (y + h > unten) { rahmen(); d.seite(); y = 48; kopf(); erste = true; }
    if (!erste) d.linie([[L, y], [R, y]], { d: .5, farbe: LINIE });
    erste = false;
    const ty = y + 11.5;
    d.text(wt(tag), L + 6, ty, { farbe: GRAU }); d.text(kurz(tag), L + 24, ty);
    FAECHER.forEach((f, i) => faecher[f].forEach((m, j) => {
      const x = X[1 + i], yy = ty + j * zeile, fett = istHoch(m);
      d.text(m.z, x + 6, yy, { g: 8.5, farbe: GRAU });
      d.text(`${m.sys}/${m.dia}`, x + W3 * .57, yy, { g: 10.5, fett, al: 'm' });
      if (m.puls !== null) d.text(m.puls, x + W3 - 7, yy, { al: 'r' });
    }));
    if (data.gewicht[tag]) d.text(kg(data.gewicht[tag]), (X[4] + R) / 2, ty, { al: 'm' });
    y += h;
  });
  rahmen();
  // Fuß auf jeder Seite
  const N = d.seiten.length;
  d.seiten.forEach((s, i) => {
    d.seiten.push(s);   // kurz als aktuelle Seite benutzen
    d.text(`Angaben in mmHg, Puls pro Minute. Fett = Sys ab ${e.gSys} oder Dia ab ${e.gDia}.`, L, Pdf.H - 30, { g: 8, farbe: GRAU });
    d.text([i ? person : '', `Seite ${i + 1} von ${N}`].filter(Boolean).join(' · '), R, Pdf.H - 30, { g: 8, farbe: GRAU, al: 'r', max: 260 });
    d.seiten.pop();
  });
  return d;
}

let pdfTage = 14;
function setzePdfSpanne(tage) {
  pdfTage = tage;
  const alle = sortiert(data.messungen), letzter = alle[alle.length - 1].d;
  $('pBis').value = letzter; $('pVon').value = tage ? plusTage(letzter, 1 - tage) : alle[0].d;
  pdfVorschau();
}
let pdfFertig = null;
function pdfVorschau() {
  document.querySelectorAll('#pSpanne button').forEach((b) => b.setAttribute('aria-pressed', Number(b.dataset.tage) === pdfTage));
  const von = $('pVon').value, bis = $('pBis').value, box = $('pSeiten');
  const l = istDatum(von) && istDatum(bis) ? zeitraum(von, bis) : [];
  box.replaceChildren(); pdfFertig = null;
  $('pTeilen').disabled = $('pLaden').disabled = !l.length;
  if (!l.length) { $('pInfo').textContent = von > bis ? '„Von“ liegt nach „Bis“.' : 'In diesem Zeitraum gibt es keine Messung.'; return; }
  const d = bauePdf(von, bis);
  $('pInfo').textContent = `${l.length} ${l.length === 1 ? 'Messung' : 'Messungen'}, ${d.seiten.length} ${d.seiten.length === 1 ? 'Seite' : 'Seiten'}`;
  // Vorher fertig bauen: Das Teilen-Menü geht nur direkt beim Antippen auf
  pdfFertig = { bytes: d.bytes(`Blutdruckwerte ${kurz(von)} – ${kurz(bis)}`), name: `Blutdruck ${von} bis ${bis}.pdf` };
  const breitePx = Math.min(1400, Math.round(Math.min(600, innerWidth - 52) * (devicePixelRatio || 1)));
  d.seiten.slice(0, 5).forEach((_, i) => box.append(d.malen(i, breitePx)));
  if (d.seiten.length > 5) { const p = document.createElement('p'); p.className = 'leise mitte'; p.textContent = `… und ${d.seiten.length - 5} weitere Seiten im PDF`; box.append(p); }
}

// ---------- Teilen und Herunterladen ----------
function herunterladen(inhalt, name, mime) {
  const a = document.createElement('a'), u = URL.createObjectURL(new Blob([inhalt], { type: mime }));
  a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000);
  toast('Liegt jetzt unter „Downloads“');
}
// Ergebnis: true = geteilt oder gespeichert, false = abgebrochen
async function teilen(inhalt, name, mime) {
  try {
    const datei = new File([inhalt], name, { type: mime });
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare && navigator.canShare({ files: [datei] })) { await navigator.share({ files: [datei], title: name }); return true; }
  } catch (e) { if (e && e.name === 'AbortError') return false; }
  herunterladen(inhalt, name, mime); return true;
}

// ---------- Sicherung ----------
async function sichern() {
  const jetzt = Date.now(), stand = data.seitSicherung;
  // .txt, weil Chrome das Teilen von .json verbietet
  const ok = await teilen(JSON.stringify({ ...data, gesichert: jetzt, seitSicherung: 0 }), `Blutdruck-Sicherung ${heute()}.txt`, 'text/plain');
  if (ok) aendern(() => { data.gesichert = jetzt; data.seitSicherung = Math.max(0, data.seitSicherung - stand); });
  zeigeStand();
}
function zeigeStand() { $('sStand').textContent = data.gesichert ? `Letzte Sicherung: ${kurz(iso(new Date(data.gesichert)))}, seitdem ${data.seitSicherung} Änderungen.` : 'Bisher noch keine Sicherung.'; }
async function einlesen(datei) {
  let neu;
  try { neu = saeubern(JSON.parse(await datei.text())); } catch (e) { alert('Das ist keine Blutdruck-Sicherung. Es wurde nichts verändert.'); return; }
  // Zusammenführen: nichts Vorhandenes geht verloren, bei gleicher Messung gilt die neuere Änderung
  const alt = new Map(data.messungen.map((m) => [m.id, m]));
  let dazu = 0;
  neu.messungen.forEach((m) => { const a = alt.get(m.id); if (!a) dazu++; if (!a || m.t > a.t) alt.set(m.id, m); });
  const ok = aendern(() => {
    data.messungen = [...alt.values()];
    data.gewicht = { ...neu.gewicht, ...data.gewicht };
    if (!data.einst.name) data.einst = neu.einst;
  });
  if (!ok) return;
  fuelleEinst(); toast(`${dazu} ${dazu === 1 ? 'Messung' : 'Messungen'} dazugekommen`);
}

// ---------- Einstellungen ----------
function fuelleEinst() {
  const e = data.einst;
  $('sName').value = e.name; $('sGeb').value = e.geb; $('sGeraet').value = e.geraet; $('sGSys').value = e.gSys; $('sGDia').value = e.gDia;
  $('sVersion').textContent = `Version ${APP_VERSION}`; zeigeStand();
}
function einstSichern() {
  const s = Number($('sGSys').value), g = Number($('sGDia').value), grenzeOk = imBereich(s, 80, 220) && imBereich(g, 40, 140) && g < s;
  aendern(() => {
    Object.assign(data.einst, { name: $('sName').value.trim(), geb: istDatum($('sGeb').value) ? $('sGeb').value : '', geraet: $('sGeraet').value.trim() });
    if (grenzeOk) Object.assign(data.einst, { gSys: s, gDia: g });
  });
  if (!grenzeOk) { $('sGSys').value = data.einst.gSys; $('sGDia').value = data.einst.gDia; toast('Dieser Richtwert geht nicht, der alte bleibt'); }
}

// ---------- Bedienung ----------
function start() {
  laden(); zeichnen();
  $('neuBtn').onclick = () => oeffneEintrag();
  $('fotoBtn').onclick = $('eNochmal').onclick = () => $('fotoDatei').click();
  $('fotoDatei').onchange = async () => { const f = $('fotoDatei').files[0]; $('fotoDatei').value = ''; if (f) await fotoLesen(f); };
  $('heute').onclick = $('verlauf').onclick = (e) => {
    const b = e.target.closest('[data-id], [data-neu]'); if (!b) return;
    if (b.dataset.neu) oeffneEintrag(null, b.dataset.neu); else { const m = data.messungen.find((x) => x.id === b.dataset.id); if (m) oeffneEintrag(m); }
  };
  $('spanne').onclick = (e) => { const b = e.target.closest('button'); if (b) { data.spanne = Number(b.dataset.tage); speichern(); zeichneUebersicht(); } };

  // Zahlen: springt weiter, sobald der Wert vollständig ist (1xx/2xx = drei Ziffern, sonst zwei)
  WERTE.forEach((id, i) => {
    const f = $(id);
    f.oninput = () => {
      f.value = f.value.replace(/\D/g, ''); $('eMeldung').textContent = '';
      const voll = f.value.length === 3 || (f.value.length === 2 && f.value[0] >= '3');
      if (voll && document.activeElement === f && f.selectionStart === f.value.length) { if (WERTE[i + 1]) $(WERTE[i + 1]).focus(); }
    };
    f.onfocus = () => f.select();
    f.onkeydown = (e) => { if (e.key === 'Backspace' && !f.value && i) { e.preventDefault(); $(WERTE[i - 1]).focus(); } };
  });
  $('eZeitfach').onclick = (e) => { const b = e.target.closest('button'); if (b) { fachGewaehlt = true; setzeFach(b.dataset.fach); } };
  $('eZeit').onchange = () => { if (!fachGewaehlt && $('eZeit').value) setzeFach(fachVon($('eZeit').value)); };
  $('eDatum').onchange = setzeGewicht;
  $('eintrag').querySelector('form').onsubmit = eintragSichern;
  $('eLoeschen').onclick = eintragLoeschen;

  $('pdfBtn').onclick = () => { $('pdfBlatt').hidden = false; setzePdfSpanne(pdfTage); };
  $('pSpanne').onclick = (e) => { const b = e.target.closest('button'); if (b) setzePdfSpanne(Number(b.dataset.tage)); };
  $('pVon').onchange = $('pBis').onchange = () => { pdfTage = -1; pdfVorschau(); };
  $('pTeilen').onclick = () => pdfFertig && teilen(pdfFertig.bytes, pdfFertig.name, 'application/pdf');
  $('pLaden').onclick = () => pdfFertig && herunterladen(pdfFertig.bytes, pdfFertig.name, 'application/pdf');

  $('einstBtn').onclick = () => { fuelleEinst(); $('einst').hidden = false; };
  ['sName', 'sGeb', 'sGeraet', 'sGSys', 'sGDia'].forEach((id) => { $(id).onchange = einstSichern; });
  $('sSichern').onclick = $('hinweis').onclick = sichern;
  $('sEinlesen').onclick = () => $('sDatei').click();
  $('sDatei').onchange = async () => { const f = $('sDatei').files[0]; if (f) await einlesen(f); $('sDatei').value = ''; };

  const zu = (b) => { if (document.activeElement) document.activeElement.blur(); b.hidden = true; };
  document.querySelectorAll('.backdrop').forEach((b) => b.addEventListener('click', (e) => { if (e.target === b || e.target.closest('[data-close]')) zu(b); }));
  const offenes = () => [...document.querySelectorAll('.backdrop')].find((b) => !b.hidden);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && offenes()) zu(offenes()); });
  Bewegung.zurueckTaste(() => !!offenes(), () => { const b = offenes(); if (b) zu(b); });

  // Neuer Tag oder Änderung in einem zweiten Fenster
  document.addEventListener('visibilitychange', () => { if (!document.hidden && tagGezeichnet !== heute()) zeichnen(); });
  addEventListener('storage', (e) => { if (e.key === SPEICHER) { laden(); zeichnen(); } });

  if ('serviceWorker' in navigator && location.protocol === 'https:' || new URLSearchParams(location.search).has('sw')) navigator.serviceWorker.register('sw.js').catch(() => {});
}
start();
