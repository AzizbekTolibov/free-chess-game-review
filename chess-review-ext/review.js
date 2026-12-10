import { Chess } from "./lib/chess.js";
import { explainMove } from "./explain.js";

// ---------- constants ----------
const CLS = {
  brilliant:  { label: "Brilliant", fx: "Brilliant",  sym: "!!", color: "var(--c-brilliant)",  phrase: "is brilliant" },
  great:      { label: "Great", fx: "GreatFind",      sym: "!",  color: "var(--c-great)",      phrase: "is a great move" },
  best:       { label: "Best", fx: "BestMove",       sym: "★",  color: "var(--c-best)",       phrase: "is best" },
  excellent:  { label: "Excellent", fx: "Excellent",  sym: "✓",  color: "var(--c-excellent)",  phrase: "is excellent" },
  good:       { label: "Good", fx: "Good",       sym: "✓",  color: "var(--c-good)",       phrase: "is good" },
  book:       { label: "Book", fx: "Book",       sym: "B",  color: "var(--c-book)",       phrase: "is a book move" },
  forced:     { label: "Forced", fx: "Forced",     sym: "→",  color: "var(--c-forced)",     phrase: "is forced" },
  inaccuracy: { label: "Inaccuracy", fx: "Inaccuracy", sym: "?!", color: "var(--c-inaccuracy)", phrase: "is an inaccuracy" },
  mistake:    { label: "Mistake", fx: "Mistake",    sym: "?",  color: "var(--c-mistake)",    phrase: "is a mistake" },
  miss:       { label: "Miss", fx: "Miss",       sym: "✗",  color: "var(--c-miss)",       phrase: "is a miss" },
  blunder:    { label: "Blunder", fx: "Blunder",    sym: "??", color: "var(--c-blunder)",    phrase: "is a blunder" },
};
const COUNT_ORDER = ["brilliant", "great", "best", "excellent", "good", "book", "inaccuracy", "mistake", "miss", "blunder"];
const BAD = new Set(["inaccuracy", "mistake", "miss", "blunder"]);
const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
const EMBED = new URLSearchParams(location.search).has("embed");
const CHESS_ORIGIN = "https://www.chess.com";
if (EMBED) document.documentElement.classList.add("embed");
const $ = (s) => document.querySelector(s);

// ---------- state ----------
const S = {
  game: null,      // { id, headers, startFen, moves[], orientation }
  evals: [],       // per position (0..N)
  cls: [],         // per move (0..N-1)
  cur: 0,
  depth: 14,
  runId: 0,
};

// ---------- chess.com TCN move decoding ----------
const TCN = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!?{~}(^)[_]@#$,./&-*++=";
function decodeTCN(str) {
  const out = [];
  for (let i = 0; i < str.length; i += 2) {
    const d = {};
    const o = TCN.indexOf(str[i]);
    let s = TCN.indexOf(str[i + 1]);
    if (s > 63) {
      d.promotion = "qnrbkp"[Math.floor((s - 64) / 3)];
      s = o + (o < 16 ? -8 : 8) + ((s - 1) % 3) - 1;
    }
    if (o > 75) d.drop = "qnrbkp"[o - 79];
    else d.from = TCN[o % 8] + (Math.floor(o / 8) + 1);
    d.to = TCN[s % 8] + (Math.floor(s / 8) + 1);
    out.push(d);
  }
  return out;
}

function recordMove(ch, m, before) {
  return {
    san: m.san, from: m.from, to: m.to, color: m.color, piece: m.piece,
    captured: m.captured, promotion: m.promotion,
    uci: m.from + m.to + (m.promotion || ""),
    before, after: ch.fen(),
  };
}

function gameFromTCN(data) {
  const ch = data.initialFen ? new Chess(data.initialFen) : new Chess();
  const startFen = ch.fen();
  const moves = [];
  for (const d of decodeTCN(data.moveList)) {
    if (d.drop) throw new Error("Variant games are not supported");
    const before = ch.fen();
    let m = null;
    try {
      m = ch.move(d.promotion ? { from: d.from, to: d.to, promotion: d.promotion } : { from: d.from, to: d.to });
    } catch {
      // Castling can be encoded as king-takes-rook; fall back to SAN.
      const p = ch.get(d.from);
      if (p && p.type === "k") {
        try { m = ch.move(d.to[0] > d.from[0] ? "O-O" : "O-O-O"); } catch { /* ignore */ }
      }
    }
    if (!m) throw new Error(`Couldn't replay move ${moves.length + 1}`);
    moves.push(recordMove(ch, m, before));
  }
  return { id: data.id, headers: data.headers || {}, startFen, moves, orientation: data.orientation || "w" };
}

function gameFromPGN(text) {
  const parser = new Chess();
  parser.loadPgn(text.trim());
  const headers = parser.getHeaders ? parser.getHeaders() : {};
  const history = parser.history({ verbose: true });
  const ch = headers.FEN ? new Chess(headers.FEN) : new Chess();
  const startFen = ch.fen();
  const moves = history.map((h) => {
    const before = ch.fen();
    const m = ch.move(h.san);
    return recordMove(ch, m, before);
  });
  if (!moves.length) throw new Error("No moves found in that PGN");
  return { id: "pgn-" + hash(text), headers, startFen, moves, orientation: "w" };
}

function hash(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

// ---------- engine ----------
class Engine {
  constructor() {
    this.worker = new Worker("lib/stockfish.js");
    this.listeners = new Set();
    this.worker.onmessage = (e) => {
      const line = typeof e.data === "string" ? e.data : "";
      for (const fn of [...this.listeners]) fn(line);
    };
    this.ready = this.init();
    this.queue = Promise.resolve();
  }
  // Serialize engine jobs so a cancelled search can't answer a newer request.
  exclusive(fn) {
    const p = this.queue.then(fn, fn);
    this.queue = p.catch(() => {});
    return p;
  }
  send(cmd) { this.worker.postMessage(cmd); }
  waitFor(pred) {
    return new Promise((resolve) => {
      const fn = (l) => { if (pred(l)) { this.listeners.delete(fn); resolve(l); } };
      this.listeners.add(fn);
    });
  }
  async init() {
    this.send("uci");
    await this.waitFor((l) => l === "uciok");
    this.send("setoption name MultiPV value 2");
    this.send("setoption name Hash value 16");
    this.send("isready");
    await this.waitFor((l) => l === "readyok");
  }
  newGame() {
    return this.exclusive(async () => {
      await this.ready;
      this.send("ucinewgame");
      this.send("isready");
      await this.waitFor((l) => l === "readyok");
    });
  }
  analyse(fen, depth) {
    return this.exclusive(() => this._analyse(fen, depth));
  }
  async _analyse(fen, depth) {
    await this.ready;
    const pvs = {};
    const onInfo = (l) => {
      if (!l.startsWith("info") || !l.includes(" pv ") || l.includes("bound")) return;
      const mpv = +(l.match(/ multipv (\d+)/) || [0, 1])[1];
      const sc = l.match(/ score (cp|mate) (-?\d+)/);
      const pv = l.match(/ pv (.+)$/);
      if (sc && pv) pvs[mpv] = { type: sc[1], val: +sc[2], pv: pv[1].split(" ") };
    };
    this.listeners.add(onInfo);
    this.send("position fen " + fen);
    this.send("go depth " + depth);
    const bm = await this.waitFor((l) => l.startsWith("bestmove"));
    this.listeners.delete(onInfo);
    return { pvs, bestmove: bm.split(" ")[1] };
  }
  async stop() {
    this.send("stop");
  }
}
// A pool of single-threaded engines: each one analyses a different position at
// the same time, so a review uses several CPU cores (one is left free for the page).
const POOL_SIZE = Math.max(1, Math.min(6, (navigator.hardwareConcurrency || 2) - 1));
let engines = [];
function enginePool() {
  while (engines.length < POOL_SIZE) engines.push(new Engine());
  return engines;
}

// ---------- evaluation math ----------
function scoreToCp(type, val) {
  if (type === "mate") return val > 0 ? 100000 - val * 100 : -100000 - val * 100;
  return val;
}
function winWhite(cp) {
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
}
function winFor(color, cp) {
  const w = winWhite(cp);
  return color === "w" ? w : 100 - w;
}
function moveAccuracy(loss) {
  return Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669));
}

async function evaluatePosition(engine, fen, depth) {
  const ch = new Chess(fen);
  const sign = ch.turn() === "w" ? 1 : -1;
  if (ch.isCheckmate()) return { cp: -sign * 100000, mate: 0, best: null, second: null, pv: [] };
  if (ch.isStalemate() || ch.isInsufficientMaterial()) return { cp: 0, mate: null, best: null, second: null, pv: [] };
  const r = await engine.analyse(fen, depth);
  const p1 = r.pvs[1], p2 = r.pvs[2];
  if (!p1) return { cp: 0, mate: null, best: r.bestmove, second: null, pv: [] };
  return {
    cp: sign * scoreToCp(p1.type, p1.val),
    mate: p1.type === "mate" ? sign * p1.val : null,
    best: r.bestmove && r.bestmove !== "(none)" ? r.bestmove : p1.pv[0],
    second: p2 ? { cp: sign * scoreToCp(p2.type, p2.val), move: p2.pv[0] } : null,
    pv: p1.pv.slice(0, 8),
  };
}

// ---------- classification ----------
function isSacrifice(mv) {
  if (mv.piece === "p" || mv.piece === "k") return false;
  const ch = new Chess(mv.after);
  if (ch.isCheckmate()) return false;
  const opp = ch.turn();
  const attackers = ch.attackers(mv.to, opp);
  if (!attackers.length) return false;
  const minAtt = Math.min(...attackers.map((sq) => VALUE[ch.get(sq).type]));
  const defended = ch.attackers(mv.to, mv.color).length > 0;
  if (defended && minAtt >= 100) return false; // only the king could take, and it can't
  const movedVal = VALUE[mv.promotion || mv.piece];
  const lostIfTaken = defended ? Math.max(0, movedVal - minAtt) : movedVal;
  const gained = mv.captured ? VALUE[mv.captured] : 0;
  return gained - lostIfTaken <= -2;
}

function classifyMove(i) {
  const mv = S.game.moves[i];
  const before = S.evals[i], after = S.evals[i + 1];
  const c = mv.color;
  const wb = winFor(c, before.cp), wa = winFor(c, after.cp);
  const loss = Math.max(0, wb - wa);
  const legal = new Chess(mv.before).moves().length;
  const isBest = before.best === mv.uci || loss <= 0.3;
  const prev = i > 0 ? S.game.moves[i - 1] : null;

  let k;
  if (legal === 1) k = "forced";
  else if (isBest) k = "best";
  else if (loss < 2) k = "excellent";
  else if (loss < 5) k = "good";
  else if (loss < 10) k = "inaccuracy";
  else if (loss < 20) k = "mistake";
  else k = "blunder";

  if ((k === "best" || k === "excellent") && i >= 8 && wa >= 45 && wb < 97 && isSacrifice(mv)) {
    k = "brilliant";
  } else if (k === "best" && before.second && i >= 6 && wb < 95) {
    const gap = winFor(c, before.cp) - winFor(c, before.second.cp);
    const obviousRecapture = prev && prev.captured && prev.to === mv.to;
    if (gap >= 20 && !obviousRecapture) k = "great";
  }
  if (i < 10 && (k === "best" || k === "excellent" || k === "good") && Math.abs(before.cp) < 150) k = "book";
  // Miss: the opponent just gave something away (their move lost ≥10% win chance), so we
  // were clearly better (≥60% win chance), and this move lets the chance go. If it leaves us
  // no worse than before their error (small slack), it's a missed chance, not a blunder —
  // even when the swing is big.
  if ((k === "inaccuracy" || k === "mistake" || k === "blunder") && i > 0 && S.cls[i - 1] &&
      S.cls[i - 1].loss >= 10 && wb >= 60) {
    const wBeforeTheirError = winFor(c, S.evals[i - 1].cp);
    if (wa >= wBeforeTheirError - 15) k = "miss";
  }

  return { k, loss, acc: moveAccuracy(loss) };
}

// ---------- analysis loop ----------
// Cache is per engine version: results from an older engine are not reused.
const ENGINE_TAG = "sf19";
function cacheKey() { return `fgr:${S.game.id}:${ENGINE_TAG}:d${S.depth}`; }
async function cacheGet(key) {
  try { return (await chrome.storage.local.get(key))[key] || null; } catch { return null; }
}
async function cacheSet(key, val) {
  try { await chrome.storage.local.set({ [key]: val }); } catch { /* ignore */ }
}

async function analyse() {
  const run = ++S.runId;
  const g = S.game;
  const fens = [g.startFen, ...g.moves.map((m) => m.after)];
  S.evals = new Array(fens.length);
  S.cls = [];

  const cached = await cacheGet(cacheKey());
  if (cached && cached.length === fens.length) {
    S.evals = cached;
  } else {
    const pool = enginePool();
    showProgress(0, fens.length);
    await Promise.all(pool.map((e) => e.newGame()));
    let next = 0, done = 0;
    const worker = async (eng) => {
      while (run === S.runId && next < fens.length) {
        const k = next++;
        S.evals[k] = await evaluatePosition(eng, fens[k], S.depth);
        if (run !== S.runId) return;
        showProgress(++done, fens.length);
        if (done % 4 === 0) renderGraph();
      }
    };
    await Promise.all(pool.map(worker));
    if (run !== S.runId) return;
    cacheSet(cacheKey(), S.evals);
  }
  hideProgress();
  for (let i = 0; i < g.moves.length; i++) S.cls[i] = classifyMove(i);
  S.greet = true; // the owl greets with a summary until the user moves
  renderAll();
}

// ---------- rendering ----------
function badge(k) {
  const c = CLS[k];
  return `<span class="badge" style="background:${c.color}" title="${c.label}">${c.sym}</span>`;
}

function fmtEval(e) {
  if (!e) return "";
  if (e.mate === 0) return e.cp > 0 ? "1-0" : "0-1";
  if (e.mate != null) return (e.mate > 0 ? "M" : "-M") + Math.abs(e.mate);
  const v = e.cp / 100;
  return (v > 0 ? "+" : "") + v.toFixed(1);
}

function uciToSan(fen, uci) {
  try {
    const ch = new Chess(fen);
    return ch.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san;
  } catch { return uci; }
}
function pvToSan(fen, pv, n) {
  const ch = new Chess(fen);
  const out = [];
  for (const u of pv.slice(0, n)) {
    try { out.push(ch.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san); } catch { break; }
  }
  return out.join(" ");
}

function renderHeader() {
  const h = S.game.headers;
  const name = (n, elo) => `<span class="pn" title="${esc(n || "?")}">${esc(n || "?")}</span>${elo ? `<span class="pr">(${esc(elo)})</span>` : ""}`;
  $("#p-white").innerHTML = name(h.White || "White", h.WhiteElo);
  $("#p-black").innerHTML = name(h.Black || "Black", h.BlackElo);
  $("#result").textContent = h.Result && h.Result !== "*" ? h.Result : "";
}

function renderSummary() {
  const acc = { w: [], b: [] };
  const counts = { w: {}, b: {} };
  S.cls.forEach((c, i) => {
    if (!c) return;
    const col = S.game.moves[i].color;
    if (c.k !== "book" && c.k !== "forced") acc[col].push(c.acc);
    counts[col][c.k] = (counts[col][c.k] || 0) + 1;
  });
  const avg = (a) => (a.length ? (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1) : "–");
  $("#a-white .acc-num").textContent = S.cls.length ? avg(acc.w) : "–";
  $("#a-black .acc-num").textContent = S.cls.length ? avg(acc.b) : "–";
  $("#counts").innerHTML = S.cls.length ? COUNT_ORDER.map((k) => {
    const w = counts.w[k] || 0, b = counts.b[k] || 0;
    const cell = (n, col) => `<td class="n${n ? " jump" : ""}" style="color:${CLS[k].color}" data-cls="${k}" data-col="${col}"
      ${n ? `title="Show ${n === 1 ? "this move" : "these moves (click again for the next)"}"` : ""}><span class="pill">${n}</span></td>`;
    return `<tr class="${w + b ? "" : "zero"}">${cell(w, "w")}<td class="lbl"><span>${badge(k)}${CLS[k].label}</span></td>${cell(b, "b")}</tr>`;
  }).join("") : "";
}

function renderGraph() {
  const svg = $("#graph");
  const n = S.game.moves.length;
  if (!n) { svg.innerHTML = ""; return; }
  const W = 400, H = 80;
  const x = (k) => (k / n) * W;
  const y = (cp) => H - (winWhite(Math.max(-1500, Math.min(1500, cp))) / 100) * H;
  let pts = [];
  for (let k = 0; k <= n; k++) if (S.evals[k]) pts.push([x(k), y(S.evals[k].cp)]);
  let html = "";
  if (pts.length) {
    const line = pts.map((p) => p.join(",")).join(" ");
    html += `<polygon points="0,${H} ${line} ${pts[pts.length - 1][0]},${H}" fill="#f0efed"/>`;
  }
  html += `<line x1="0" y1="${H / 2}" x2="${W}" y2="${H / 2}" stroke="#8b8987" stroke-width="0.6" stroke-dasharray="3 3"/>`;
  S.cls.forEach((c, i) => {
    if (!c || !(BAD.has(c.k) || c.k === "brilliant" || c.k === "great") || c.k === "inaccuracy") return;
    const ev = S.evals[i + 1];
    html += `<circle cx="${x(i + 1)}" cy="${y(ev.cp)}" r="3.2" fill="${CLS[c.k].color}" stroke="#262421" stroke-width="1" vector-effect="non-scaling-stroke"/>`;
  });
  html += `<line x1="${x(S.cur)}" y1="0" x2="${x(S.cur)}" y2="${H}" stroke="#81b64c" stroke-width="2" vector-effect="non-scaling-stroke"/>`;
  svg.innerHTML = html;
}

function squareName(row, col) {
  const flip = S.game.orientation === "b";
  const file = flip ? 7 - col : col;
  const rank = flip ? row : 7 - row;
  return "abcdefgh"[file] + (rank + 1);
}
function squareCenter(sq) {
  const file = sq.charCodeAt(0) - 97, rank = +sq[1] - 1;
  const flip = S.game.orientation === "b";
  const col = flip ? 7 - file : file;
  const row = flip ? rank : 7 - rank;
  return [col + 0.5, row + 0.5];
}

function arrow(from, to, color) {
  const [x1, y1] = squareCenter(from), [x2, y2] = squareCenter(to);
  const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
  const ux = dx / len, uy = dy / len;
  const head = 0.42, w = 0.16, hw = 0.34;
  const bx = x2 - ux * head, by = y2 - uy * head;
  const sx = x1 + ux * 0.2, sy = y1 + uy * 0.2;
  const px = -uy, py = ux;
  const pts = [
    [sx + px * w / 2, sy + py * w / 2], [bx + px * w / 2, by + py * w / 2], [bx + px * hw, by + py * hw],
    [x2, y2], [bx - px * hw, by - py * hw], [bx - px * w / 2, by - py * w / 2], [sx - px * w / 2, sy - py * w / 2],
  ];
  return `<polygon points="${pts.map((p) => p.map((v) => v.toFixed(3)).join(",")).join(" ")}" fill="${color}" opacity="0.8"/>`;
}

// The better move to show as an arrow at position k (after move k), if the played move wasn't top.
function bestArrow(k) {
  const cls = k > 0 ? S.cls[k - 1] : null;
  const ev = k > 0 ? S.evals[k - 1] : null;
  if (!cls || !ev || !ev.best || ["best", "book", "forced", "brilliant", "great"].includes(cls.k)) return null;
  return { from: ev.best.slice(0, 2), to: ev.best.slice(2, 4) };
}

// Mirror the current position, classification icon and arrow on chess.com's board.
function syncChessCom() {
  if (!EMBED || !S.game) return;
  const k = S.cur;
  const cls = k > 0 ? S.cls[k - 1] : null;
  const marks = { arrows: [] };
  if (cls) marks.effect = { square: S.game.moves[k - 1].to, type: CLS[cls.k].fx };
  const b = bestArrow(k);
  if (b) marks.arrows.push({ ...b, color: "#81b64c" });
  // Eval for chess.com's eval bar: White's win chance + display text (null while still analyzing).
  const e = S.evals[k];
  const evalBar = e ? { white: e.mate === 0 ? (e.cp > 0 ? 100 : 0) : winWhite(e.cp), text: /^[01]-[01]$/.test(fmtEval(e)) ? fmtEval(e) : fmtEval(e).replace(/^[+-]/, ""), whiteBetter: e.cp >= 0 } : null;
  parent.postMessage({ type: "fgr-sync", ply: k, marks, evalBar }, CHESS_ORIGIN);
}

function renderBoard() {
  if (EMBED) return; // chess.com's own board shows the position
  const k = S.cur;
  const fen = k === 0 ? S.game.startFen : S.game.moves[k - 1].after;
  const board = new Chess(fen).board();
  const last = k > 0 ? S.game.moves[k - 1] : null;
  const cls = k > 0 ? S.cls[k - 1] : null;
  let html = "";
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const sq = squareName(r, c);
      const file = sq.charCodeAt(0) - 97, rank = +sq[1] - 1;
      const light = (file + rank) % 2 === 1;
      const p = board[7 - rank][file];
      const hl = last && (sq === last.from || sq === last.to);
      html += `<div class="sq ${light ? "l" : "d"}${hl ? " hl" : ""}">`;
      if (c === 0) html += `<span class="coord rank">${rank + 1}</span>`;
      if (r === 7) html += `<span class="coord file">${sq[0]}</span>`;
      if (p) html += `<img src="pieces/${p.color}${p.type.toUpperCase()}.png" alt="">`;
      if (cls && last && sq === last.to) html += badge(cls.k);
      html += `</div>`;
    }
  }
  let arrows = "";
  const b = bestArrow(k);
  if (b) arrows += arrow(b.from, b.to, "#81b64c");
  html += `<svg id="arrows" viewBox="0 0 8 8">${arrows}</svg>`;
  $("#board").innerHTML = html;

  // eval bar
  const ev = S.evals[k];
  const bar = $("#evalbar");
  bar.classList.toggle("flipped", S.game.orientation === "b");
  if (ev) {
    const w = winWhite(Math.max(-1500, Math.min(1500, ev.cp)));
    $("#evalbar-fill").style.height = (ev.mate === 0 ? (ev.cp > 0 ? 100 : 0) : w) + "%";
    bar.classList.toggle("black-ahead", ev.cp < 0);
    $("#evalbar-text").textContent = fmtEval(ev).replace("+", "");
  } else {
    $("#evalbar-fill").style.height = "50%";
    $("#evalbar-text").textContent = "";
  }
}

// ---------- owl coach ----------
const MOOD = {
  brilliant: "wow", great: "wow", best: "happy", excellent: "happy", good: "idle", book: "idle", forced: "idle",
  inaccuracy: "hmm", mistake: "worried", miss: "worried", blunder: "shocked",
};
function setOwl(mood) {
  const owl = $("#owl");
  if (!owl || owl.dataset.mood === mood) return;
  owl.dataset.mood = mood;
  owl.classList.remove("bob");
  void owl.offsetWidth; // restart the hop animation
  owl.classList.add("bob");
}

// ---------- owl voice (Chrome's built-in speech; on-device voices preferred) ----------
const PIECE_WORD = { K: "King", Q: "Queen", R: "Rook", B: "Bishop", N: "Knight" };
// "Bxc6+" -> "Bishop takes c6, check" so the voice reads moves like a person would.
function sanToWords(text) {
  return text
    .replace(/\b\d+\.(?:\.\.)?\s*(?=[KQRBNa-hO])/g, "")
    .replace(/O-O-O/g, "castles long").replace(/O-O/g, "castles")
    .replace(/\b([KQRBN])?([a-h])?([1-8])?(x)?([a-h][1-8])(=([QRBN]))?([+#])?(?![\w])/g,
      (m, p, ff, fr, x, sq, _pr, pr, chk) => {
        let w = p ? PIECE_WORD[p] + " " : (x && ff ? ff + " " : "");
        w += x ? "takes " + sq : sq;
        if (pr) w += ", promotes to " + PIECE_WORD[pr].toLowerCase();
        if (chk) w += chk === "#" ? ", checkmate" : ", check";
        return w;
      })
    .replace(/\s+/g, " ").replace(/ ([,.])/g, "$1").trim();
}
let voiceOn = false, lastSaid = "";
function pickVoice() {
  // On-device voices only: online voices (e.g. "Google US English") would send the text to a server.
  const local = speechSynthesis.getVoices().filter((v) => v.localService);
  const en = local.filter((v) => /^en/i.test(v.lang));
  const pool = en.length ? en : local;
  return pool.find((v) => /aria|jenny|zira|samantha|female/i.test(v.name)) ||
    pool.find((v) => /en-US/i.test(v.lang)) || pool[0] || null;
}
function say(text) {
  if (!voiceOn || !("speechSynthesis" in window) || !text || text === lastSaid) return;
  lastSaid = text;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(sanToWords(text));
  const v = pickVoice();
  if (!v) return; // no on-device voice installed
  u.voice = v; u.lang = v.lang;
  u.rate = 1.05; u.pitch = 1.25;
  const owl = $("#owl");
  u.onstart = () => owl && owl.classList.add("talking");
  u.onend = u.onerror = () => owl && owl.classList.remove("talking");
  speechSynthesis.speak(u);
}
function setVoice(on, save) {
  voiceOn = on;
  const b = $("#voice");
  b.setAttribute("aria-pressed", String(on));
  b.title = "Owl voice: " + (on ? "on" : "off");
  if (!on && "speechSynthesis" in window) { speechSynthesis.cancel(); $("#owl")?.classList.remove("talking"); }
  if (save) { try { chrome.storage.local.set({ fgrVoice: on }); } catch { /* ignore */ } }
}
// Speak what the coach bubble says (title + explanation, not the engine line).
function speakCoach() {
  const box = $("#explain");
  if (!box || !S.game || S.cls.length !== S.game.moves.length) return;
  const t = box.querySelector(".etitle"), sub = box.querySelector(".esub");
  if (!t) return;
  let s = t.textContent.trim();
  if (sub) {
    const c = sub.cloneNode(true);
    c.querySelectorAll(".eline").forEach((e) => e.remove());
    const st = c.textContent.trim();
    if (st && st !== "Analyzing…") s += (/[.!?]$/.test(s) ? " " : ". ") + st;
  }
  say(s);
}

function moveLabel(i) {
  const mv = S.game.moves[i];
  const n = mv.before.split(" ")[5] || "";
  return `${n}${mv.color === "w" ? "." : "..."} ${mv.san}`;
}

// The owl's greeting once the review is ready: result, accuracy, best moment, biggest error.
function coachSummary() {
  const g = S.game, h = g.headers;
  const acc = { w: [], b: [] };
  S.cls.forEach((c, i) => { if (c && c.k !== "book" && c.k !== "forced") acc[g.moves[i].color].push(c.acc); });
  const avg = (a) => (a.length ? (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1) : "–");
  const fromSite = !String(g.id).startsWith("pgn-");
  const me = g.orientation;
  const won = (h.Result === "1-0" && me === "w") || (h.Result === "0-1" && me === "b");
  const lost = (h.Result === "1-0" && me === "b") || (h.Result === "0-1" && me === "w");
  let title, mood, parts = [];
  if (fromSite) {
    if (won) { title = "You won! Nice game."; mood = "wow"; }
    else if (lost) { title = "Tough one, but there's a lot to learn here."; mood = "idle"; }
    else if (h.Result === "1/2-1/2") { title = "A hard-fought draw."; mood = "happy"; }
    else { title = "Your game is reviewed."; mood = "happy"; }
    parts.push(`Your accuracy: <b>${avg(acc[me])}</b> (opponent ${avg(acc[me === "w" ? "b" : "w"])}).`);
  } else {
    title = "Game reviewed!"; mood = "happy";
    parts.push(`Accuracy: White <b>${avg(acc.w)}</b>, Black <b>${avg(acc.b)}</b>.`);
  }
  const mine = (i) => !fromSite || g.moves[i].color === me;
  const rank = ["brilliant", "great"];
  let best = -1, worst = -1;
  S.cls.forEach((c, i) => {
    if (!c || !mine(i)) return;
    if (rank.includes(c.k) && (best < 0 || rank.indexOf(c.k) < rank.indexOf(S.cls[best].k))) best = i;
    if (BAD.has(c.k) && (worst < 0 || c.loss > S.cls[worst].loss)) worst = i;
  });
  if (best >= 0) parts.push(`Highlight: <b>${esc(moveLabel(best))}</b> ${CLS[S.cls[best].k].phrase}.`);
  if (worst >= 0) parts.push(`Turning point: <b>${esc(moveLabel(worst))}</b> ${CLS[S.cls[worst].k].phrase}. Press <b>Next mistake</b> to see it.`);
  else if (fromSite) parts.push("No mistakes at all. Impressive!");
  return { title, mood, sub: parts.join(" ") };
}

function renderExplain() {
  const k = S.cur, box = $("#explain");
  const chip = (e) => (e ? `<span class="eval ${e.cp >= 0 ? "w" : "b"}">${fmtEval(e)}</span>` : "");
  const ready = S.cls.length === S.game.moves.length && S.game.moves.length > 0;
  if (ready && (k === 0 || S.greet)) {
    const sm = coachSummary();
    setOwl(sm.mood);
    box.innerHTML = `<div class="etext"><div class="etitle">${esc(sm.title)}</div><div class="esub">${sm.sub}</div></div>`;
    speakCoach();
    return;
  }
  if (!ready && !S.cls[k - 1]) setOwl("think");
  if (k === 0) {
    box.innerHTML = `<div class="etext"><div class="etitle">Starting position</div><div class="esub">Use the arrows or click a move to step through the game.</div></div>${chip(S.evals[0])}`;
    return;
  }
  const mv = S.game.moves[k - 1], cls = S.cls[k - 1], before = S.evals[k - 1], after = S.evals[k];
  if (!cls) {
    box.innerHTML = `<div class="etext"><div class="etitle">${esc(mv.san)}</div><div class="esub">Analyzing…</div></div>`;
    return;
  }
  setOwl(MOOD[cls.k] || "idle");
  let sub = "";
  try {
    sub = explainMove({ mv, k: cls.k, before, after, ply: k - 1, prev: k > 1 ? S.game.moves[k - 2] : null });
  } catch (e) {
    console.warn("explain failed", e);
  }
  // Engine line underneath, smaller: for bad moves the better line, otherwise what comes next.
  let line = "";
  if (BAD.has(cls.k) && before.best) line = `Best line: ${esc(pvToSan(mv.before, before.pv, 5))}`;
  else if (after.pv && after.pv.length && after.mate !== 0) line = `Next: ${esc(pvToSan(mv.after, after.pv, 4))}`;
  if (line) sub += `<div class="eline">${line}</div>`;
  queueMicrotask(speakCoach);
  box.innerHTML = `${badge(cls.k)}<div class="etext"><div class="etitle cls" style="--cc:${CLS[cls.k].color}">${esc(mv.san)} ${CLS[cls.k].phrase}</div>
    <div class="esub">${sub}</div></div>${chip(after)}`;
}

function renderMoves() {
  const mvs = S.game.moves;
  const off = mvs[0] && mvs[0].color === "b" ? 1 : 0;
  const cell = (j) => {
    if (j < 0 || j >= mvs.length) return "<div></div>";
    const c = S.cls[j];
    return `<div class="mv${S.cur === j + 1 ? " cur" : ""}" data-k="${j + 1}">${c ? badge(c.k) : ""}<span class="san">${esc(mvs[j].san)}</span></div>`;
  };
  let html = "";
  for (let i = -off; i < mvs.length; i += 2) {
    html += `<div class="mrow"><div class="mnum">${(i + off) / 2 + 1}.</div>${cell(i)}${cell(i + 1)}</div>`;
  }
  $("#moves").innerHTML = html;
  scrollMoveIntoView();
}

// Scroll only the move list (scrollIntoView could also scroll the chess.com page).
function scrollMoveIntoView() {
  const box = $("#moves"), cur = $("#moves .cur");
  if (!cur) return;
  const top = cur.offsetTop, bottom = top + cur.offsetHeight;
  if (top < box.scrollTop) box.scrollTop = top - 8;
  else if (bottom > box.scrollTop + box.clientHeight) box.scrollTop = bottom - box.clientHeight + 8;
}

function renderPosition() {
  renderBoard();
  renderExplain();
  renderGraph();
  document.querySelectorAll("#moves .mv").forEach((el) => el.classList.toggle("cur", +el.dataset.k === S.cur));
  scrollMoveIntoView();
  syncChessCom();
}

function renderAll() {
  renderHeader();
  renderSummary();
  renderMoves();
  renderPosition();
}

function go(k) {
  if (!S.game) return;
  S.cur = Math.max(0, Math.min(S.game.moves.length, k));
  S.greet = false;
  renderPosition();
}

function showProgress(done, total) {
  $("#progress").hidden = false;
  $("#coach").classList.add("analyzing");
  $("#progress-text").textContent = `Analyzing… ${done}/${total}`;
  $("#progress-pct").textContent = Math.round((done / total) * 100) + "%";
  $("#progress-fill").style.width = (done / total) * 100 + "%";
}
function hideProgress() { $("#progress").hidden = true; $("#coach").classList.remove("analyzing"); }

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// ---------- loading ----------
function startReview(game) {
  S.game = game;
  S.cur = game.moves.length;
  S.evals = [];
  S.cls = [];
  $("#intro").hidden = true;
  $("#review").hidden = false;
  renderAll();
  analyse().catch((e) => showError("Analysis failed: " + e.message));
}

function showError(msg) {
  $("#intro").hidden = false;
  $("#review").hidden = !S.game;
  $("#intro-msg").innerHTML = `<span class="error">${esc(msg)}</span>`;
}

// ---------- events ----------
$("#analyze-pgn").addEventListener("click", () => {
  try { startReview(gameFromPGN($("#pgn").value)); } catch (e) { showError("Couldn't read that PGN: " + e.message); }
});

$("#depth").addEventListener("change", async (e) => {
  S.depth = +e.target.value;
  try { await chrome.storage.local.set({ fgrDepth19: S.depth }); } catch { /* ignore */ }
  if (S.game) {
    await Promise.all(engines.map((e) => e.stop()));
    analyse().catch((err) => showError("Analysis failed: " + err.message));
  }
});

document.querySelector(".nav").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b || !S.game) return;
  const a = b.dataset.nav;
  if (a === "start") go(0);
  else if (a === "prev") go(S.cur - 1);
  else if (a === "next") go(S.cur + 1);
  else if (a === "end") go(S.game.moves.length);
  else if (a === "flip") { S.game.orientation = S.game.orientation === "w" ? "b" : "w"; renderBoard(); }
  else if (a === "mistake") {
    const me = S.game.orientation;
    const n = S.game.moves.length;
    for (let step = 1; step <= n; step++) {
      const i = (S.cur + step - 1) % n; // move index
      if (S.game.moves[i].color === me && S.cls[i] && BAD.has(S.cls[i].k)) { go(i + 1); return; }
    }
  }
});

// Click a count (e.g. the "1" next to Great) to jump to that move; click again for the next one.
$("#counts").addEventListener("click", (e) => {
  const td = e.target.closest("td.jump");
  if (!td || !S.game) return;
  const n = S.game.moves.length;
  for (let step = 1; step <= n; step++) {
    const i = (S.cur + step - 1) % n;
    if (S.game.moves[i].color === td.dataset.col && S.cls[i] && S.cls[i].k === td.dataset.cls) { go(i + 1); return; }
  }
});

$("#moves").addEventListener("click", (e) => {
  const el = e.target.closest(".mv");
  if (el) go(+el.dataset.k);
});

$("#graph").addEventListener("click", (e) => {
  if (!S.game) return;
  const r = e.currentTarget.getBoundingClientRect();
  go(Math.round(((e.clientX - r.left) / r.width) * S.game.moves.length));
});

document.addEventListener("keydown", (e) => {
  if (!S.game || e.target.tagName === "TEXTAREA" || e.target.tagName === "SELECT") return;
  if (e.key === "ArrowLeft") { go(S.cur - 1); e.preventDefault(); }
  else if (e.key === "ArrowRight") { go(S.cur + 1); e.preventDefault(); }
  else if (e.key === "Home") go(0);
  else if (e.key === "End") go(S.game.moves.length);
});

if (EMBED) {
  $("#close").hidden = false;
  $("#close").addEventListener("click", () => parent.postMessage({ type: "fgr-close" }, CHESS_ORIGIN));
  window.addEventListener("message", (e) => {
    if (e.origin !== CHESS_ORIGIN || e.source !== parent) return;
    const msg = e.data || {};
    if (msg.type === "fgr-loading") {
      $("#intro-msg").textContent = "Loading game from chess.com…";
    } else if (msg.type === "fgr-game") {
      try { startReview(gameFromTCN(msg)); } catch (err) { showError(err.message); }
    } else if (msg.type === "fgr-error") {
      showError(msg.message);
    } else if (msg.type === "fgr-board-ply") {
      if (S.game && msg.ply !== S.cur && msg.ply >= 0 && msg.ply <= S.game.moves.length) go(msg.ply);
    } else if (msg.type === "fgr-resync") {
      syncChessCom();
    }
  });
}

(async () => {
  try {
    const { fgrDepth19: fgrDepth, fgrVoice } = await chrome.storage.local.get(["fgrDepth19", "fgrVoice"]);
    if (fgrDepth) { S.depth = fgrDepth; $("#depth").value = String(fgrDepth); }
    if (fgrVoice) setVoice(true, false);
  } catch { /* not running as an extension page */ }
  if (EMBED) parent.postMessage({ type: "fgr-ready" }, CHESS_ORIGIN);
})();

$("#voice").addEventListener("click", () => {
  setVoice(!voiceOn, true);
  if (voiceOn) { lastSaid = ""; speakCoach(); }
});
if ("speechSynthesis" in window) speechSynthesis.onvoiceschanged = () => {};
// Test hook: lets a local harness feed a chess.com-style payload.
window.__fgrLoad = (payload) => startReview(gameFromTCN(payload));
// Debug hook: read the review state (evals, classifications) from the console.
window.__fgrState = () => S;
