/* Level Up · Giorni — esporta e importa i dati di una o più giornate in JSON (4.1, 29.11.2026).
   Serve da ponte con la chat: si copia (o si scarica) il JSON di un giorno, in chat lo si legge o lo si riscrive,
   e lo si reincolla nell'app. Logica pura: niente DOM, niente localStorage, niente orologio.
   Gira nel browser (un solo nome globale: GIORNI) e in Node (module.exports) per i test.

   Cosa c'è in un giorno (tutto quello che l'app tiene per data):
   - eventi:   gli eventi di S.ev con quella data (quest, abitudini, extra, lettura, umore, diario, baule, acquisti, trofei…),
               nell'ordine in cui sono stati segnati, senza il campo «d» (la data è la chiave del giorno);
   - studio:   av / hav (tempo e compiti di quel giorno), hwd (minuti di compiti fatti), libero (giorno libero),
               timbro (la quota del giorno in S.st.days), log (il lavoro fatto), voti (le note prese quel giorno);
   - percorso: le parti dei 30 giorni fatte quel giorno ({n, am} il mattino, {n, pm} la sera).
   Il resto della partita (profilo, abitudini, verifiche) va nel «contesto»: serve a leggere il file e, per le verifiche
   citate dal lavoro di studio, a ricrearle se sull'altro dispositivo non ci sono.

   Import: applyDay() rifà un giorno uguale al file («replace») o aggiunge quello che manca («merge»). Non lancia mai
   sulla partita: lavora su una copia e la restituisce; la pulizia finale (cleanState) la fa index.html. */
(function (root) {
  'use strict';

  const FORMATO = 'levelup-giorni', VERSIONE = 1, MAXDAYS = 800;
  const isDay = d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(Date.parse(d + 'T00:00:00'));
  const plain = x => !!x && typeof x === 'object' && !Array.isArray(x);
  const clone = x => JSON.parse(JSON.stringify(x));
  const has = (o, k) => plain(o) && Object.prototype.hasOwnProperty.call(o, k);
  const noNullTs = o => { if (o.ts == null) delete o.ts; return o; };   // l'ora che manca non si scrive: il file resta uguale a quello che si è importato
  const DIARIO = ['answer', 'mood'];

  const GUIDA = {
    come_si_usa: "Ogni chiave di «giorni» è una data AAAA-MM-GG. Si può cambiare, aggiungere o togliere quello che c'è dentro un giorno e reincollare il file in Level Up → Io → 📅 Giorni. Se il giorno c'è già, l'app chiede se sostituirlo, unirlo o saltarlo. «contesto» è solo da leggere: all'import se ne usano soltanto le verifiche che mancano.",
    eventi: {
      done: "quest del giorno fatta (epic: true = epica; late: segnata dopo)",
      h: "abitudine: id = id dell'abitudine in contesto.profilo.abitudini, v = valore del giorno (1 = fatta per quelle sì/no, altrimenti il numero). Vale l'ultimo h di quell'id nel giorno",
      hp: "abitudine messa in pausa (on: 1) o tolta dalla pausa (on: 0)",
      extra: "extra fatto (k = quale: am, pm, eve, squat, core)",
      read: "lettura: n pagine (u: pag) o n minuti (u: min); si sommano nel giorno",
      readfloor: "piano di lettura in vigore da quel giorno (lv da 1 a 7)",
      mood: "umore da 1 (male) a 5 (benissimo) — diario",
      answer: "risposta alla domanda del buddy (q domanda, a risposta, skip: saltata) — diario",
      chest: "gemme del baule del giorno (g)",
      bonus: "XP in più (xp) e perché (why)",
      team: "il compagno di squadra ha fatto la sua",
      award: "trofeo ottenuto (id)",
      buy: "acquisto nello Shop (item, cost in gemme)",
      sugg: "richiesta mandata da Suggerisci (k tipo, a testo)",
      ts: "ora in millisecondi dal 1970 (facoltativa: se manca va bene)"
    },
    studio: {
      av: "minuti per studiare quel giorno (risposta a «quanto tempo hai oggi?»; 0 = oggi niente)",
      hav: "minuti di compiti previsti quel giorno",
      hwd: "minuti di compiti fatti quel giorno",
      libero: "true = giorno libero (vacanza, gara, gita): il piano lo salta",
      timbro: "quota del giorno calcolata dall'app (q, e q0 se all'inizio era diversa): di solito non si tocca",
      log: "lavoro fatto: tid = id della verifica (contesto.verifiche), aid = id dell'argomento, k = th (teoria) / ex (esercizi) / rev (ripasso), m minuti, n esercizi",
      voti: "note prese quel giorno: tid, grade (da 1 a 6, a quarti), feel (1-5), note (testo)"
    },
    percorso: "parti dei 30 giorni fatte quel giorno: {n, am} = mattina del giorno n (a risposte, act azione), {n, pm} = sera (did 0 non fatta / 1 in parte / 2 fatta, vote 1-10, a risposte, note)"
  };

  /* ---------- quali giorni hanno dati ---------- */
  function pcParts(pc) {                       // [{n, part, d, x}] delle parti del Percorso in corso
    const out = [];
    if (!plain(pc) || !plain(pc.days)) return out;
    for (const [k, x] of Object.entries(pc.days)) {
      const n = parseInt(k, 10); if (!(n >= 1) || !plain(x)) continue;
      if (plain(x.am) && isDay(x.am.d)) out.push({n, part: 'am', d: x.am.d, x: x.am});
      if (plain(x.pm) && isDay(x.pm.d)) out.push({n, part: 'pm', d: x.pm.d, x: x.pm});
    }
    return out.sort((a, b) => a.n - b.n || (a.part === 'am' ? -1 : 1));
  }
  function days(S) {
    const set = new Set();
    for (const e of Array.isArray(S?.ev) ? S.ev : []) if (plain(e) && isDay(e.d)) set.add(e.d);
    const st = S?.st;
    if (plain(st)) {
      const g = plain(st.cfg) ? st.cfg : {};
      for (const o of [g.av, g.hav, st.hwd, st.days]) if (plain(o)) for (const k of Object.keys(o)) if (isDay(k)) set.add(k);
      for (const k of Array.isArray(g.off) ? g.off : []) if (isDay(k)) set.add(k);
      for (const r of Array.isArray(st.log) ? st.log : []) if (plain(r) && isDay(r.d)) set.add(r.d);
      for (const t of Array.isArray(st.tests) ? st.tests : []) if (plain(t) && t.grade != null && isDay(t.gradeD)) set.add(t.gradeD);
    }
    for (const p of pcParts(S?.pc)) set.add(p.d);
    return [...set].sort();
  }
  const hasDay = (S, d) => days(S).includes(d);

  /* ---------- un giorno, dalla partita ---------- */
  function noDiaryEv(e) {
    if (e.t === 'answer') return e.skip ? {t: 'answer', skip: true} : {t: 'answer', q: '', a: ''};
    if (e.t === 'mood') return {t: 'mood'};
    return e;
  }
  function dayOf(S, d, noDiary) {
    const out = {};
    const ev = (Array.isArray(S?.ev) ? S.ev : []).filter(e => plain(e) && e.d === d).map(e => { const o = noNullTs(clone(e)); delete o.d; return noDiary ? noDiaryEv(o) : o; });
    if (ev.length) out.eventi = ev;
    const st = S?.st;
    if (plain(st)) {
      const g = plain(st.cfg) ? st.cfg : {}, s = {};
      if (has(g.av, d)) s.av = g.av[d];
      if (has(g.hav, d)) s.hav = g.hav[d];
      if (has(st.hwd, d)) s.hwd = st.hwd[d];
      if (Array.isArray(g.off) && g.off.includes(d)) s.libero = true;
      if (has(st.days, d)) s.timbro = clone(st.days[d]);
      const log = (Array.isArray(st.log) ? st.log : []).filter(r => plain(r) && r.d === d).map(r => { const o = noNullTs(clone(r)); delete o.d; return o; });
      if (log.length) s.log = log;
      const voti = (Array.isArray(st.tests) ? st.tests : []).filter(t => plain(t) && t.grade != null && t.gradeD === d)
        .map(t => noDiary ? {tid: t.id, grade: t.grade} : {tid: t.id, grade: t.grade, feel: t.feel ?? null, note: t.note || ''});
      if (voti.length) s.voti = voti;
      if (Object.keys(s).length) out.studio = s;
    }
    const pc = pcParts(S?.pc).filter(p => p.d === d).map(p => {
      const x = noNullTs(clone(p.x)); delete x.d;
      if (noDiary) { x.a = {}; if (p.part === 'am') x.act = ''; else x.note = ''; }
      return {n: p.n, [p.part]: x};
    });
    if (pc.length) out.percorso = pc;
    return out;
  }

  function contextOf(S, dates, noDiary) {
    const p = plain(S?.profile) ? S.profile : {};
    const prof = {nome: p.name || '', adulto: p.age === 'Adulto'};
    if (Array.isArray(p.habits)) prof.abitudini = p.habits.map(h => {
      const o = {id: h.id, nome: h.n, emoji: h.e, ruolo: h.role, tipo: h.type === 'num' ? 'numero' : 'fatto / non fatto'};
      if (h.type === 'num') Object.assign(o, {unita: h.unit, mini: h.mini, epica: h.epic || 0});
      return o;
    });
    else if (plain(p.habit)) prof.quest = {cosa: p.habit.label || p.habit.key, unita: p.habit.unit, mini: p.habit.mini, epica: p.habit.epic};
    const ctx = {profilo: prof};
    // le verifiche citate dal lavoro e dai voti dei giorni esportati (complete: all'import ricreano quelle che mancano)
    const st = S?.st, ids = new Set();
    if (plain(st)) {
      for (const r of Array.isArray(st.log) ? st.log : []) if (plain(r) && dates.has(r.d)) ids.add(r.tid);
      for (const t of Array.isArray(st.tests) ? st.tests : []) if (plain(t) && t.grade != null && dates.has(t.gradeD)) ids.add(t.id);
      const tests = (Array.isArray(st.tests) ? st.tests : []).filter(t => plain(t) && ids.has(t.id)).map(t => { const o = clone(t); if (noDiary) { o.note = ''; o.feel = null; } return o; });
      if (tests.length) ctx.verifiche = tests;
    }
    return ctx;
  }

  // dates: elenco di date; opt: {noDiary, app, at} (at = data e ora dell'export, la passa chi chiama)
  function exportDays(S, dates, opt) {
    opt = opt || {};
    const list = [...new Set((dates || []).filter(isDay))].sort();
    const giorni = {};
    for (const d of list) giorni[d] = dayOf(S, d, !!opt.noDiary);
    return {formato: FORMATO, versione: VERSIONE, app: String(opt.app || ''), esportato: String(opt.at || ''),
      senza_diario: !!opt.noDiary, _guida: GUIDA, contesto: contextOf(S, new Set(list), !!opt.noDiary), giorni};
  }
  const stringify = file => JSON.stringify(file, null, 1);

  /* ---------- leggere un file (anche incollato dalla chat, con ``` o testo intorno) ---------- */
  function parse(text) {
    let t = String(text ?? '').replace(/^﻿/, '').trim();
    if (!t) throw new Error('vuoto');
    const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fence) t = fence[1].trim();
    if (t[0] !== '{') { const a = t.indexOf('{'), b = t.lastIndexOf('}'); if (a >= 0 && b > a) t = t.slice(a, b + 1); }
    // virgolette «tipografiche» che alcune chat mettono al posto di quelle dritte
    let o;
    try { o = JSON.parse(t); }
    catch (e) { try { o = JSON.parse(t.replace(/[“”]/g, '"')); } catch (e2) { throw new Error('json'); } }
    if (!plain(o)) throw new Error('json');
    if (o.formato !== FORMATO) throw new Error(o.profile && Array.isArray(o.ev) ? 'partita' : 'formato');
    if (!plain(o.giorni)) throw new Error('giorni');
    const giorni = {};
    for (const [d, x] of Object.entries(o.giorni)) { if (isDay(d) && plain(x)) giorni[d] = x; }
    const ks = Object.keys(giorni).sort();
    if (!ks.length) throw new Error('giorni');
    if (ks.length > MAXDAYS) throw new Error('troppi');
    return {versione: o.versione, senza_diario: !!o.senza_diario, contesto: plain(o.contesto) ? o.contesto : {}, giorni, dates: ks};
  }

  /* ---------- un riassunto per la domanda «c'è già» ---------- */
  function summary(day) {
    const out = [], ev = Array.isArray(day?.eventi) ? day.eventi : [];
    const n = t => ev.filter(e => plain(e) && e.t === t).length;
    if (n('done')) out.push('quest fatta');
    const hs = new Set(ev.filter(e => plain(e) && e.t === 'h').map(e => e.id)); if (hs.size) out.push(`${hs.size} abitudin${hs.size === 1 ? 'e' : 'i'}`);
    if (n('extra')) out.push(`${n('extra')} extra`);
    const pg = ev.filter(e => plain(e) && e.t === 'read' && e.u !== 'min').reduce((s, e) => s + (+e.n || 0), 0);
    const mn = ev.filter(e => plain(e) && e.t === 'read' && e.u === 'min').reduce((s, e) => s + (+e.n || 0), 0);
    if (pg || mn) out.push(`lettura ${[pg ? pg + ' pag' : '', mn ? mn + ' min' : ''].filter(Boolean).join(' e ')}`);
    if (n('mood')) out.push('umore');
    if (ev.some(e => plain(e) && e.t === 'answer' && !e.skip)) out.push('diario');
    const s = day?.studio;
    if (plain(s)) {
      const m = (Array.isArray(s.log) ? s.log : []).reduce((a, r) => a + (+r?.m || 0), 0);
      if (m) out.push(`studio ${m} min`);
      if (s.hwd) out.push(`compiti ${s.hwd} min`);
      if (s.av != null) out.push(`tempo ${s.av} min`);
      if (s.libero) out.push('giorno libero');
      if (Array.isArray(s.voti) && s.voti.length) out.push(`${s.voti.length} not${s.voti.length === 1 ? 'a' : 'e'}`);
    }
    const p = Array.isArray(day?.percorso) ? day.percorso : [];
    if (p.length) out.push('percorso ' + p.map(x => `g. ${x.n} ${x.am ? 'mattina' : 'sera'}`).join(', '));
    const altri = ev.length - n('done') - ev.filter(e => plain(e) && ['h', 'extra', 'read', 'mood', 'answer'].includes(e.t)).length;
    if (altri > 0) out.push(`${altri} altr${altri === 1 ? 'o' : 'i'} (baule, trofei, acquisti…)`);
    return out;
  }
  // due giorni uguali? (stessi dati, a parte l'ordine delle chiavi)
  function canon(x) {
    if (Array.isArray(x)) return x.map(canon);
    if (plain(x)) { const o = {}; for (const k of Object.keys(x).sort()) if (x[k] !== undefined) o[k] = canon(x[k]); return o; }
    return x;
  }
  const same = (a, b) => JSON.stringify(canon(a)) === JSON.stringify(canon(b));

  /* ---------- scrivere un giorno nella partita ---------- */
  // file = il risultato di parse(); mode = 'replace' (il giorno diventa uguale al file) o 'merge' (aggiunge quello che manca;
  // per i valori singoli vale il file). Restituisce {S, notes}: la partita nuova (una copia) e le cose da dire.
  function applyDay(S0, file, d, mode) {
    const S = clone(S0 || {}), notes = [];
    const day = file.giorni[d] || {}, keepDiary = !!file.senza_diario, merge = mode === 'merge';
    if (!Array.isArray(S.ev)) S.ev = [];

    // eventi: al posto di quelli del giorno, nello stesso punto della lista (l'ordine degli altri giorni non cambia)
    const inFile = (Array.isArray(day.eventi) ? day.eventi : []).filter(e => plain(e) && typeof e.t === 'string')
      .filter(e => !(keepDiary && DIARIO.includes(e.t)))           // un file senza diario non cancella il diario di qui
      .map(e => Object.assign(clone(e), {d}));
    const old = S.ev.filter(e => plain(e) && e.d === d);
    let put;
    if (merge) {
      const seen = new Set(old.map(e => JSON.stringify(canon(e))));
      put = old.concat(inFile.filter(e => !seen.has(JSON.stringify(canon(e)))));
    } else {
      put = (keepDiary ? old.filter(e => DIARIO.includes(e.t)) : []).concat(inFile);
    }
    let at = S.ev.findIndex(e => plain(e) && e.d === d);
    if (at < 0) { at = S.ev.findIndex(e => plain(e) && isDay(e.d) && e.d > d); if (at < 0) at = S.ev.length; }
    const rest = S.ev.filter(e => !(plain(e) && e.d === d));
    const before = S.ev.slice(0, at).filter(e => !(plain(e) && e.d === d)).length;
    S.ev = rest.slice(0, before).concat(put, rest.slice(before));

    // studio
    const s = plain(day.studio) ? day.studio : {};
    if (plain(S.st) || Object.keys(s).length) {
      if (!plain(S.st)) S.st = {};
      const st = S.st; if (!plain(st.cfg)) st.cfg = {};
      const g = st.cfg;
      const setKey = (holder, name, val, keep) => {             // val undefined = assente nel file
        if (val === undefined || val === null) { if (!keep && plain(holder[name])) { delete holder[name][d]; if (!Object.keys(holder[name]).length) delete holder[name]; } return; }
        if (!plain(holder[name])) holder[name] = {};
        holder[name][d] = val;
      };
      setKey(g, 'av', s.av, merge); setKey(g, 'hav', s.hav, merge); setKey(st, 'hwd', s.hwd, merge);
      setKey(st, 'days', s.timbro !== undefined ? clone(s.timbro) : undefined, merge);
      if (!plain(st.days)) st.days = {};
      const off = new Set(Array.isArray(g.off) ? g.off : []);
      if (s.libero === true) off.add(d); else if (!merge || s.libero === false) off.delete(d);
      g.off = [...off].sort();
      // le verifiche che il file cita e qui non ci sono
      if (!Array.isArray(st.tests)) st.tests = [];
      const ids = new Set(st.tests.filter(plain).map(t => t.id));
      const need = new Set([...(Array.isArray(s.log) ? s.log : []).map(r => r?.tid), ...(Array.isArray(s.voti) ? s.voti : []).map(v => v?.tid)].filter(Boolean));
      for (const t of Array.isArray(file.contesto?.verifiche) ? file.contesto.verifiche : []) {
        if (plain(t) && need.has(t.id) && !ids.has(t.id)) { const c = clone(t); c.grade = null; c.gradeD = null; st.tests.push(c); ids.add(t.id); notes.push(`verifica aggiunta: ${t.name || t.subj || t.id}`); }
      }
      // lavoro fatto
      const logF = (Array.isArray(s.log) ? s.log : []).filter(plain).map(r => Object.assign(clone(r), {d}));
      if (logF.some(r => !ids.has(r.tid))) notes.push('una riga di studio cita una verifica che non c\'è: non entra');
      const logOk = logF.filter(r => ids.has(r.tid));
      if (!Array.isArray(st.log)) st.log = [];
      if (merge) {
        const seen = new Set(st.log.filter(r => plain(r) && r.d === d).map(r => JSON.stringify(canon(r))));
        st.log = st.log.concat(logOk.filter(r => !seen.has(JSON.stringify(canon(r)))));
      } else {
        let li = st.log.findIndex(r => plain(r) && r.d === d); if (li < 0) { li = st.log.findIndex(r => plain(r) && isDay(r.d) && r.d > d); if (li < 0) li = st.log.length; }
        const lr = st.log.filter(r => !(plain(r) && r.d === d)), lb = st.log.slice(0, li).filter(r => !(plain(r) && r.d === d)).length;
        st.log = lr.slice(0, lb).concat(logOk, lr.slice(lb));
      }
      // voti presi quel giorno
      const voti = new Map((Array.isArray(s.voti) ? s.voti : []).filter(v => plain(v) && v.tid).map(v => [v.tid, v]));
      for (const t of st.tests) {
        if (!plain(t)) continue;
        const v = voti.get(t.id);
        if (v) {
          t.grade = v.grade ?? null; t.gradeD = t.grade == null ? null : d;
          if (!keepDiary) { if (has(v, 'feel')) t.feel = v.feel; if (has(v, 'note')) t.note = v.note; }
        } else if (!merge && t.gradeD === d) { t.grade = null; t.gradeD = null; }
      }
    }

    // percorso
    const pcF = (Array.isArray(day.percorso) ? day.percorso : []).filter(plain);
    if (pcF.length || plain(S.pc)) {
      if (pcF.length && !plain(S.pc)) S.pc = {v: 1, days: {}, past: []};
      const pc = S.pc; if (!plain(pc.days)) pc.days = {};
      const wanted = new Set();
      for (const x of pcF) {
        const n = parseInt(x.n, 10); if (!(n >= 1 && n <= 99)) continue;
        for (const part of ['am', 'pm']) {
          if (!plain(x[part])) continue;
          wanted.add(n + part);
          if (part === 'pm' && !plain(pc.days[n]?.am)) { notes.push(`percorso: la sera del giorno ${n} non ha la sua mattina, non entra`); continue; }
          if (!plain(pc.days[n])) pc.days[n] = {};
          const cur = pc.days[n][part], nx = Object.assign(clone(x[part]), {d});
          if (keepDiary && plain(cur)) { nx.a = cur.a; if (part === 'am') nx.act = cur.act; else nx.note = cur.note; }
          pc.days[n][part] = nx;
        }
      }
      if (pcF.length && !isDay(pc.start)) pc.start = Object.values(pc.days).map(v => v?.am?.d).filter(isDay).sort()[0] || null;
      if (!merge) {                                    // quello che qui c'è per quel giorno e nel file no
        for (const p of pcParts(pc).filter(p => p.d === d && !wanted.has(p.n + p.part)).reverse()) {
          const later = Object.keys(pc.days).some(k => parseInt(k, 10) > p.n);
          if (p.part === 'pm' && !later) delete pc.days[p.n].pm;
          else if (p.part === 'am' && !pc.days[p.n].pm && !later) delete pc.days[p.n];
          else notes.push(`percorso: il giorno ${p.n} (${p.part === 'am' ? 'mattina' : 'sera'}) resta, perché dopo ci sono altri giorni`);
        }
      }
    }
    return {S, notes};
  }

  const api = {FORMATO, VERSIONE, GUIDA, isDay, days, hasDay, dayOf, exportDays, stringify, parse, summary, same, applyDay};
  root.GIORNI = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);
