// Runs in chess.com's own page context (world: MAIN) so it can use the board's
// `game` API. Talks to content.js through window.postMessage.
(() => {
  const IN = "fgr-bridge";   // messages from content.js
  const OUT = "fgr-page";    // messages to content.js
  let ourMarks = [];         // marking ids we added
  let lastPly = null;        // last ply we reported or navigated to
  let active = false;

  const board = () => document.querySelector("wc-chess-board");
  const game = () => { const b = board(); return b && b.game; };
  const curPly = (g) => { const n = g.getSelectedNode && g.getSelectedNode(); return n ? n.ply : 0; };

  function clearMarks(g) {
    for (const id of ourMarks) { try { g.markings.removeOne(id); } catch { /* gone */ } }
    ourMarks = [];
  }

  function goto(g, ply) {
    if (curPly(g) === ply) return;
    if (ply === 0) { g.selectLineStart(); return; }
    const node = document.querySelector(`[data-node="0-${ply - 1}"]`);
    if (node) node.click();
    // Fallback: step there one move at a time.
    for (let guard = 0; curPly(g) !== ply && guard < 1000; guard++) {
      if (curPly(g) < ply) g.moveForward(); else g.moveBackward();
    }
  }

  function draw(g, marks) {
    clearMarks(g);
    if (!marks) return;
    const add = (m) => {
      try { g.markings.addOne(m); ourMarks.push(m.type === "effect" ? `effect|${m.data.square}` : `arrow|${m.data.from}${m.data.to}`); }
      catch { /* unsupported marking */ }
    };
    // Remove any chess.com effect already on that square so ours shows.
    if (marks.effect) { try { g.markings.removeOne(`effect|${marks.effect.square}`); } catch { /* none */ } }
    for (const a of marks.arrows || []) add({ type: "arrow", data: a });
    if (marks.effect) add({ type: "effect", data: marks.effect });
  }

  window.addEventListener("message", (e) => {
    if (e.source !== window || !e.data || e.data.source !== IN) return;
    const g = game();
    if (!g) return;
    const msg = e.data;
    if (msg.type === "sync") {
      active = true;
      try { goto(g, msg.ply); } catch { /* board not ready */ }
      lastPly = msg.ply;
      // chess.com may redraw its own markings after a move change; draw after it.
      setTimeout(() => { try { draw(g, msg.marks); } catch { /* ignore */ } }, 60);
    } else if (msg.type === "clear") {
      active = false;
      try { clearMarks(g); } catch { /* ignore */ }
    }
  });

  // Report moves made on chess.com's board (clicks, arrow keys) back to the panel.
  setInterval(() => {
    if (!active) return;
    const g = game();
    if (!g) return;
    const p = curPly(g);
    if (p !== lastPly) {
      lastPly = p;
      window.postMessage({ source: OUT, type: "ply", ply: p }, location.origin);
    }
  }, 250);
})();
