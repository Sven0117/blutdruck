// Blätter von unten (am Griff wegziehbar) und Android-Zurück-Taste. Stammt aus der Stundenzettel-App, ohne Weihnachtsdeko.
(function () {
  'use strict';
  const ruhig = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---- Blätter: hidden-Eigenschaft animiert (die App-Logik setzt weiter einfach .hidden) ----
  function blatt(el) {
    const sheet = el.querySelector('.sheet');
    if (!sheet || el._bewegt) return;
    el._bewegt = true;
    let zu = el.hasAttribute('hidden'), timer = null;
    if (!zu) el.classList.add('auf');
    Object.defineProperty(el, 'hidden', {
      configurable: true,
      get: () => zu,
      set: (v) => {
        v = !!v;
        if (v === zu) return;
        zu = v;
        clearTimeout(timer);
        sheet.style.transform = '';
        if (!v) {
          el.removeAttribute('hidden');
          void el.offsetWidth;                         // Startzustand festhalten, dann reinfahren
          el.classList.add('auf');
        } else {
          el.classList.remove('auf');
          timer = setTimeout(() => { if (zu) el.setAttribute('hidden', ''); }, ruhig() ? 0 : 400);
        }
      },
    });
    // Griff oben: Blatt folgt dem Finger 1:1, schneller Wisch oder weit genug nach unten = zu
    sheet.insertAdjacentHTML('afterbegin', '<div class="griff"></div>');
    let zug = null;
    sheet.addEventListener('pointerdown', (e) => {
      if (!e.target.closest('.griff, .sheet > h2') || e.target.closest('button, input, select, textarea')) return;
      zug = { y0: e.clientY, spur: [[e.clientY, performance.now()]], id: e.pointerId };
      sheet.setPointerCapture(e.pointerId);
      sheet.style.transition = 'none';
    });
    sheet.addEventListener('pointermove', (e) => {
      if (!zug || e.pointerId !== zug.id) return;
      let dy = e.clientY - zug.y0;
      if (dy < 0) dy = -(-dy * 0.55 * 300) / (300 + 0.55 * -dy);   // nach oben: Gummiband
      sheet.style.transform = `translateY(${dy}px)`;
      zug.spur.push([e.clientY, performance.now()]);
      if (zug.spur.length > 5) zug.spur.shift();
    });
    const loslassen = (e) => {
      if (!zug || e.pointerId !== zug.id) return;
      const a = zug.spur[0], b = zug.spur[zug.spur.length - 1];
      const tempo = ((b[0] - a[0]) / Math.max(1, b[1] - a[1])) * 1000;   // px/s
      const dy = e.clientY - zug.y0;
      zug = null;
      sheet.style.transition = '';
      if (dy > 120 || tempo > 600) {
        const zuKnopf = el.querySelector('[data-close]');
        if (zuKnopf) zuKnopf.click(); else el.hidden = true;
      }
      sheet.style.transform = '';
    };
    sheet.addEventListener('pointerup', loslassen);
    sheet.addEventListener('pointercancel', loslassen);
  }

  // ---- Android-Zurück-Taste in der Web-App: immer nur einen Schritt zurück, erst auf der Startseite schließen ----
  // Solange etwas offen ist (Blatt, Vorschau, Unterseite), liegt ein Merk-Eintrag im Browser-Verlauf. Die Zurück-Taste
  // nimmt ihn weg (popstate) → die App geht einen Schritt zurück und legt, wenn noch etwas offen ist, einen neuen an.
  // moeglich() = gibt es etwas zum Zurückgehen?  schritt() = einen Schritt zurück (z. B. window.onAndroidBack).
  function zurueckTaste(moeglich, schritt) {
    if (window.Android || !window.history || !history.pushState) return;   // in der alten APK macht das die App selbst
    let ignorieren = false, geplant = false, wache = null;
    const abgleich = () => {
      geplant = false;
      if (ignorieren) return;   // history.back() läuft noch – popstate meldet sich; sonst ginge es zweimal zurück und aus der App raus
      const offen = moeglich(), merk = !!(history.state && history.state.zurueck);
      try {
        if (offen && !merk) history.pushState({ zurueck: 1 }, '');
        else if (!offen && merk) { ignorieren = true; history.back(); clearTimeout(wache); wache = setTimeout(() => { if (ignorieren) { ignorieren = false; planen(); } }, 1000); }   // in der App selbst zurück → Merk-Eintrag wieder weg
      } catch (e) { /* Verlauf nicht nutzbar – dann eben wie bisher */ }
    };
    const planen = () => {
      if (!ignorieren && moeglich() && !(history.state && history.state.zurueck)) { abgleich(); return; }   // etwas ging auf: sofort merken
      if (geplant) return;
      geplant = true;
      setTimeout(abgleich, 30);   // gebündelt; rAF stünde im Hintergrund still
    };
    window.addEventListener('popstate', (e) => {
      if (ignorieren) { ignorieren = false; clearTimeout(wache); planen(); return; }
      if (e.state && e.state.zurueck) { planen(); return; }   // Browser-Vorwärts: kein Zurück-Schritt
      schritt();
      planen();
    });
    new MutationObserver(planen).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden', 'class'] });
    planen();
  }

  document.querySelectorAll('.backdrop').forEach(blatt);
  window.Bewegung = { zurueckTaste };
})();
