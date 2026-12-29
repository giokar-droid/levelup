/* Level Up · Punteggio (5.0, 22.12.2026) — le azioni deliberate di Todoist dentro Level Up.
   Gira solo dove la pagina può usare il connettore Todoist (la pagina su claude.ai): altrove la scheda dice
   che serve claude.ai e tutto il resto dell'app resta com'è.
   - Legge da Todoist le chiusure di oggi ogni minuto e lo storico di un anno ogni 30 minuti.
   - Punteggio = azioni deliberate del giorno. Non contano le chiusure dello Scadenzario fatte da JARVIS
     (allineamento di cose fatte nei giorni prima); un integratore conta una volta al giorno.
   - Obiettivo: 10 dal 21.12.2026; ogni 7 giorni sale ad almeno la metà della media dei 7 giorni prima, mai giù.
     Streak = giorni di fila con l'obiettivo raggiunto (oggi conta appena lo raggiungi).
   - XP: ogni giorno con azioni ha un evento {t:'bonus', why:'Todoist'} da 3 XP per azione (massimo 60),
     tenuto allineato al conteggio.
   - Salvataggio nel cloud (db della pagina): la partita è anche online, per l'utente, e torna su ogni dispositivo.
   Un solo nome globale: PUNTEGGIO. Non tocca ACT: ascolta i suoi clic con data-pu. */
(function () {
  'use strict';
  const SRV = 'Todoist', ME = '25088288', PROJ = '6j3JVpWqwfmQHWHw', SCAD = '6j3WC3hXJ4G4r4X9';
  const START = new Date(2026, 11, 21), G0 = 10, XP_PER = 3, WHY = 'Todoist';
  const PILLS = ['Vit E 1/2', 'Vit E 2/2', 'Vitamina D', 'Vitamina C', 'Multivitaminico', 'Omega 3 mattina (2)', 'Omega 3 sera (1)'];
  const PILL = '💊 ', WATER = '💧 Acqua 0,5 L', STEP = "🚶 2'000 passi", STEP_OLD = "🚶 5'000 passi", LAP = '🔁 Circuito: 1 giro', CK = 'levelup.punteggio';
  // i pavimenti sono task ricorrenti in ✅ DA FARE: il bottone chiude quello vero (niente doppioni); uno per giorno
  const FLOORS = [['P', '💪', 'Push-up', '6j3JW54Cxw9Jc23w'], ['C', '👟', "5'000 passi", '6j3JW56mwFQ5cW7P'], ['W', '🌳', 'Camminata', '6j9wqx8c6vFfgM6P'],
    ['A', '🎙️', 'Amedeo', '6j3JW563Fpx8WCcP'], ['T', '📊', 'Another System', '6j3JW55Qvg66wfpP'], ['S', '🗂️', 'Scrivania', '6j9wqx7W6vp6vWPw']];
  // azioni di ogni giorno con un tocco (una volta al giorno)
  // [emoji, testo del task, chiave]: vale fatto anche un task scritto a mano che comincia con la chiave
  const QUICK = [['🚿', 'Doccia e vestito', 'doccia'], ['🪒', 'Barba', 'barba'], ['⚖️', 'Pesata del mattino', 'pesata'], ['🧘', 'Zen12', 'zen12'], ['📔', 'Diario', 'diario'],
    ['🎒', 'Zaino preparato', 'zaino'], ['🏠', 'A casa alle 19', 'a casa alle 19'], ['📝', 'Debriefing della giornata', 'debriefing della giornata']];
  // chiamate a clienti: 1 punto se non risponde, 2 se risponde, 3 se fissa l'appuntamento (in tutto, non sommati)
  const CALLS = [['non risponde', 1], ['risponde', 2], ['appuntamento fissato', 3]];
  // missione «Meno entropia» (Giorgio 27.12): 5 pile sulla scrivania da azzerare entro il 31.01.2027
  // [chiave, emoji, nome, punti per 15', bonus pila azzerata]; la prima sessione del giorno chiude anche il pavimento S (che vale 1): niente doppio conteggio
  const PILES = [['ns', '📥', 'Non smistate', 3, 15], ['sf', '🔴', 'SVAG da fare', 2, 10], ['sa', '🗄️', 'SVAG da archiviare', 2, 10], ['pf', '🟠', 'Private da fare', 2, 10], ['pa', '📦', 'Private da archiviare', 2, 10]];
  const ENT_END = new Date(2027, 0, 31, 23, 59), DESK = '🏁 Scrivania libera (+30)';
  // ricerche di un documento preciso (Giorgio 27.12): 15' = 1 punto, trovato +3 (+5 se ha una scadenza entro 7 giorni). Gli stessi 15' contano una volta sola: o ricerca o pila
  // azioni dentro il riordino (Giorgio 27.12): 1 punto ciascuna, ripetibili, si sommano ai 15'
  const ENT_ACTS = [['⚡', 'Cosa rapida chiusa sul momento'], ['🤖', 'Documento da analizzare mandato a Claude'], ['🗃️', 'Documento digitalizzato, archiviato e mappato']];
  const ARCH_URL = 'https://docs.google.com/spreadsheets/d/1OAlYXo2UMkmis5XcP4kvr4Dbv5MFR7qzgaqi_7rdhlM/edit';
  const SEARCHES = [['Modulo 1 della dichiarazione 2025', 5], ['2 moduli del dentista per SWICA', 3]];
  const nrm = t => String(t || '').toLowerCase().replace(/[^a-zà-ù0-9]+/g, ' ').trim();
  const quickOf = c => { const n = nrm(c); return QUICK.find(x => n.startsWith(x[2])); };
  // punti di un'azione: «(+N)» in fondo al task = N punti, «(-N)» li toglie (storno), altrimenti 1. Passi e pavimento C si contano a parte (stepPts)
  const isC = e => e.objectId === '6j3JW56mwFQ5cW7P' || String(e.extraData?.content || '').startsWith('C — ');
  const stepsOf = l => l.reduce((s, e) => s + (e.extraData?.content === STEP ? 2000 : e.extraData?.content === STEP_OLD ? 5000 : 0), 0);
  const ptsOf = e => { const c = String(e.extraData?.content || ''); if (c === STEP || c === STEP_OLD || isC(e)) return 0; const m = c.match(/\(([+-])(\d{1,2})\)\s*$/); return m ? (m[1] === '-' ? -m[2] : +m[2]) : 1; };
  const dayPts = l => Math.max(0, l.reduce((s, e) => s + ptsOf(e), 0) + Math.floor(Math.max(stepsOf(l), l.some(isC) ? 5000 : 0) / 2000));
  const pad = n => String(n).padStart(2, '0');
  const dayKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const midnight = (off = 0) => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate() + off); };
  const dIdx = d => Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - START) / 864e5);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

  let mcp = null, state = 'wait', live = false, today = [], hist = [], gran = 'd', busy = new Set(), note = {f: '', p: '', w: '', r: '', s: '', c: '', e: ''};
  try { const c = JSON.parse(localStorage.getItem(CK) || 'null'); if (c) { hist = c.hist || []; gran = c.gran || 'd'; if (c.d === dayKey(new Date())) today = c.today || []; else hist = hist.concat(c.today || []); } } catch (e) {}
  const keep = () => { try { localStorage.setItem(CK, JSON.stringify({d: dayKey(new Date()), today, hist, gran})); } catch (e) {} };

  /* ---------- dati ---------- */
  const counts = e => !(e.extraData?.client === 'Claude' && e.parentProjectId === SCAD);
  function events(res) {
    const out = [];
    for (const b of res?.content || []) if (b.type === 'text') { try { const o = JSON.parse(b.text); if (Array.isArray(o.events)) out.push(...o.events); } catch (e) {} }
    if (!out.length && Array.isArray(res?.payload?.events)) out.push(...res.payload.events);
    const seen = new Set();
    return out.filter(counts).filter(e => { const c = String(e.extraData?.content || ''); const qk = quickOf(c); if (!c.startsWith(PILL) && !qk) return true; const k = dayKey(new Date(e.eventDate)) + (qk ? qk[2] : c); if (seen.has(k)) return false; seen.add(k); return true; })
      .map(e => ({objectId: e.objectId, eventDate: e.eventDate, extraData: {client: e.extraData?.client, content: String(e.extraData?.content || '').slice(0, 160)}}));
  }
  // recupero di un giorno passato: un task che comincia con «↩️ GG.MM» conta per quel giorno, non per quello in cui è chiuso
  function dayOf(e) {
    const d = new Date(e.eventDate), m = String(e.extraData?.content || '').match(/^↩️\s*(\d{1,2})\.(\d{1,2})/);
    if (!m) return dayKey(d);
    let y = d.getFullYear(); if (+m[2] > d.getMonth() + 1) y--;
    const r = new Date(y, +m[2] - 1, +m[1]); return r <= d ? dayKey(r) : dayKey(d);
  }
  const q = (from, to) => ({objectType: 'task', eventType: 'completed', initiatorId: ME, dateFrom: from.toISOString(), dateTo: to.toISOString(), limit: 100});
  function cnt() {
    const c = {}, by = {}, T = dayKey(new Date());
    for (const e of hist) { const k = dayKey(new Date(e.eventDate)); if (k !== T) { const r = dayOf(e); (by[r] = by[r] || []).push(e); } }
    const tl = []; for (const e of today) { const r = dayOf(e); if (r === T) tl.push(e); else (by[r] = by[r] || []).push(e); }
    for (const k in by) c[k] = dayPts(by[k]);
    c[T] = dayPts(tl); return c;
  }
  function goalOf(d, c) {
    const w = Math.floor(dIdx(d) / 7); if (w < 0) return null;
    let g = G0;
    for (let k = 1; k <= w; k++) { let s = 0; for (let j = 0; j < 7; j++) { const x = new Date(START); x.setDate(x.getDate() + (k - 1) * 7 + j); s += c[dayKey(x)] || 0; } g = Math.max(g, Math.ceil(s / 7 / 2)); }
    return g;
  }
  function streakOf(c) {
    let st = 0;
    for (let i = 0; ; i++) { const d = midnight(-i); if (dIdx(d) < 0) break; const v = c[dayKey(d)] || 0; if (v >= goalOf(d, c)) st++; else if (i === 0) continue; else break; }
    return st;
  }
  const taken = k => busy.has(k) || today.some(e => e.extraData?.content === PILL + k);
  const floorDone = f => busy.has(f[0]) || today.some(e => e.objectId === f[3] || String(e.extraData?.content || '').startsWith(f[0] + ' — '));
  const quickDone = q => busy.has(q[2]) || today.some(e => quickOf(e.extraData?.content) === q);
  const steps = () => stepsOf(today), laps = () => today.filter(e => e.extraData?.content === LAP).length;
  const allEv = () => hist.concat(today), txt = e => String(e.extraData?.content || '');
  const pileSess = p => allEv().filter(e => txt(e).startsWith(`🗂️ Pila ${p[2]}: 15'`)).length;
  const pileZero = p => allEv().some(e => txt(e).startsWith(`✅ Pila ${p[2]} azzerata`));
  const deskDone = () => allEv().some(e => txt(e) === DESK);
  const cms = () => allEv().map(e => [e.eventDate, (txt(e).match(/^📏 Pile: (\d+) cm/) || [])[1]]).filter(x => x[1]).sort((a, b) => a[0].localeCompare(b[0])).map(x => +x[1]);
  const srchSess = r => allEv().filter(e => txt(e).startsWith(`🔎 Ricerca ${r[0]}: 15'`)).length;
  const srchFound = r => allEv().some(e => txt(e).startsWith(`🔎 Trovato: ${r[0]}`));
  const measuredToday = () => today.some(e => txt(e).startsWith('📏 Pile:'));

  /* ---------- XP nella partita ---------- */
  function syncXP() {
    if (typeof S === 'undefined' || !S || !S.profile || !Array.isArray(S.ev)) return;
    const c = cnt(); let changed = false, gainToday = 0; const T = dayKey(new Date());
    for (const [d, n] of Object.entries(c)) {
      if (dIdx(new Date(d + 'T12:00:00')) < 0) continue;
      const xp = Math.min(60, n * XP_PER), i = S.ev.findIndex(e => e.t === 'bonus' && e.d === d && String(e.why || '').startsWith(WHY));
      if (i < 0 && xp > 0) { S.ev.push({t: 'bonus', d, xp, why: WHY}); changed = true; if (d === T) gainToday = xp; }
      else if (i >= 0 && S.ev[i].xp !== xp) { if (d === T) gainToday = xp - S.ev[i].xp; if (xp > 0) S.ev[i].xp = xp; else S.ev.splice(i, 1); changed = true; }
    }
    if (changed) { save(); if (gainToday > 0 && live) toast(`⚡ +${gainToday} XP dalle azioni di Todoist`); }
    return changed;
  }

  /* ---------- Todoist ---------- */
  let lastSt = null;
  function refresh() {
    syncXP(); keep();
    const st = live && hist.length ? streakOf(cnt()) : null; if (st !== lastSt) { lastSt = st; if (!mOpen && S?.profile && !W && !document.activeElement?.matches('#app input, #app textarea')) { render(); return; } }
    if (S?.ui?.tab === 'punteggio' && !mOpen && !document.activeElement?.matches('#app input, #app textarea')) render();
  }
  async function loadHistory() {
    try {
      let cursor, all = [];
      for (let i = 0; i < 60; i++) {
        const a = q(midnight(-364), midnight(0)); if (cursor) a.cursor = cursor;
        const r = await mcp.callTool(SRV, 'find-activity', a);
        all.push(...events(r));
        let o = r.payload; if (!o || o.nextCursor === undefined) for (const b of r.content || []) if (b.type === 'text') { try { o = JSON.parse(b.text); break; } catch (e) {} }
        cursor = o?.hasMore ? o.nextCursor : null; if (!cursor) break;
      }
      hist = all; refresh();
    } catch (e) {}
  }
  async function addDone(w, label) {
    const r = await mcp.callTool(SRV, 'add-tasks', {tasks: [{content: w, projectId: PROJ, labels: [label]}]});
    const txt = (r.content || []).map(b => b.text || '').join(' ') + JSON.stringify(r.payload || {});
    const id = (txt.match(/"id"\s*:\s*"([A-Za-z0-9]+)"/) || [])[1];
    if (!id) throw new Error('id');
    await mcp.callTool(SRV, 'complete-tasks', {ids: [id]});
    today.push({objectId: id, eventDate: new Date().toISOString(), extraData: {client: 'Claude', content: w}, mine: true});
  }
  async function closeFloor(f) {
    await mcp.callTool(SRV, 'complete-tasks', {ids: [f[3]]});
    today.push({objectId: f[3], eventDate: new Date().toISOString(), extraData: {client: 'Claude', content: f[0] + ' — ' + f[2]}, mine: true});
  }
  async function init() {
    try { mcp = window.claude?.use ? await window.claude.use('mcp') : null; } catch (e) { mcp = null; }
    if (!mcp) { state = 'off'; if (S?.ui?.tab === 'punteggio' && !mOpen) render(); return; }
    state = 'on';
    mcp.watchTool(SRV, 'find-activity', q(midnight(0), midnight(1)), ev => {
      if (ev.type === 'data') { today = events(ev.result); live = true; refresh(); }
      else if (ev.type === 'error' && !live) { state = 'err'; if (S?.ui?.tab === 'punteggio' && !mOpen) render(); }
    }, {refetchInterval: 60000});
    loadHistory(); setInterval(loadHistory, 1800000);
    setTimeout(() => location.reload(), midnight(1) - Date.now() + 5000);
  }

  /* ---------- vista ---------- */
  const MSG = (n, g) => n === 0 ? 'Ogni azione conta, anche la più piccola. Fanne una.'
    : n < 3 ? 'Partito. Il motore è acceso, la prossima costa meno.'
    : n < g ? `Ne mancano ${g - n} all'obiettivo. Una alla volta.`
    : n < g * 1.5 ? 'Obiettivo preso. Il resto è bonus.' : 'Giornata da leggenda. Ricordatelo domani mattina.';
  function entCard() {
    const z = PILES.filter(pileZero).length, cm = cms(), left = Math.max(0, Math.ceil((ENT_END - new Date()) / 864e5)), mt = measuredToday();
    const rows = PILES.map((p, i) => { const n = pileSess(p), ok = pileZero(p); return `<div class="pu-pile${ok ? ' ok' : ''}"><span>${ok ? '✅' : p[1]} <b>${esc(p[2])}</b><small class="muted"> · ${n * 15}'</small></span>${ok ? '<span class="small muted">azzerata</span>' : `<span class="pu-pills"><button data-pu="pile" data-i="${i}">⏱️ 15' +${p[3]}</button><button data-pu="pilezero" data-i="${i}">Azzerata +${p[4]}</button></span>`}</div>`; }).join('');
    const bar = `<div class="pu-bar" role="progressbar" aria-valuemin="0" aria-valuemax="5" aria-valuenow="${z}"><b style="width:${z / 5 * 100}%"></b></div>`;
    return `<div class="card"><h3>🧹 Meno entropia · ${z}/5 pile azzerate</h3>${bar}
      <p class="small muted">${deskDone() ? '🏁 Scrivania libera: missione compiuta.' : `Scrivania libera entro il 31.01: +30 · ${left === 1 ? 'manca 1 giorno' : `mancano ${left} giorni`}`}${cm.length ? ` · pile ${cm[cm.length - 1]} cm${cm.length > 1 ? ` (all'inizio ${cm[0]})` : ''}` : ''}</p>
      ${rows}
      <h3 style="margin-top:14px">✋ Mentre riordini</h3>
      <div class="pu-pills">${ENT_ACTS.map((x, i) => { const n = today.filter(e => txt(e) === `${x[0]} ${x[1]}`).length; return `<button data-pu="entact" data-i="${i}">${x[0]} ${esc(x[1])} +1${n ? ` · ${n}` : ''}</button>`; }).join('')}</div>
      <p class="small muted">Ogni volta un punto in più, oltre ai 15'. L'archivio fisico si mappa nel foglio <a href="${ARCH_URL}" target="_blank" rel="noopener">TOOL MASTER ARCHIVIO</a>.</p>
      <h3 style="margin-top:14px">🔎 Ricerche di un documento</h3>
      ${SEARCHES.map((r, i) => { const n = srchSess(r), ok = srchFound(r); return `<div class="pu-pile${ok ? ' ok' : ''}"><span>${ok ? '✅' : '🔎'} <b>${esc(r[0])}</b><small class="muted"> · ${n * 15}'</small></span>${ok ? '<span class="small muted">trovato</span>' : `<span class="pu-pills"><button data-pu="srch" data-i="${i}">⏱️ 15' +1</button><button data-pu="found" data-i="${i}">Trovato +${r[1]}</button></span>`}</div>`; }).join('')}
      <form id="pu-cm" class="pu-cm"><input class="txt" id="pu-cmv" type="number" inputmode="numeric" min="0" max="999" placeholder="Altezza totale delle pile in cm" aria-label="Altezza totale delle pile in cm"${mt ? ' disabled' : ''}><button class="btn" type="submit"${mt ? ' disabled' : ''}>📏 Misura</button></form>
      ${z === 5 && !deskDone() ? '<button class="btn gold" data-pu="desk">🏁 Scrivania libera +30</button>' : ''}
      <p class="small muted">${esc(note.e || "Timer di 15' su una pila: 2 punti, 3 la non smistata. La prima sessione del giorno chiude anche il pavimento S. Ogni domenica misura le pile: 1 punto per ogni cm in meno. Ricerca di un documento: 15' = 1 punto, trovato +3 o +5 se scade entro 7 giorni. Gli stessi 15' segnali una volta sola, come pila o come ricerca.")}</p></div>`;
  }
  function view(c0) {
    const c = cnt(), n = c[dayKey(new Date())], D = new Date(), g = goalOf(D, c) || G0, st = streakOf(c), di = dIdx(D), next = 7 - (((di % 7) + 7) % 7);
    const yv = c[dayKey(midnight(-1))] || 0;
    const off = state === 'off' ? `<div class="banner small"><b>Todoist si collega solo nella pagina di Level Up su claude.ai.</b> Qui vedi l'ultimo punteggio salvato su questo dispositivo.</div>` : state === 'err' ? `<div class="banner small"><b>Non riesco a leggere Todoist.</b> Riprovo tra un minuto.</div>` : '';
    const dots = [...Array(n)].map(() => '<i class="on"></i>');
    for (let i = n; i < g; i++) dots.push('<i></i>');
    const nw = today.filter(e => e.extraData?.content === WATER).length;
    const list = today.filter(e => dayOf(e) === dayKey(D)).sort((a, b) => b.eventDate.localeCompare(a.eventDate)).map(e => { const d = new Date(e.eventDate); return `<li><time>${pad(d.getHours())}:${pad(d.getMinutes())}</time><span>${esc(String(e.extraData?.content || 'azione').split(' · ').slice(-1)[0].slice(0, 140))}${ptsOf(e) !== 1 ? ` <b>${ptsOf(e) > 0 ? '+' : ''}${ptsOf(e)}</b>` : ''}</span></li>`; }).join('') || '<li><time></time><span class="muted">Ancora niente: la prima è la più dura.</span></li>';
    const GG = ['do', 'lu', 'ma', 'me', 'gi', 've', 'sa'], days = [...Array(30)].map((_, i) => midnight(-i)), mx = Math.max(g, ...days.map(d => c[dayKey(d)] || 0));
    const rows = days.map((d, i) => { const v = c[dayKey(d)] || 0, gg = goalOf(d, c), ok = gg != null && v >= gg; return `<div class="${i === 0 ? 'td' : ''}"><span>${GG[d.getDay()]} ${d.getDate()}</span><b style="width:${Math.max(2, v / mx * 100)}%"></b><span>${v}${gg != null ? ` / ${gg} ${ok ? '✓' : i === 0 ? '…' : '✗'}` : ''}</span></div>`; }).join('');
    const past = days.slice(1).map(d => c[dayKey(d)] || 0).filter(v => v > 0);
    const best = days.slice(1).reduce((b, d) => (c[dayKey(d)] || 0) > b.v ? {v: c[dayKey(d)], d} : b, {v: 0, d: null});
    requestAnimationFrame(draw);
    return `${topbar(c0)}<h2>📈 Punteggio</h2>${off}
    <div class="card pu-hero"><div class="pu-big">${live || n ? n : '…'}</div><div class="grow">
      <div class="small muted">punti oggi · ieri ${yv}</div>
      <div class="pu-dots">${dots.join('')}</div>
      <div class="pu-goal">🎯 Obiettivo <b>${g}</b> · 🔥 Streak <b>${st}</b></div>
      <div class="small muted">${next === 1 ? "Da domani l'obiettivo si ricalcola" : `L'obiettivo si ricalcola tra ${next} giorni`} · ${XP_PER} XP per azione, fino a 60 al giorno</div>
      <p class="pu-msg">${esc(MSG(n, g))}</p></div></div>
    <div class="card"><form id="pu-f"><input class="txt" id="pu-what" placeholder="Fatto adesso: es. svuotato lo zaino" autocomplete="off" aria-label="Azione appena fatta"><button class="btn gold" type="submit">+1 fatta</button></form><p class="small muted">${esc(note.f || 'La scrivo in Todoist e la chiudo subito, così conta.')}</p></div>
    <div class="card"><h3>🧱 Pavimenti e routine</h3><div class="pu-pills">${FLOORS.map((f, i) => `<button class="${floorDone(f) ? 'ok' : ''}" data-pu="floor" data-i="${i}" aria-pressed="${floorDone(f)}">${floorDone(f) ? '✓' : f[1]} ${f[0]} · ${esc(f[2])}</button>`).join('')}${QUICK.map((q, i) => `<button class="${quickDone(q) ? 'ok' : ''}" data-pu="quick" data-i="${i}" aria-pressed="${quickDone(q)}">${quickDone(q) ? '✓' : q[0]} ${esc(q[1])}</button>`).join('')}<button data-pu="lap">🔁 Circuito: 1 giro${laps() ? ` · ${laps()}` : ''}</button></div><p class="small muted">${esc(note.r || 'Un tocco quando è fatto: chiude il pavimento in Todoist e vale un punto.')}</p></div>
    ${entCard()}
    <div class="card"><h3>👟 Passi · ${steps().toLocaleString('de-CH')}</h3><button class="btn" data-pu="steps">+ 2'000 passi</button><p class="small muted">${esc(note.s || "Un punto ogni 2'000 passi. A 5'000 si chiude da solo il pavimento C (senza punti in più).")}</p></div>
    <div class="card"><h3>📞 Chiamata a un cliente</h3><div class="pu-pills">${CALLS.map(([l, p], i) => `<button data-pu="call" data-i="${i}">${esc(l[0].toUpperCase() + l.slice(1))} +${p}</button>`).join('')}</div><p class="small muted">${esc(note.c || 'Scrivi il nome nel campo «Fatto adesso» qui sopra, poi tocca l\'esito. Ogni chiamata conta una volta sola.')}</p></div>
    <div class="card"><h3>💧 Acqua · ${String(nw / 2).replace('.', ',')} L</h3><button class="btn" data-pu="water">+ mezzo litro</button><p class="small muted">${esc(note.w || 'Un punto ogni mezzo litro.')}</p></div>
    <div class="card"><h3>💊 Integratori</h3><div class="pu-pills">${PILLS.map((k, i) => `<button class="${taken(k) ? 'ok' : ''}" data-pu="pill" data-i="${i}" aria-pressed="${taken(k)}">${taken(k) ? '✓ ' : ''}${esc(k)}</button>`).join('')}</div><p class="small muted">${esc(note.p || 'Un tocco quando lo prendi: conta come azione.')}</p></div>
    <div class="card"><div class="pu-ch"><h3>Andamento</h3><div class="pu-seg">${[['d', 'Giorno'], ['m', 'Mese'], ['q', 'Trimestre'], ['y', 'Anno']].map(([k, l]) => `<button class="${gran === k ? 'on' : ''}" data-pu="gran" data-g="${k}">${l}</button>`).join('')}</div></div>
      <p class="small muted" id="pu-csub"></p><svg id="pu-svg" role="img" aria-label="Azioni per periodo e totale cumulato"></svg>
      <p class="small muted"><span style="color:var(--blue)">■</span> punti nel periodo · <span style="color:var(--gold)">━</span> totale cumulato</p></div>
    <div class="card"><h3>Oggi</h3><ol class="pu-list">${list}</ol></div>
    <div class="card"><h3>Storico: punti / obiettivo</h3><p class="small muted">${past.length ? `Record ${best.v} il ${best.d.getDate()}.${best.d.getMonth() + 1} · media dei giorni attivi ${Math.round(past.reduce((a, b) => a + b, 0) / past.length)}` : 'Lo storico parte da qui.'}</p><div class="pu-hist">${rows}</div></div>`;
  }
  function periods() {
    const c = cnt(), now = new Date(), M = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'], out = [];
    const sum = (a, b) => { let v = 0; for (let d = new Date(a); d < b; d.setDate(d.getDate() + 1)) v += c[dayKey(d)] || 0; return v; };
    if (gran === 'd') for (let i = 29; i >= 0; i--) { const d = midnight(-i); out.push({l: `${d.getDate()}.${d.getMonth() + 1}`, v: c[dayKey(d)] || 0}); }
    if (gran === 'm') for (let i = 11; i >= 0; i--) { const a = new Date(now.getFullYear(), now.getMonth() - i, 1); out.push({l: `${M[a.getMonth()]} ${String(a.getFullYear()).slice(2)}`, v: sum(a, new Date(a.getFullYear(), a.getMonth() + 1, 1))}); }
    if (gran === 'q') { const q0 = Math.floor(now.getMonth() / 3); for (let i = 7; i >= 0; i--) { const a = new Date(now.getFullYear(), (q0 - i) * 3, 1); out.push({l: `T${Math.floor(a.getMonth() / 3) + 1} ${String(a.getFullYear()).slice(2)}`, v: sum(a, new Date(a.getFullYear(), a.getMonth() + 3, 1))}); } }
    if (gran === 'y') for (let i = 2; i >= 0; i--) { const a = new Date(now.getFullYear() - i, 0, 1); out.push({l: String(a.getFullYear()), v: sum(a, new Date(a.getFullYear() + 1, 0, 1))}); }
    return out;
  }
  function draw() {
    const svg = document.getElementById('pu-svg'); if (!svg) return;
    const W = svg.clientWidth || 320, H = 220, P = {l: 30, r: 40, t: 10, b: 26};
    const ps = periods(); let run = 0; ps.forEach(p => { run += p.v; p.c = run; });
    const mv = Math.max(1, ...ps.map(p => p.v)), mc = Math.max(1, run), n = ps.length, bw = (W - P.l - P.r) / n;
    const y1 = v => H - P.b - v / mv * (H - P.t - P.b), y2 = v => H - P.b - v / mc * (H - P.t - P.b);
    const step = Math.ceil(n / Math.max(1, Math.floor((W - P.l - P.r) / 46)));
    let g = '';
    for (const f of [0, .5, 1]) g += `<line x1="${P.l}" x2="${W - P.r}" y1="${y1(mv * f)}" y2="${y1(mv * f)}" stroke="currentColor" stroke-opacity=".15"/><text x="${P.l - 5}" y="${y1(mv * f) + 4}" text-anchor="end">${Math.round(mv * f)}</text><text x="${W - P.r + 5}" y="${y2(mc * f) + 4}" class="cu">${Math.round(mc * f)}</text>`;
    ps.forEach((p, i) => { const x = P.l + i * bw; g += `<rect x="${x + bw * .15}" y="${y1(p.v)}" width="${bw * .7}" height="${H - P.b - y1(p.v)}" rx="2"><title>${esc(p.l)}: ${p.v}</title></rect>`; if ((n - 1 - i) % step === 0) g += `<text x="${x + bw / 2}" y="${H - 7}" text-anchor="middle">${esc(p.l)}</text>`; });
    g += `<polyline points="${ps.map((p, i) => `${P.l + i * bw + bw / 2},${y2(p.c)}`).join(' ')}"/>`;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.innerHTML = g;
    const NM = {d: 'ultimi 30 giorni', m: 'ultimi 12 mesi', q: 'ultimi 8 trimestri', y: 'ultimi 3 anni'}, cs = document.getElementById('pu-csub');
    if (cs) cs.textContent = `${NM[gran]} · totale ${run} punti` + (gran !== 'd' ? ' · Todoist tiene un anno di storico' : '');
  }

  /* ---------- clic ---------- */
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-pu]'); if (!b) return; e.preventDefault();
    const k = b.dataset.pu;
    if (k === 'nocloud') { gateOk = true; render(); return; }
    if (k === 'gran') { gran = b.dataset.g; keep(); render(); return; }
    if (!mcp) { toast('Todoist si collega solo nella pagina su claude.ai'); return; }
    if (k === 'water') {
      if (b.disabled) return; b.disabled = true; note.w = 'La segno…';
      try { await addDone(WATER, 'acqua'); note.w = 'Mezzo litro in più. +1'; } catch (x) { note.w = 'Non sono riuscito a segnarla in Todoist. Riprova.'; }
      refresh(); render(); return;
    }
    if (k === 'floor' || k === 'quick') {
      const f = k === 'floor' ? FLOORS[+b.dataset.i] : null, q = k === 'quick' ? QUICK[+b.dataset.i] : null, key = f ? f[0] : q[2];
      if (f ? floorDone(f) : quickDone(q)) { note.r = 'Già segnato oggi.'; render(); return; }
      busy.add(key); note.r = 'Lo segno…'; render();
      try { if (f) await closeFloor(f); else await addDone(q[0] + ' ' + q[1], 'deliberata'); note.r = `${f ? f[0] + ' · ' + f[2] : q[1]}: fatto.${f && f[0] === 'C' ? '' : ' +1'}`; } catch (x) { note.r = 'Non sono riuscito a segnarlo in Todoist. Riprova.'; }
      busy.delete(key); refresh(); render(); return;
    }
    if (k === 'steps') {
      if (b.disabled || busy.has('steps')) return; busy.add('steps'); b.disabled = true; note.s = 'Li segno…';
      try { await addDone(STEP, 'passi'); if (steps() >= 5000 && !floorDone(FLOORS[1])) await closeFloor(FLOORS[1]); note.s = `${steps().toLocaleString('de-CH')} passi. +1`; } catch (x) { note.s = 'Non sono riuscito a segnarli in Todoist. Riprova.'; }
      busy.delete('steps'); refresh(); render(); return;
    }
    if (k === 'lap') {
      if (busy.has('lap')) return; busy.add('lap'); note.r = 'Lo segno…'; render();
      try { await addDone(LAP, 'corpo'); note.r = `Giro ${laps()} del circuito. +1`; } catch (x) { note.r = 'Non sono riuscito a segnarlo in Todoist. Riprova.'; }
      busy.delete('lap'); refresh(); render(); return;
    }
    if (k === 'call') {
      if (busy.has('call')) return; const [l, p] = CALLS[+b.dataset.i], inp = document.getElementById('pu-what'), who = (inp?.value || '').trim().slice(0, 60);
      busy.add('call'); note.c = 'La segno…'; render();
      try { await addDone(`📞 Chiamata${who ? ' ' + who : ''}: ${l} (+${p})`, 'chiamata'); note.c = `Chiamata${who ? ' a ' + who : ''}: ${l}. +${p}`; const i2 = document.getElementById('pu-what'); if (i2) i2.value = ''; } catch (x) { note.c = 'Non sono riuscito a segnarla in Todoist. Riprova.'; }
      busy.delete('call'); refresh(); render(); return;
    }
    if (k === 'entact') {
      if (busy.has('ent')) return; busy.add('ent'); const x = ENT_ACTS[+b.dataset.i]; note.e = 'La segno…'; render();
      try { await addDone(`${x[0]} ${x[1]}`, 'deliberata'); note.e = `${x[1]}. +1`; } catch (er) { note.e = 'Non sono riuscito a segnarlo in Todoist. Riprova.'; }
      busy.delete('ent'); refresh(); render(); return;
    }
    if (k === 'srch' || k === 'found') {
      if (busy.has('ent')) return; busy.add('ent'); note.e = 'La segno…'; render();
      const r = SEARCHES[+b.dataset.i];
      try {
        if (k === 'found') { if (srchFound(r)) throw new Error('già'); await addDone(`🔎 Trovato: ${r[0]} (+${r[1]})`, 'deliberata'); note.e = `Trovato: ${r[0]}. +${r[1]}`; }
        else { await addDone(`🔎 Ricerca ${r[0]}: 15' (+1)`, 'deliberata'); note.e = `15' di ricerca: ${r[0]}. +1`; }
      } catch (x) { note.e = x.message === 'già' ? 'Già trovato.' : 'Non sono riuscito a segnarlo in Todoist. Riprova.'; }
      busy.delete('ent'); refresh(); render(); return;
    }
    if (k === 'pile' || k === 'pilezero' || k === 'desk') {
      if (busy.has('ent')) return; busy.add('ent'); note.e = 'La segno…'; render();
      try {
        if (k === 'desk') { await addDone(DESK, 'deliberata'); note.e = 'Scrivania libera. +30'; }
        else {
          const p = PILES[+b.dataset.i];
          if (k === 'pilezero') { if (pileZero(p)) throw new Error('già'); await addDone(`✅ Pila ${p[2]} azzerata (+${p[4]})`, 'deliberata'); note.e = `${p[2]}: azzerata. +${p[4]}`; }
          else {
            const S0 = FLOORS[5], first = !floorDone(S0), n = first ? p[3] - 1 : p[3];
            if (first) await closeFloor(S0);
            await addDone(`🗂️ Pila ${p[2]}: 15' (+${n})`, 'deliberata');
            note.e = `15' su ${p[2]}. +${p[3]}${first ? ' (compreso il pavimento S)' : ''}`;
          }
        }
      } catch (x) { note.e = x.message === 'già' ? 'Già azzerata.' : 'Non sono riuscito a segnarlo in Todoist. Riprova.'; }
      busy.delete('ent'); refresh(); render(); return;
    }
    if (k === 'pill') {
      const p = PILLS[+b.dataset.i]; if (taken(p)) { note.p = `${p}: già segnata oggi.`; render(); return; }
      busy.add(p); note.p = 'La segno…'; render();
      try { await addDone(PILL + p, 'farmaci'); note.p = `${p} presa. +1`; } catch (x) { note.p = 'Non sono riuscito a segnarla in Todoist. Riprova.'; }
      busy.delete(p); refresh(); render();
    }
  });
  document.addEventListener('submit', async e => {
    if (e.target.id !== 'pu-cm') return; e.preventDefault();
    const v = parseInt(document.getElementById('pu-cmv')?.value, 10); if (!(v >= 0 && v < 1000)) return;
    if (!mcp) { toast('Todoist si collega solo nella pagina su claude.ai'); return; }
    if (measuredToday()) { note.e = 'Oggi hai già misurato.'; render(); return; }
    const cm = cms(), prev = cm.length ? cm[cm.length - 1] : null, pts = prev == null ? 0 : Math.min(99, Math.max(0, prev - v));
    note.e = 'La segno…'; render();
    try { await addDone(`📏 Pile: ${v} cm (+${pts})`, 'deliberata'); note.e = prev == null ? `Prima misura: ${v} cm. Da qui contano i cm in meno.` : `${v} cm, ${prev - v >= 0 ? prev - v + ' in meno' : v - prev + ' in più'}. +${pts}`; } catch (x) { note.e = 'Non sono riuscito a segnarla in Todoist. Riprova.'; }
    refresh(); render();
  });
  document.addEventListener('submit', async e => {
    if (e.target.id !== 'pu-f') return; e.preventDefault();
    const inp = document.getElementById('pu-what'), w = inp.value.trim(); if (!w) return;
    if (!mcp) { toast('Todoist si collega solo nella pagina su claude.ai'); return; }
    note.f = 'La segno…'; inp.disabled = true;
    try { await addDone(w, 'deliberata'); note.f = `Segnata: «${w}». +1`; inp.value = ''; } catch (x) { note.f = 'Non sono riuscito a segnarla in Todoist. Riprova o spuntala lì.'; }
    inp.disabled = false; inp.blur(); refresh(); render();
  });
  let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(draw, 150); });

  /* ---------- partita nel cloud ---------- */
  // La partita sta nel browser (localStorage) e, nella pagina su claude.ai, anche nel db dell'utente.
  // Sull'app per iPhone il browser della pagina può ripartire vuoto a ogni apertura: la copia buona è quella online.
  // Regole (24.12, la partita ripartiva da zero):
  //  1. finché il db non ha risposto, niente procedura guidata e niente scrittura online (waiting);
  //  2. se qui non c'è una partita, si prende quella online e si mette in campo SENZA ricaricare la pagina;
  //  3. una partita più povera (creata dopo, o con meno eventi) non sostituisce mai quella online:
  //     si carica quella online e si avvisa.
  let doc = null, pending = null, warned = false, ready = false, waitUntil = Date.now() + 12000, remote = null, noCloud = false, gateOk = false;
  const AT = 'levelup.savedAt';
  const richer = (a, b) => {   // true se la partita a vale almeno quanto b
    if (!b?.profile) return true; if (!a?.profile) return false;
    if (a.profile.created && b.profile.created && a.profile.created > b.profile.created) return false;
    return (a.ev?.length || 0) >= (b.ev?.length || 0) - 5;
  };
  function gate() { return noCloud && !gateOk; }
  function waiting() { return !ready && !!window.claude?.use && Date.now() < waitUntil; }
  function cloudSave() {
    try { localStorage.setItem(AT, String(Date.now())); } catch (e) {}
    if (!doc || !ready) return; clearTimeout(pending);
    pending = setTimeout(async () => {
      try {
        const s = localStorage.getItem(KEY) || ''; if (!s) return;
        let o; try { o = JSON.parse(s); } catch (e) { return; }
        if (!o?.profile) return;
        if (remote && !richer(o, remote)) return;   // mai una partita più povera sopra quella online
        if (s.length > 900000) { if (!warned) { warned = true; toast('⚠️ La partita è troppo grande per il salvataggio online. Resta su questo dispositivo.'); } return; }
        await doc.set({s, at: Date.now(), v: VERSION}); remote = o;
      } catch (e) {}
    }, 2500);
  }
  function adopt(r) {
    const o = cleanState(JSON.parse(r.s));
    swapState(o); save(); try { localStorage.setItem(AT, String(r.at || Date.now())); } catch (e) {}
    syncXP(); render(); scrollTo(0, 0);
  }
  async function cloudInit() {
    const done = () => { ready = true; if (!S?.profile && !mOpen) render(); };
    setTimeout(() => { if (!ready) done(); }, 12000);
    try {
      const db = await window.claude?.use?.('db'), user = await window.claude?.use?.('user'); if (!db || !user) { noCloud = true; return done(); }
      const id = await user.id(); if (!id) { noCloud = true; return done(); }
      doc = db.doc(`data/users/${id}/partita`);
      const snap = await doc.get();
      let r = snap.exists ? snap.data() : null, ro = null;
      if (r && typeof r.s === 'string') { try { ro = JSON.parse(r.s); } catch (e) { ro = null; } }
      remote = ro?.profile ? ro : null;
      const hasLocal = !!S?.profile, localAt = +(localStorage.getItem(AT) || 0);
      if (remote && (!hasLocal || !richer(S, remote) || (r.at > localAt + 5000 && !W && !mOpen))) {
        try { adopt(r); if (hasLocal) toast('☁️ Ho ripreso la tua partita salvata online.'); } catch (e) { try { console.error('partita online', e); } catch (_) {} }
        ready = true; return;
      }
      ready = true;
      if (hasLocal) cloudSave(); else done();
    } catch (e) { noCloud = true; done(); }
  }

  const css = document.createElement('style');
  css.textContent = `.pu-hero{display:flex;gap:16px;align-items:center;flex-wrap:wrap}.pu-big{font-size:5.5rem;font-weight:800;line-height:.9;color:var(--gold);min-width:1.4em;text-align:center}
.pu-dots{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}.pu-dots i{width:18px;height:18px;border-radius:50%;border:2px solid var(--line)}.pu-dots i.on{background:var(--gold);border-color:var(--gold)}.pu-dots i.b{background:var(--blue);border-color:var(--blue)}
.pu-goal{font-weight:800;font-size:1.1rem}.pu-msg{margin:8px 0 0;font-weight:700;color:var(--blue)}
#pu-f{display:flex;gap:8px;flex-wrap:wrap;align-items:center}#pu-f input{flex:1 1 200px;font-size:16px;min-height:44px}#pu-f .btn{width:auto;margin-top:0}
.pu-pills{display:flex;flex-wrap:wrap;gap:8px}.pu-pills button,.pu-seg button{font:inherit;font-weight:700;min-height:44px;padding:0 12px;border-radius:12px;border:2px solid var(--line);background:var(--card2);color:var(--text);cursor:pointer}
.pu-pills button.ok,.pu-seg button.on{background:var(--blue);border-color:var(--blue);color:#06182a}
.pu-ch{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px}.pu-ch h3{margin:0}.pu-seg{display:flex;gap:6px;flex-wrap:wrap}
#pu-svg{width:100%;height:220px;display:block;color:var(--text)}#pu-svg rect{fill:var(--blue)}#pu-svg polyline{fill:none;stroke:var(--gold);stroke-width:3}#pu-svg text{fill:var(--dim);font-size:12px}#pu-svg text.cu{fill:var(--gold)}
.pu-list{list-style:none;margin:0;padding:0}.pu-list li{display:grid;grid-template-columns:48px minmax(0,1fr);gap:8px;padding:7px 0;border-bottom:1px solid var(--line)}.pu-list time{color:var(--blue);font-variant-numeric:tabular-nums}
.pu-hist div{display:grid;grid-template-columns:44px minmax(0,1fr) 74px;gap:8px;align-items:center;margin:5px 0}.pu-hist b{display:block;height:18px;background:var(--blue);border-radius:4px}.pu-hist .td b{background:var(--gold)}.pu-hist span{color:var(--dim);font-size:.9rem}
.pu-bar{height:14px;border-radius:7px;background:var(--card2);border:2px solid var(--line);overflow:hidden;margin:6px 0}.pu-bar b{display:block;height:100%;background:var(--gold)}
.pu-pile{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;padding:8px 0;border-bottom:1px solid var(--line)}.pu-pile.ok{opacity:.7}.pu-pile .pu-pills button{min-height:40px}
.pu-cm{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}.pu-cm input{flex:1 1 160px;font-size:16px;min-height:44px}.pu-cm .btn{width:auto;margin-top:0}`;
  document.head.appendChild(css);

  window.PUNTEGGIO = {view, init, cloudInit, cloudSave, syncXP, waiting, gate, streak: () => (live && hist.length ? streakOf(cnt()) : null), tab: ['punteggio', '📈', 'Punti']};
})();
