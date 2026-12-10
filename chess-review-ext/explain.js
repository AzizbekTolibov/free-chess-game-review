// Plain-language move explanations ("An inaccurate move — this permits a6, attacking the
// bishop on b5 with a pawn. d5 was the move.").
// Built only from the engine's best moves/lines and simple board facts (attacks, captures,
// material), so every sentence is something the position actually shows.
import { Chess } from "./lib/chess.js";

const NAME = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };
const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
const SIDE = { w: "White", b: "Black" };
const other = (c) => (c === "w" ? "b" : "w");

const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));
const chip = (s) => `<span class="chip">${esc(s)}</span>`;
const pieceOn = (p, sq) => `the ${chip(NAME[p] + " on " + sq)}`;
const aPiece = (p) => (p === "p" ? "a pawn" : "the " + NAME[p]);
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const list = (a) => (a.length <= 1 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]);

function play(ch, uci) {
  try { return ch.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); } catch { return null; }
}

function material(ch) {
  let w = 0, b = 0;
  for (const row of ch.board()) for (const p of row) {
    if (!p || p.type === "k") continue;
    if (p.color === "w") w += VALUE[p.type]; else b += VALUE[p.type];
  }
  return w - b;
}

// Material balance (White minus Black) once the engine line calms down: we stop at the first
// point (after at least `minPlies`) where the next move in the line is not a capture.
function settledMaterial(fen, pv, minPlies = 2, maxPlies = 8) {
  const ch = new Chess(fen);
  let last = material(ch);
  for (let i = 0; i < Math.min(pv.length, maxPlies); i++) {
    if (!play(ch, pv[i])) break;
    last = material(ch);
    const next = pv[i + 1];
    if (i + 1 >= minPlies && (!next || !ch.get(next.slice(2, 4)))) break;
  }
  return last;
}

function gainWord(n) {
  if (n >= 8) return "the queen's worth of material";
  if (n >= 4.5) return "a rook's worth of material";
  if (n === 2) return "the exchange";
  if (n >= 2.5) return "a piece";
  if (n >= 1.5) return "two pawns";
  return "a pawn";
}

// Pieces of `victim` colour that the piece on `from` attacks and that are worth hitting:
// higher value than the attacker, or not defended at all.
function threats(ch, from, victim) {
  const attacker = ch.get(from);
  if (!attacker) return [];
  const out = [];
  for (const row of ch.board()) for (const p of row) {
    if (!p || p.color !== victim) continue;
    if (!ch.attackers(p.square, attacker.color).includes(from)) continue;
    const undefended = ch.attackers(p.square, victim).length === 0;
    if (p.type === "k" || VALUE[p.type] > VALUE[attacker.type] || (undefended && p.type !== "p")) out.push(p);
  }
  return out.sort((a, b) => VALUE[b.type] - VALUE[a.type]);
}

// What a single move does on the board, as a short clause ("forking the king and the rook on
// a8"), or "" if nothing concrete stands out. `line` = engine line starting with this move.
function whatItDoes(fen, line, mate) {
  const ch = new Chess(fen);
  const me = ch.turn();
  const m = play(ch, line[0]);
  if (!m) return "";
  if (ch.isCheckmate()) return "checkmate";
  if (mate != null && mate !== 0 && (mate > 0) === (me === "w")) return `forcing mate in ${Math.abs(mate)}`;

  const start = material(new Chess(fen));
  const gain = (settledMaterial(fen, line) - start) * (me === "w" ? 1 : -1);
  const hit = threats(ch, m.to, other(me));
  const check = ch.inCheck();
  const kingHit = hit.find((p) => p.type === "k");
  const others = hit.filter((p) => p.type !== "k");

  if (check && others.length) return `a fork of the king and ${pieceOn(others[0].type, others[0].square)}`;
  if (others.length >= 2) return `forking ${pieceOn(others[0].type, others[0].square)} and ${pieceOn(others[1].type, others[1].square)}`;
  if (gain >= 1) return `winning ${gainWord(gain)}`;
  if (m.captured && gain > -1 && gain < 1) return "";
  if (others.length === 1 && !m.captured) return `attacking ${pieceOn(others[0].type, others[0].square)} with ${aPiece(m.piece)}`;
  if (kingHit && check) return "with check";
  return "";
}

/**
 * @param {object} a
 *   mv: { san, uci, from, to, color, piece, captured, promotion, before, after }
 *   k:  classification key (best, blunder, …)
 *   before / after: engine evals { cp, mate, best, pv, second }
 *   ply: move index (0-based)
 * @returns {string} HTML sentence(s)
 */
export function explainMove({ mv, k, before, after, ply, prev }) {
  const me = mv.color, opp = other(me);
  const ch = new Chess(mv.after);
  const bestSan = before.best ? sanOf(mv.before, before.best) : "";

  if (ch.isCheckmate()) return "Checkmate — the game is over.";
  if (k === "forced") return "The only legal move.";
  if (k === "book") return "A standard opening move that theory knows well.";

  // ---- good moves: say what the move itself does ----
  if (!["inaccuracy", "mistake", "blunder", "miss"].includes(k)) {
    const line = [mv.uci, ...(after.pv || [])];
    const mateFor = after.mate;
    const recapture = mv.captured && prev && prev.captured && prev.to === mv.to;
    let does = whatItDoes(mv.before, line, mateFor);
    // Taking back a piece isn't "winning" it: only keep checks, forks and mates.
    if (recapture && !/^(checkmate|forcing mate|a fork|forking)/.test(does)) does = `recapturing the ${NAME[mv.captured]}`;
    if (!does && mv.san.startsWith("O-O")) does = "castling the king to safety";
    if (!does && ply < 20 && "nb".includes(mv.piece) && (mv.from[1] === "1" || mv.from[1] === "8")) does = `developing the ${NAME[mv.piece]}`;
    if (!does && mv.captured) does = `taking ${aPiece(mv.captured)}`;

    if (k === "brilliant") {
      return `A brilliant sacrifice: ${chip(mv.san)} offers material, but taking it doesn't work for ${SIDE[opp]}${does ? " — " + does.replace(/^with check$/, "it comes with check") : ""}.`;
    }
    if (k === "great") {
      return `The only good move here${does ? ", " + does : ""}. Every other move was clearly worse.`;
    }
    // The title already says "is best / is good", so the sentence only adds what the move does.
    let s = does ? `${cap(does)}.` : "";
    if ((k === "excellent" || k === "good") && bestSan && bestSan !== mv.san) s += ` ${chip(bestSan)} was slightly more precise.`;
    return s.trim();
  }

  // ---- bad moves: say what it allows, then what was better ----
  const reply = after.pv && after.pv[0];
  let why = "";

  if (reply) {
    const replySan = sanOf(mv.after, reply);
    const oppMates = after.mate != null && after.mate !== 0 && (after.mate > 0) === (opp === "w");
    if (oppMates) {
      why = `this allows a forced mate in ${Math.abs(after.mate)}, starting with ${chip(replySan)}`;
    } else {
      const lost = (settledMaterial(mv.after, after.pv) - material(ch)) * (opp === "w" ? 1 : -1);
      const r = new Chess(mv.after);
      const rm = play(r, reply);
      const hit = rm ? threats(r, rm.to, me) : [];
      const nonKing = hit.filter((p) => p.type !== "k");
      const movedHangs = rm && rm.captured && rm.to === mv.to;
      if (movedHangs && lost >= 1) {
        why = `${pieceOn(mv.promotion || mv.piece, mv.to)} can simply be taken: ${chip(replySan)}`;
      } else if (rm && rm.captured && lost >= 1) {
        why = `this lets ${SIDE[opp]} play ${chip(replySan)}, winning ${gainWord(lost)}`;
      } else if (rm && r.inCheck() && nonKing.length) {
        why = `this permits ${chip(replySan)}, a fork of the king and ${pieceOn(nonKing[0].type, nonKing[0].square)}`;
      } else if (nonKing.length >= 2) {
        why = `this permits ${chip(replySan)}, forking ${pieceOn(nonKing[0].type, nonKing[0].square)} and ${pieceOn(nonKing[1].type, nonKing[1].square)}`;
      } else if (nonKing.length === 1) {
        why = `this permits ${chip(replySan)}, attacking ${pieceOn(nonKing[0].type, nonKing[0].square)} with ${aPiece(rm.piece)}`;
      } else if (lost >= 1) {
        why = `after ${chip(replySan)}, ${SIDE[opp]} wins ${gainWord(lost)}`;
      } else if (k === "miss") {
        why = ""; // the point of a miss is the chance, said below
      } else {
        const oppBetter = (after.cp > 50 && opp === "w") || (after.cp < -50 && opp === "b");
        why = oppBetter
          ? `${SIDE[opp]} gets the better game after ${chip(replySan)}`
          : `it gives ${SIDE[opp]} time for ${chip(replySan)}`;
      }
    }
  }

  let s = why ? `${cap(why)}.` : "";
  if (bestSan && bestSan !== mv.san) {
    const bestDoes = whatItDoes(mv.before, before.pv && before.pv.length ? before.pv : [before.best], before.mate);
    s += k === "miss"
      ? ` ${chip(bestSan)} was the chance${bestDoes ? ", " + bestDoes : ""}.`
      : ` ${chip(bestSan)} was the move${bestDoes ? ", " + bestDoes : ""}.`;
  }
  return s.trim();
}

function sanOf(fen, uci) {
  const m = play(new Chess(fen), uci);
  return m ? m.san : uci;
}
