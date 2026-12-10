// Runs on chess.com. Shows a "Free Review" button on game pages and opens the
// review panel (an extension page in an iframe) in a drawer on the right.
(() => {
  const EXT_ORIGIN = new URL(chrome.runtime.getURL("")).origin;
  let launch, inline, drawer, frame;
  let frameReady = false;
  let currentGame = null; // { id, type }
  let sentGameId = null;

  function parseGame(path) {
    let m = path.match(/\/game\/(live|daily)\/(\d+)/) ||
            path.match(/\/(live|daily)\/game\/(\d+)/);
    if (m) return { type: m[1], id: m[2] };
    m = path.match(/\/game\/(\d+)/);
    if (m) return { type: "live", id: m[1] };
    return null;
  }

  function ensureUI() {
    if (launch) return;
    launch = document.createElement("button");
    launch.id = "fgr-launch";
    launch.type = "button";
    launch.innerHTML = "<span style='font-size:18px'>&#9733;</span> Free Review";
    launch.title = "Review this game with Stockfish (free, runs on your computer)";
    launch.addEventListener("click", openDrawer);
    document.body.appendChild(launch);

    inline = document.createElement("button");
    inline.id = "fgr-launch-inline";
    inline.type = "button";
    inline.innerHTML = "<span class='fgr-star'>&#9733;</span> Free Review";
    inline.title = launch.title;
    inline.addEventListener("click", openDrawer);

    drawer = document.createElement("div");
    drawer.id = "fgr-drawer";
    document.body.appendChild(drawer);
  }

  function openDrawer() {
    if (!frame) {
      frame = document.createElement("iframe");
      frame.src = chrome.runtime.getURL("review.html") + "?embed=1";
      frame.allow = "clipboard-write";
      drawer.appendChild(frame);
    }
    ensureTab();
    dock(true); // position first (hidden) so it fades in instead of sliding across the page
    void drawer.offsetWidth;
    drawer.classList.add("fgr-open");
    setTabActive(true);
    updateLaunch();
    sendGameIfReady();
    post({ type: "fgr-resync" });
  }

  function closeDrawer() {
    drawer.classList.remove("fgr-open");
    window.postMessage({ source: "fgr-bridge", type: "clear" }, location.origin);
    setTabActive(false);
    updateLaunch();
  }

  // ---- "Review" tab inside chess.com's Analysis tab, next to Moves / Info / Openings ----
  let tab = null;

  const tabBar = () => document.querySelector(".board-layout-sidebar .underlined-tabs-component");

  function makeTab(bar) {
    // Copy an inactive chess.com tab so ours gets their exact styling. A clone carries
    // no React handlers, so chess.com ignores clicks on it.
    const model = bar.querySelector(".underlined-tabs-tab:not(.underlined-tabs-active)") || bar.querySelector(".underlined-tabs-tab");
    if (!model) return null;
    const t = model.cloneNode(true);
    t.id = "fgr-tab";
    t.type = "button";
    t.dataset.tab = "fgrReview";
    t.classList.remove("underlined-tabs-active");
    t.querySelectorAll(".underlined-tabs-border").forEach((b) => b.remove());
    const label = t.querySelector(".underlined-tabs-label");
    if (label) label.textContent = "Review";
    else t.textContent = "Review";
    t.title = "Free Game Review (Stockfish, runs on your computer)";
    if (typeof globalThis.fgrAttachTabFx === "function") globalThis.fgrAttachTabFx(t);
    t.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      openDrawer();
    });
    return t;
  }

  function ensureTab() {
    const bar = tabBar();
    const open = drawer && drawer.classList.contains("fgr-open");
    if (!currentGame || !bar) {
      // The row disappeared (e.g. user switched to New Game / Games / Players): leave the review.
      if (tab && tab.isConnected) tab.remove();
      if (open && tab) closeDrawer();
      return;
    }
    if (!tab || !bar.contains(tab)) {
      tab = makeTab(bar);
      if (tab) bar.appendChild(tab);
    }
    setTabActive(open);
  }

  function setTabActive(on) {
    const bar = tabBar();
    if (bar) bar.classList.toggle("fgr-on", !!on);
    if (!tab) return;
    tab.classList.toggle("underlined-tabs-active", !!on);
    let border = tab.querySelector(".underlined-tabs-border");
    if (on && !border) {
      border = document.createElement("div");
      border.className = "underlined-tabs-border"; // chess.com's own underline style
      tab.appendChild(border);
    } else if (!on && border) {
      border.remove();
    }
  }

  // Clicking any chess.com tab (Moves / Info / Openings, or the top tabs) while our review
  // is shown switches back to it.
  document.addEventListener("click", (e) => {
    const t = e.target.closest && e.target.closest(".underlined-tabs-component .underlined-tabs-tab, .tabs-component .tabs-tab");
    if (t && t.id !== "fgr-tab" && drawer && drawer.classList.contains("fgr-open")) closeDrawer();
  }, true);

  // Sit on chess.com's sidebar so the panel looks built in: under the tab bar when
  // there is one (our "Review" tab is then the active tab), else over the whole sidebar.
  // Falls back to the right-docked full-height drawer if the sidebar isn't there.
  function dock(opening) {
    if (!drawer) return;
    const open = opening === true || drawer.classList.contains("fgr-open");
    if (!open) return; // closed: leave it be so the fade-out finishes
    const sb = document.querySelector(".board-layout-sidebar");
    const r = sb && sb.getBoundingClientRect();
    if (r) {
      const bar = tabBar();
      const barBottom = bar && tab && bar.contains(tab) ? bar.getBoundingClientRect().bottom : null;
      drawer.classList.toggle("fgr-under-tabs", barBottom != null);
      const top = Math.max(barBottom != null ? barBottom : r.top, 0);
      const bottom = Math.min(r.bottom, window.innerHeight);
      if (r.width >= 280 && bottom - top >= 240) {
        drawer.classList.add("fgr-docked");
        const st = drawer.style;
        st.top = top + "px";
        st.left = r.left + "px";
        st.width = r.width + "px";
        st.height = bottom - top + "px";
        st.right = "auto";
        return;
      }
    }
    drawer.classList.remove("fgr-docked");
    drawer.style.cssText = "";
  }

  // Our own full-width button under chess.com's "Game Review" button; floating button otherwise.
  function findReviewAnchor() {
    const sb = document.querySelector(".board-layout-sidebar");
    if (!sb) return null;
    for (const el of sb.querySelectorAll("button, a")) {
      if (el.id === "fgr-launch-inline" || el.closest("#fgr-drawer")) continue;
      if (/game review/i.test(el.textContent || "")) return el;
    }
    return null;
  }

  function updateLaunch() {
    if (!launch) return;
    const open = drawer.classList.contains("fgr-open");
    if (!currentGame) {
      launch.hidden = true;
      if (inline.isConnected) inline.remove();
      return;
    }
    const anchor = open ? null : findReviewAnchor();
    if (anchor) {
      if (inline.previousElementSibling !== anchor) anchor.insertAdjacentElement("afterend", inline);
    } else if (inline.isConnected) {
      inline.remove();
    }
    launch.hidden = open || !!anchor;
  }

  async function fetchGame(game) {
    const order = game.type === "daily" ? ["daily", "live"] : ["live", "daily"];
    let lastErr;
    for (const type of order) {
      try {
        const res = await fetch(`/callback/${type}/game/${game.id}`, { credentials: "include" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        if (!json.game || !json.game.moveList) throw new Error("No moves in response");
        return json;
      } catch (e) {
        lastErr = e;
      }
    }
    throw lastErr || new Error("Could not load game");
  }

  async function sendGameIfReady() {
    if (!frameReady || !currentGame || sentGameId === currentGame.id) return;
    const game = currentGame;
    sentGameId = game.id;
    post({ type: "fgr-loading", id: game.id });
    try {
      const data = await fetchGame(game);
      // Fair play: never analyze a game that is still being played.
      if (data.game.isFinished !== true) {
        sentGameId = null; // allow a retry once the game has ended
        post({ type: "fgr-error", message: "This game is still in progress. Free Game Review only works on finished games (chess.com fair play rules). Open it again when the game is over." });
        return;
      }
      const h = data.game.pgnHeaders || {};
      const bottom = data.players && data.players.bottom && data.players.bottom.username;
      const orientation = bottom && h.Black && bottom.toLowerCase() === String(h.Black).toLowerCase() ? "b" : "w";
      post({
        type: "fgr-game",
        id: game.id,
        url: location.href,
        moveList: data.game.moveList,
        headers: h,
        initialFen: (h.SetUp === "1" && h.FEN) || null,
        timestamps: data.game.moveTimestamps || "",
        orientation,
      });
    } catch (e) {
      sentGameId = null;
      post({ type: "fgr-error", message: "Couldn't load this game from chess.com (" + e.message + "). You can paste the PGN instead." });
    }
  }

  function post(msg) {
    if (frame && frame.contentWindow) frame.contentWindow.postMessage(msg, EXT_ORIGIN);
  }

  window.addEventListener("message", (e) => {
    if (e.origin !== EXT_ORIGIN || !frame || e.source !== frame.contentWindow) return;
    const msg = e.data || {};
    if (msg.type === "fgr-ready") {
      frameReady = true;
      sentGameId = null;
      sendGameIfReady();
    } else if (msg.type === "fgr-close") {
      closeDrawer();
    } else if (msg.type === "fgr-sync") {
      // Panel moved to a position: mirror it on chess.com's board.
      window.postMessage({ source: "fgr-bridge", type: "sync", ply: msg.ply, marks: msg.marks, evalBar: msg.evalBar }, location.origin);
    }
  });

  // chess.com board moved (user clicked a move / pressed an arrow key): tell the panel.
  window.addEventListener("message", (e) => {
    if (e.source !== window || !e.data || e.data.source !== "fgr-page") return;
    if (e.data.type === "ply" && drawer && drawer.classList.contains("fgr-open")) {
      post({ type: "fgr-board-ply", ply: e.data.ply });
    }
  });

  function onRoute() {
    const game = parseGame(location.pathname);
    if (game && (!currentGame || currentGame.id !== game.id)) {
      currentGame = game;
      ensureUI();
      updateLaunch();
      if (drawer.classList.contains("fgr-open")) sendGameIfReady();
    } else if (!game && currentGame) {
      currentGame = null;
      updateLaunch();
    }
  }

  // chess.com is a single-page app: watch for URL changes.
  let lastPath = "";
  setInterval(() => {
    if (location.pathname !== lastPath) {
      lastPath = location.pathname;
      onRoute();
    }
    updateLaunch(); // re-insert our button if chess.com re-rendered its sidebar
    ensureTab();    // same for the "Review" tab
  }, 700);

  // Keep the drawer glued to chess.com's sidebar (resize, scroll, layout shifts).
  window.addEventListener("resize", () => dock());
  window.addEventListener("scroll", () => dock(), { passive: true, capture: true });
  setInterval(() => dock(), 500);
})();
