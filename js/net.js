// Rooms: browsers talk to each other directly (WebRTC). One player's browser is the host and passes messages on;
// the public PeerJS server is only used to find each other. h = {msg(nid, m), left(nid), lost()}
const PRE = 'maw-sand-', ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', LIMIT = 9000;
const load = () => window.Peer ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/peerjs.min.js'; s.onload = ok; s.onerror = () => no(new Error('load')); document.head.append(s); });
export const cleanCode = s => String(s).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
export function makeNet(h) {
  const sig = new URLSearchParams(location.search).get('sig'), opt = sig ? { host: 'localhost', port: +sig, path: '/', secure: false } : {}; // ?sig=port: a local server, for tests
  let peer = null, up = null, beat = 0, seen = 0; const links = new Map(), N = { role: '', code: '', open, join, close, send, to, all, ready: new Set() };
  const put = (c, m) => { if (c.open) try { c.send(m); } catch (e) { console.warn('room send', e); } };
  function send(m) { up && put(up, m); } function to(n, m) { const l = links.get(n); l && put(l.c, m); } function all(m, not) { for (const n of N.ready) if (n !== not) to(n, m); }
  addEventListener('pagehide', () => { if (N.role === 'host') for (const n of links.keys()) to(n, ['bye']); else send(['bye']); });
  function close() { clearInterval(beat); N.role = N.code = ''; up = null; links.clear(); N.ready.clear(); const p = peer; peer = null; p && p.destroy(); }
  // a phone that was asleep must not count its own sleep as everyone else's silence
  function watch(f) { let last = Date.now(); clearInterval(beat); beat = setInterval(() => { const n = Date.now(), slept = n - last > 3000; last = n; f(n, slept); }, 1000); }
  function drop(n) { const l = links.get(n); if (!l) return; links.delete(n); N.ready.delete(n); l.c.close(); h.left(n); }
  async function open(admit) { // admit(name) gives a free place 1..7, or 0 when full
    close(); await load(); for (let q = 0; ; q++) { const code = Array.from(crypto.getRandomValues(new Uint8Array(5)), v => ABC[v % ABC.length]).join(''); try { peer = await start(PRE + code); N.code = code; break; } catch (e) { if (e.type !== 'unavailable-id' || q > 3) throw e; } }
    N.role = 'host'; const mine = peer; peer.on('disconnected', () => { if (peer === mine) setTimeout(() => peer === mine && !mine.destroyed && mine.disconnected && mine.reconnect(), 1500); });
    peer.on('connection', c => { let n = 0; c.on('data', m => { if (!Array.isArray(m)) return; if (!n) { if (m[0] !== 'hi') return; n = m[2] === h.ver ? admit(m[1]) : -1; if (n < 1) { put(c, ['no', n ? 'old' : 'full']); setTimeout(() => c.close(), 800); n = 0; return; } links.set(n, { c, t: Date.now() }); h.msg(n, m); return; } const l = links.get(n); if (l && l.c === c) { if (m[0] === 'bye') return drop(n); l.t = Date.now(); h.msg(n, m); } }); c.on('close', () => { if (n && links.get(n)?.c === c) drop(n); }); });
    watch((t, slept) => { for (const [n, l] of links) if (slept) l.t = t; else if (t - l.t > LIMIT) drop(n); }); return N.code;
  }
  async function join(code, name) {
    close(); await load(); peer = await start(); const mine = peer; await new Promise((ok, no) => {
      const c = mine.connect(PRE + code, { reliable: true, serialization: 'json' }), late = setTimeout(() => no(new Error('timeout')), 15000); let inside = false; mine.on('error', e => { if (!inside) { clearTimeout(late); no(e); } });
      const gone = () => { clearTimeout(late); if (!inside) return no(new Error('closed')); if (up === c) { const k = N.code; close(); h.lost(k); } };
      c.on('open', () => put(c, ['hi', name, h.ver])); c.on('close', gone); c.on('data', m => { if (!Array.isArray(m)) return; seen = Date.now(); if (m[0] === 'bye') { c.close(); gone(); return; } if (m[0] === 'no') { clearTimeout(late); no(new Error(m[1])); return; } if (!inside) { inside = true; clearTimeout(late); up = c; N.role = 'guest'; N.code = code; watch((t, slept) => { if (slept) seen = t; else if (t - seen > LIMIT) { c.close(); gone(); } }); ok(); } h.msg(0, m); });
    }).catch(e => { if (peer === mine) close(); throw e; });
  }
  const start = id => new Promise((ok, no) => { const p = id ? new window.Peer(id, opt) : new window.Peer(opt), late = setTimeout(() => { p.destroy(); no(new Error('timeout')); }, 12000); p.on('open', () => { clearTimeout(late); ok(p); }); p.on('error', e => { clearTimeout(late); if (!p.open) p.destroy(); no(e); }); });
  return N;
}
