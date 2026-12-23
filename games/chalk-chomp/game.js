/* Chalk Chomp: a maze chase. Chomper gobbles every dot while the Dust Bunnies are after it.
   Built on the shared action kit (Arcade.Action); the mazes are data in mazes.js.
   Saved data: high scores via Arcade.Action.scores; chalk-chomp:prefs {pad: {level: bool}};
   chalk-chomp:progress {playerId: mazes unlocked}. */
(function () {
  const A = window.Arcade, Act = A.Action;
  const $ = id => document.getElementById(id);
  const esc = A.esc;
  const ID = "chalk-chomp";
  const ACCENT = "#ffa8d8";
  const BOARD = "#2f4a3a", INK = "#263d30", CHALK = "#f2f0e6";

  /* Speeds are maze squares per second. power: seconds a big dot lasts. chase / rest: how long the
     bunnies hunt before wandering off to their corners for a breather. oops: how often a bunny picks a
     random way at a corner. gap: seconds between bunnies leaving the den. touch: how close counts as caught. */
  const LEVELS = {
    easy: { name: "Easy", desc: "Two slow Dust Bunnies, 5 lives", chomp: 5.2, bunny: 3.2, count: 2, lives: 5, power: 10, chase: 12, rest: 7, oops: 0.3, gap: 6, touch: 0.5 },
    medium: { name: "Medium", desc: "Three Dust Bunnies, 3 lives", chomp: 5.7, bunny: 4.6, count: 3, lives: 3, power: 7, chase: 16, rest: 5, oops: 0.12, gap: 4.5, touch: 0.6 },
    hard: { name: "Hard", desc: "All four Dust Bunnies, 3 lives", chomp: 6.1, bunny: 5.5, count: 4, lives: 3, power: 5, chase: 20, rest: 4, oops: 0.04, gap: 3.5, touch: 0.65 },
    impossible: { name: "Impossible", desc: "All four and fast, 1 life", chomp: 6.6, bunny: 6.5, count: 4, lives: 1, power: 3, chase: 30, rest: 3, oops: 0, gap: 2.5, touch: 0.65 }
  };
  const TWISTS = ["Lights out", "Giant Chomper", "The dots grow back", "You're the Dust Bunny!"];
  const DARK = 0, GIANT = 1, REGROW = 2, SWAP = 3;

  // In the order they join in as the levels get harder.
  const BUNNIES = [
    { name: "Fluff", habit: "follow", color: "#ff9d8a", ears: "tall", corner: [1, 0] },
    { name: "Dozy", habit: "wander", color: "#f3d36b", ears: "floppy", corner: [0, 1] },
    { name: "Dash", habit: "ahead", color: "#8fd0ee", ears: "swept", corner: [0, 0] },
    { name: "Blush", habit: "shy", color: "#cdb0f5", ears: "round", corner: [1, 1] }
  ];
  const SNACKS = [["cookie", 100, 5], ["icecream", 300, 3], ["pizza", 500, 2]]; // type, points, how common
  const GOBBLE = [200, 400, 800, 1600];
  const SNACK_LIFE = 9, ITEM_LIFE = 14, GUM_LIFE = 30, STUCK_TIME = 4, MAGNET_TIME = 6, MAGNET_REACH = 2;
  const FASTER = 1.06;       // the bunnies' speed-up each time both mazes come round again
  const WANT_TIME = 1.1;     // a swipe is remembered this long, waiting for its corner
  const LATE_TURN = 0.35;    // a turn made this far past a corner still counts
  const DIRS = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
  const DIR_NAMES = Object.keys(DIRS);
  const FLIP = { up: "down", down: "up", left: "right", right: "left" };

  const prefs = A.store.get("chalk-chomp:prefs", {});
  prefs.pad = Object.assign({ easy: true, medium: false, hard: false, impossible: false }, prefs.pad);
  const savePrefs = () => A.store.set("chalk-chomp:prefs", prefs);

  /* ---------- Mazes unlocked ----------
     Clearing a maze unlocks the next, on any level. Guests keep theirs until the arcade is closed. */
  let guestReached = 1, startAt = 0;
  const reached = p => Math.min(window.CHOMP.MAZES.length, (p && p.id ? A.store.get("chalk-chomp:progress", {})[p.id] : guestReached) || 1);
  function unlock(p, count) {
    if (count <= reached(p) || count > window.CHOMP.MAZES.length) return;
    if (!p || !p.id) { guestReached = count; return; }
    const all = A.store.get("chalk-chomp:progress", {});
    all[p.id] = count;
    A.store.set("chalk-chomp:progress", all);
  }

  /* ---------- Menu screens ---------- */
  const home = `<button class="icon-btn" data-home aria-label="Home"></button>`;
  const back = `<button class="back-link" data-cm-back>‹ Chalk Chomp</button>`;
  $("game-root").insertAdjacentHTML("beforeend", `
  <section class="screen cm menu" id="cm-menu" hidden>
    <header class="topbar"><div class="tb-left">${home}</div><h2></h2><div class="tb-right"></div></header>
    <h1 class="title">Chalk <span>Chomp</span></h1>
    <p class="tagline">Gobble every dot. Mind the Dust Bunnies!</p>
    <canvas class="cast" id="cm-cast" aria-hidden="true"></canvas>
    <div class="menu-buttons">
      <button class="btn big" id="cm-btn-play">Play</button>
      <button class="btn big daily" id="cm-btn-daily" hidden></button>
      <button class="btn ghost" id="cm-btn-top">Top scores</button>
    </div>
    <p class="note center-text" id="cm-menu-best"></p>
  </section>

  <section class="screen cm" id="cm-levels" hidden>
    <header class="topbar"><div class="tb-left">${home}${back}</div><h2>Pick a level</h2><div class="tb-right"></div></header>
    <div class="playing-as" id="cm-playing-as"></div>
    <div class="maze-pick">
      <button type="button" class="step" id="cm-maze-prev" aria-label="Earlier maze">◀</button>
      <canvas id="cm-maze-pic" aria-hidden="true"></canvas>
      <div class="which" aria-live="polite"><small>Start in</small><b id="cm-maze-name"></b><small id="cm-maze-note"></small></div>
      <button type="button" class="step" id="cm-maze-next" aria-label="Later maze">▶</button>
    </div>
    <div class="levels" id="cm-level-list"></div>
  </section>

  <section class="screen cm" id="cm-top" hidden>
    <header class="topbar"><div class="tb-left">${home}${back}</div><h2>Top scores</h2><div class="tb-right"></div></header>
    <div class="seg" role="radiogroup" id="cm-top-level">${Object.entries(LEVELS).map(([k, l]) => [k, l.name]).concat([["daily", "Today"]])
      .map(([v, label]) => `<button type="button" role="radio" data-v="${v}">${label}</button>`).join("")}</div>
    <div id="cm-top-list"></div>
  </section>`);

  const scr = Act.createScreen({
    id: "cm-play", cls: "cm",
    onRestart: () => restart(),
    onQuit: () => A.goHome(),
    onResize: () => { if (R) fitMaze(); }
  });
  scr.controls.innerHTML = `<div class="pad" id="cm-pad">
    <button type="button" data-dir="up" aria-label="Up">▲</button><button type="button" data-dir="left" aria-label="Left">◀</button>
    <button type="button" data-dir="down" aria-label="Down">▼</button><button type="button" data-dir="right" aria-label="Right">▶</button></div>`;

  const todayTwist = () => { const d = Act.daily(); return d && d.gameId === ID ? d : null; };
  function showMenu() {
    A.setAccent(ACCENT);
    const d = todayTwist();
    $("cm-btn-daily").hidden = !d;
    if (d) $("cm-btn-daily").innerHTML = `Daily twist<small>${esc(d.name)}</small>`;
    const p = A.players.get(A.lastPlayerId());
    const best = p ? Act.scores.bestAny(ID, p.id) : 0;
    $("cm-menu-best").textContent = p && best ? `${p.name}'s best: ${best}` : "";
    A.show("cm-menu");
    drawCast();
  }
  // Chomper being chased across the menu.
  function drawCast() {
    const c = $("cm-cast"), w = 300, h = 64, dpr = Math.min(window.devicePixelRatio || 1, 3);
    c.width = w * dpr; c.height = h * dpr;
    const ctx = c.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    BUNNIES.forEach((b, i) => drawBunny(ctx, 26 + i * 50, 38, 18, b, { dir: "right", t: i * 0.9 }));
    drawChomper(ctx, 246, 34, 23, A.settings.theme === "random" ? "classic" : A.settings.theme, { dir: "right", open: 0.8, t: 0 });
  }
  document.querySelectorAll("[data-cm-back]").forEach(b => b.addEventListener("click", showMenu));
  $("cm-btn-play").addEventListener("click", () => A.whoIsPlaying({ onDone: showLevels, onBack: showMenu, backLabel: "Chalk Chomp" }));
  $("cm-btn-daily").addEventListener("click", () => A.whoIsPlaying({
    onDone: p => startGame({ mode: "daily", level: "medium", player: p, twist: todayTwist() }), onBack: showMenu, backLabel: "Chalk Chomp"
  }));
  $("cm-btn-top").addEventListener("click", () => showTop("easy"));

  function paintMazePick() {
    const mazes = window.CHOMP.MAZES, n = reached(A.session.player), def = mazes[startAt];
    $("cm-maze-name").textContent = def.name;
    $("cm-maze-note").textContent = n < mazes.length ? `${n} of ${mazes.length} unlocked` : `Maze ${startAt + 1} of ${mazes.length}`;
    $("cm-maze-prev").disabled = startAt === 0;
    $("cm-maze-next").disabled = startAt >= n - 1;
    const c = $("cm-maze-pic"), dpr = Math.min(window.devicePixelRatio || 1, 3), cs = 4, m = parseMaze(def);
    c.width = m.w * cs * dpr; c.height = m.h * cs * dpr;
    c.style.width = m.w * cs + "px";
    const ctx = c.getContext("2d");
    ctx.scale(dpr, dpr);
    drawWalls(ctx, m, cs);
  }
  for (const [id, by] of [["cm-maze-prev", -1], ["cm-maze-next", 1]]) $(id).addEventListener("click", () => {
    startAt = Math.max(0, Math.min(reached(A.session.player) - 1, startAt + by));
    paintMazePick();
  });

  function showLevels() {
    const p = A.session.player;
    $("cm-playing-as").innerHTML = `${A.avatarSvg(p)}<span>Playing: <b>${esc(p.name)}</b></span>
      <button class="btn ghost" id="cm-switch">Switch</button>`;
    $("cm-switch").addEventListener("click", () =>
      A.whoIsPlaying({ force: true, onDone: showLevels, onBack: showLevels, backLabel: "Levels" }));
    startAt = Math.min(startAt, reached(p) - 1);
    paintMazePick();
    const box = $("cm-level-list");
    box.innerHTML = "";
    for (const [id, lv] of Object.entries(LEVELS)) {
      const best = Act.scores.best(ID, id, p.id);
      const card = document.createElement("div");
      card.className = "level-card" + (id === "impossible" ? " impossible" : "");
      card.innerHTML = `<button class="level" type="button"><b>${lv.name}</b><small>${lv.desc}</small>
          <span class="best">${p.id ? `Best<br><span>${best}</span>` : ""}</span></button>
        <button class="pad-chip" type="button" aria-pressed="${prefs.pad[id]}">Arrow pad: ${prefs.pad[id] ? "on" : "off"}</button>`;
      card.querySelector(".level").addEventListener("click", () => startGame({ mode: "solo", level: id, player: p, from: startAt }));
      card.querySelector(".pad-chip").addEventListener("click", e => {
        prefs.pad[id] = !prefs.pad[id];
        savePrefs();
        e.currentTarget.setAttribute("aria-pressed", String(prefs.pad[id]));
        e.currentTarget.textContent = `Arrow pad: ${prefs.pad[id] ? "on" : "off"}`;
      });
      box.appendChild(card);
    }
    A.setAccent(ACCENT);
    A.show("cm-levels");
  }

  function showTop(level) {
    $("cm-top-level").querySelectorAll("button").forEach(b => b.setAttribute("aria-checked", String(b.dataset.v === level)));
    const list = level === "daily" ? Act.scores.dailyTop(ID) : Act.scores.top(ID, level);
    const d = todayTwist();
    $("cm-top-list").innerHTML = (level === "daily" ? `<p class="note">${d ? `Today's twist: ${esc(d.name)}` : "Chalk Chomp isn't today's daily twist."}</p>` : "")
      + Act.topListHtml(list, -1);
    A.setAccent(ACCENT);
    A.show("cm-top");
  }
  $("cm-top-level").querySelectorAll("button").forEach(b => b.addEventListener("click", () => showTop(b.dataset.v)));

  /* ---------- Mazes ---------- */
  function parseMaze(def) {
    const rows = def.rows, h = rows.length, w = rows[0].length;
    const m = { def, w, h, wall: [], dots: [], den: [], bigs: 0 };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const ch = rows[y][x], i = y * w + x;
      m.wall[i] = ch === "#" || ch === "D" || ch === "-"; // nobody walks into the den; the bunnies' trips in and out are scripted
      m.dots[i] = ch === "." || ch === "S" ? 1 : ch === "o" ? 2 : 0;
      if (ch === "o") m.bigs++;
      if (ch === "P") m.start = { x, y };
      if (ch === "S") m.snack = { x, y };
      if (ch === "-") m.door = { x, y };
      if (ch === "D") m.den.push({ x, y });
    }
    m.home = { x: m.den.reduce((n, d) => n + d.x, 0) / m.den.length, y: m.den.reduce((n, d) => n + d.y, 0) / m.den.length };
    m.out = { x: m.door.x, y: m.door.y - 1 };
    return m;
  }
  const at = (x, y) => y * R.maze.w + x;
  const wrapX = x => (x + R.maze.w) % R.maze.w;
  function open(x, y, dir) {
    const ny = y + DIRS[dir].y;
    return ny >= 0 && ny < R.maze.h && !R.maze.wall[at(wrapX(x + DIRS[dir].x), ny)];
  }

  /* ---------- Rounds ----------
     R: { mode, level, cfg, player, twist, score, lives, mazeNo (0, 1, 2…), maze, dots, left, total, t,
          phase ("play" | "caught" | "ready" | "clear" | "party" | "won"), phaseT, me, bunnies, power, combo,
          magnet, snack, item, gum, …timers }
     A mover (me or a bunny) is on square x, y, heading dir, and is p (0..1) of the way to the next one. */
  let R = null, lastStart = null;
  const dustFx = Act.dust(60);
  const popups = [], flying = [], confetti = [];

  function startGame({ mode, level, player, twist, from }) {
    lastStart = () => startGame({ mode, level, player, twist, from });
    const cfg = LEVELS[level];
    R = {
      mode, level, cfg, player, twist: twist ? twist.twist : -1, twistName: twist ? twist.name : "",
      score: 0, lives: cfg.lives, mazeNo: from || 0, cleared: 0, themeId: A.resolveTheme(A.settings.theme)
    };
    A.noteThemeUsed(R.themeId);
    A.setAccent(ACCENT);
    $("cm-pad").hidden = !prefs.pad[level];
    scr.show();
    requestAnimationFrame(startMaze);
  }
  function restart() { if (lastStart) lastStart(); }

  function startMaze() {
    const mazes = window.CHOMP.MAZES;
    R.maze = parseMaze(mazes[R.mazeNo % mazes.length]);
    R.dots = R.maze.dots.slice();
    R.total = R.left = R.dots.filter(Boolean).length;
    R.t = 0;
    R.snack = R.item = R.gum = null;
    R.nextSnack = 12 + Math.random() * 6;
    // One or two fun items per maze, each turning up once this many dots are eaten.
    R.itemAt = [0.2 + Math.random() * 0.2];
    if (Math.random() < 0.6) R.itemAt.push(0.55 + Math.random() * 0.2);
    R.itemKind = Math.random() < 0.5 ? "gum" : "magnet";
    R.regrown = 0; R.nextRegrow = 4;
    confetti.length = popups.length = flying.length = 0;
    dustFx.clear();
    resetMovers();
    setPhase("play");
    fitMaze();
    updateHud();
    scr.start(update, render);
    scr.message(R.maze.def.name, 2000);
  }

  // Everyone back to their starting places (a new maze, or after losing a life). Dots stay eaten.
  function resetMovers() {
    const m = R.maze;
    R.me = { x: m.start.x, y: m.start.y, dir: "left", p: 0, moving: false, want: null, wantT: 0, held: null, offX: 0, offY: 0, chew: 0 };
    const slots = [0, -1, 1, 0.4];
    R.bunnies = BUNNIES.slice(0, R.cfg.count).map((b, i) => ({
      b, state: "den", wait: 0.8 + i * R.cfg.gap, fx: m.home.x + slots[i], fy: m.home.y,
      x: 0, y: 0, dir: "up", p: 0, pale: false, stuck: 0
    }));
    R.power = 0; R.powerMax = 1; R.combo = 0; R.magnet = 0;
    R.resting = false; R.moodT = R.cfg.chase;
  }
  function setPhase(phase) { R.phase = phase; R.phaseT = 0; }

  function bunnySpeed(e) {
    const loops = Math.floor(R.mazeNo / window.CHOMP.MAZES.length);
    const v = Math.min(R.cfg.bunny * Math.pow(FASTER, loops), R.cfg.chomp * 1.1);
    return e.pale ? v * 0.55 : v;
  }

  /* ---------- Input ---------- */
  function steer(dir) {
    if (!R || !R.me || !scr.running) return;
    R.me.want = dir;
    R.me.wantT = WANT_TIME;
  }
  Act.swipes(scr.canvas, { threshold: 18, onSwipe: dir => steer(dir) });
  const pad = $("cm-pad");
  pad.addEventListener("pointerdown", e => {
    const b = e.target.closest("[data-dir]");
    if (!b || !R || !R.me) return;
    e.preventDefault();
    R.me.held = b.dataset.dir;
    steer(b.dataset.dir);
  });
  for (const type of ["pointerup", "pointercancel"]) document.addEventListener(type, () => { if (R && R.me) R.me.held = null; });
  const KEYS = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", w: "up", s: "down", a: "left", d: "right", W: "up", S: "down", A: "left", D: "right" };
  document.addEventListener("keydown", e => {
    if (A.currentScreen !== "cm-play" || !R || !R.me || A.dialogOpen()) return;
    if (e.key === " " && !e.target.closest("button")) { e.preventDefault(); if (scr.running) scr.pause(); else if (scr.active) scr.resume(); return; }
    if (!KEYS[e.key]) return;
    e.preventDefault();
    R.me.held = KEYS[e.key];
    if (!e.repeat) steer(KEYS[e.key]);
  });
  document.addEventListener("keyup", e => { if (R && R.me && KEYS[e.key] === R.me.held) R.me.held = null; });

  /* ---------- Moving ---------- */
  const place = e => (e.state && e.state !== "roam" ? { x: e.fx, y: e.fy } : { x: e.x + DIRS[e.dir].x * e.p, y: e.y + DIRS[e.dir].y * e.p });
  function gap(a, b) { // distance between two places, going through the tunnel if that's shorter
    let dx = Math.abs(a.x - b.x);
    dx = Math.min(dx, R.maze.w - dx);
    return Math.hypot(dx, a.y - b.y);
  }
  function turnBack(e) { // about-face, even between squares
    if (e.p > 0) { e.x = wrapX(e.x + DIRS[e.dir].x); e.y += DIRS[e.dir].y; e.p = 1 - e.p; }
    e.dir = FLIP[e.dir];
  }

  function moveMe(dt) {
    const me = R.me;
    if (me.held) { me.want = me.held; me.wantT = WANT_TIME; }
    else if (me.want && (me.wantT -= dt) <= 0) me.want = null;
    const k = Math.exp(-dt * 18);
    me.offX *= k; me.offY *= k;
    if (me.want && me.p > 0) {
      if (me.want === FLIP[me.dir]) { turnBack(me); me.want = null; }
      else if (me.want !== me.dir && me.p < LATE_TURN && open(me.x, me.y, me.want)) {
        // Just past the corner: take it anyway, gliding across the small gap.
        me.offX += DIRS[me.dir].x * me.p; me.offY += DIRS[me.dir].y * me.p;
        me.p = 0; me.dir = me.want; me.want = null;
      }
    }
    let go = R.cfg.chomp * dt;
    me.moving = false;
    while (go > 0) {
      if (me.p === 0) {
        if (me.want && open(me.x, me.y, me.want)) { me.dir = me.want; me.want = null; }
        if (!open(me.x, me.y, me.dir)) break;
      }
      me.moving = true;
      const step = Math.min(go, 1 - me.p);
      me.p += step; go -= step;
      if (me.p >= 1 - 1e-9) {
        me.x = wrapX(me.x + DIRS[me.dir].x); me.y += DIRS[me.dir].y; me.p = 0;
        eatHere();
        if (R.phase !== "play") return;
      }
    }
    if (me.moving) me.chew += dt;
  }

  const middle = e => (e.p > 0.5 ? { x: wrapX(e.x + DIRS[e.dir].x), y: e.y + DIRS[e.dir].y } : { x: e.x, y: e.y });

  // Each bunny's habit: the square it's heading for (null = wherever it fancies).
  function goal(e) {
    const m = R.maze, me = middle(R.me);
    const corner = { x: e.b.corner[0] ? m.w - 2 : 1, y: e.b.corner[1] ? m.h - 2 : 1 };
    if (e.b.habit === "wander") return null;
    if (R.resting) return corner;
    if (e.b.habit === "ahead") return { x: me.x + DIRS[R.me.dir].x * 4, y: me.y + DIRS[R.me.dir].y * 4 };
    if (e.b.habit === "shy") return gap(e, me) > 5 ? me : corner;
    return me;
  }
  function pickWay(e) {
    let ways = DIR_NAMES.filter(d => d !== FLIP[e.dir] && open(e.x, e.y, d));
    if (!ways.length) return FLIP[e.dir];
    if (ways.length === 1) return ways[0];
    const far = (d, to) => gap({ x: wrapX(e.x + DIRS[d].x), y: e.y + DIRS[d].y }, to);
    if (e.pale) {
      if (Math.random() < 0.25) return A.pick(ways);
      const me = middle(R.me);
      return ways.reduce((a, b) => (far(b, me) > far(a, me) ? b : a));
    }
    const to = goal(e);
    if (!to || Math.random() < R.cfg.oops) return A.pick(ways);
    return ways.reduce((a, b) => (far(b, to) < far(a, to) ? b : a));
  }

  function moveBunny(e, dt) {
    const m = R.maze;
    const toward = (x, y, v) => { // straight-line trips: in and out of the den
      const dx = x - e.fx, dy = y - e.fy, d = Math.hypot(dx, dy), s = v * dt;
      if (d <= s) { e.fx = x; e.fy = y; return true; }
      e.fx += dx / d * s; e.fy += dy / d * s;
      return false;
    };
    if (e.state === "den") {
      if ((e.wait -= dt) <= 0) e.state = "leave";
    } else if (e.state === "leave") {
      if (e.fx !== m.door.x) toward(m.door.x, m.home.y, 2.5);
      else if (toward(m.out.x, m.out.y, 2.5)) {
        Object.assign(e, { state: "roam", x: m.out.x, y: m.out.y, p: 0, dir: "up", stuck: 0 });
        e.dir = A.pick(["left", "right"].filter(d => open(e.x, e.y, d)));
      }
    } else if (e.state === "puff") { // gobbled: a puff of dust drifting home over the walls
      if (Math.random() < 0.4) puffAt(e.fx, e.fy, e.b.color, 1);
      if (toward(m.home.x, m.home.y, 7)) { e.state = "den"; e.wait = R.level === "easy" ? 4 : 2; }
    } else {
      if (e.stuck > 0) { e.stuck -= dt; return; }
      let go = bunnySpeed(e) * dt;
      while (go > 0) {
        if (e.p === 0) e.dir = pickWay(e);
        const step = Math.min(go, 1 - e.p);
        e.p += step; go -= step;
        if (e.p >= 1 - 1e-9) { e.x = wrapX(e.x + DIRS[e.dir].x); e.y += DIRS[e.dir].y; e.p = 0; }
      }
      if (R.gum && gap(place(e), R.gum) < 0.5) {
        popup(R.gum.x, R.gum.y, "Stuck!");
        puffAt(R.gum.x, R.gum.y, "#ff9ccf", 6);
        e.stuck = STUCK_TIME;
        R.gum = null;
      }
    }
  }

  /* ---------- Eating ---------- */
  function popup(x, y, text) { popups.push({ x, y, text, age: 0 }); }
  const puffAt = (x, y, color, n) => dustFx.emit(R.ox + (x + 0.5) * R.cell, R.oy + (y + 0.5) * R.cell, color, n);

  function eatDot(x, y) {
    const i = at(x, y), kind = R.dots[i];
    if (!kind) return 0;
    R.dots[i] = 0;
    R.left--;
    R.score += kind === 2 ? 50 : 10;
    return kind;
  }
  function eatHere() {
    const me = R.me;
    if (eatDot(me.x, me.y) === 2) startPower();
    if (R.snack && R.snack.x === me.x && R.snack.y === me.y) {
      R.score += R.snack.points;
      popup(me.x, me.y, `+${R.snack.points}`);
      puffAt(me.x, me.y, "#f3d36b", 8);
      R.snack = null;
      A.sfx.right();
    }
    if (R.item && R.item.x === me.x && R.item.y === me.y) {
      if (R.item.kind === "gum") { R.gum = { x: me.x, y: me.y, until: R.t + GUM_LIFE }; popup(me.x, me.y, "Bubble gum!"); }
      else { R.magnet = MAGNET_TIME; popup(me.x, me.y, "Magnet!"); }
      R.item = null;
      A.sfx.right();
    }
    if (R.left <= 0) clearMaze();
  }
  function startPower() {
    R.power = R.powerMax = R.cfg.power;
    R.combo = 0;
    for (const e of R.bunnies) if (e.state === "roam") { if (!e.pale) turnBack(e); e.pale = true; }
    A.sfx.right();
  }
  const giant = () => R.twist === GIANT && R.power > 0;

  function meetBunnies() {
    const me = place(R.me);
    for (const e of R.bunnies) {
      if (e.state !== "roam") continue;
      const d = gap(me, place(e));
      if (e.pale || giant()) {
        if (d > (giant() ? 1.4 : 0.8)) continue;
        const points = GOBBLE[Math.min(R.combo++, GOBBLE.length - 1)], p = place(e);
        R.score += points;
        popup(p.x, p.y, `+${points}`);
        puffAt(p.x, p.y, e.b.color, 14);
        Object.assign(e, { state: "puff", fx: p.x, fy: p.y, pale: false, stuck: 0 });
        A.sfx.right();
      } else if (d < R.cfg.touch && e.stuck <= 0) { // a bunny stuck in gum can't catch anyone
        caught();
        return;
      }
    }
  }
  function caught() {
    A.buzz();
    A.sfx.lose();
    R.lives--;
    const p = place(R.me);
    puffAt(p.x, p.y, CHALK, 16);
    setPhase("caught");
    scr.message(R.twist === SWAP ? "Chomped!" : "Gotcha!", 1100);
  }

  function pullDots() {
    const me = middle(R.me), m = R.maze;
    for (let dy = -MAGNET_REACH; dy <= MAGNET_REACH; dy++) for (let dx = -MAGNET_REACH; dx <= MAGNET_REACH; dx++) {
      const x = me.x + dx, y = me.y + dy;
      if (x < 0 || y < 0 || x >= m.w || y >= m.h || R.dots[at(x, y)] !== 1) continue;
      eatDot(x, y);
      flying.push({ x, y, age: 0 });
    }
    if (R.left <= 0) clearMaze();
  }

  /* ---------- Snacks, items and the regrowing twist ---------- */
  function pickSnack() {
    let r = Math.random() * SNACKS.reduce((n, s) => n + s[2], 0);
    return SNACKS.find(s => (r -= s[2]) < 0) || SNACKS[0];
  }
  function freeSquare(ok) {
    const m = R.maze, me = middle(R.me), list = [];
    for (let y = 0; y < m.h; y++) for (let x = 1; x < m.w - 1; x++) {
      if (m.wall[at(x, y)] || gap({ x, y }, me) < 4 || (x === m.snack.x && y === m.snack.y)) continue;
      if (ok(x, y)) list.push({ x, y });
    }
    return list.length ? A.pick(list) : null;
  }
  function spawnThings() {
    if (R.snack && R.t > R.snack.until) R.snack = null;
    if (!R.snack && R.t > R.nextSnack) {
      const [type, points] = pickSnack();
      R.snack = { type, points, x: R.maze.snack.x, y: R.maze.snack.y, until: R.t + SNACK_LIFE };
      R.nextSnack = R.t + SNACK_LIFE + 14 + Math.random() * 10;
    }
    if (R.item && R.t > R.item.until) R.item = null;
    if (R.gum && R.t > R.gum.until) R.gum = null;
    if (!R.item && !R.gum && R.magnet <= 0 && R.itemAt.length && 1 - R.left / R.total >= R.itemAt[0]) {
      const c = freeSquare((x, y) => !R.dots[at(x, y)]);
      if (c) {
        R.itemAt.shift();
        R.item = { kind: R.itemKind, x: c.x, y: c.y, until: R.t + ITEM_LIFE };
        R.itemKind = R.itemKind === "gum" ? "magnet" : "gum";
      }
    }
    // The dots grow back, but not forever: it stops near the end, so the maze can always be finished.
    if (R.twist === REGROW && R.t > R.nextRegrow) {
      R.nextRegrow = R.t + 1.6;
      const c = R.left > 12 && R.regrown < 60 && freeSquare((x, y) => !R.dots[at(x, y)] && R.maze.dots[at(x, y)] === 1);
      if (c) { R.dots[at(c.x, c.y)] = 1; R.left++; R.regrown++; puffAt(c.x, c.y, "#b8e986", 4); }
    }
  }

  /* ---------- Update ---------- */
  function update(dt) {
    R.phaseT += dt;
    if (R.phase === "play") play(dt);
    else if (R.phase === "caught" && R.phaseT > 1.3) {
      if (R.lives <= 0) { endRound("Game over!"); return; }
      resetMovers();
      R.snack = R.item = R.gum = null;
      setPhase("ready");
      scr.message("Ready?", 1100);
    } else if (R.phase === "ready" && R.phaseT > 1.2) setPhase("play");
    else if (R.phase === "clear" && R.phaseT > 1.7) { nextMaze(); return; }
    else if (R.phase === "party") {
      if (R.phaseT < 2.2 && confetti.length < 160) throwConfetti(3);
      if (R.phaseT > 2.8) { setPhase("won"); showWin(); }
    }
    dustFx.update(dt);
    for (const list of [popups, flying]) for (let i = list.length - 1; i >= 0; i--) {
      list[i].age += dt;
      if (list[i].age > (list === popups ? 1 : 0.18)) list.splice(i, 1);
    }
    for (let i = confetti.length - 1; i >= 0; i--) {
      const c = confetti[i];
      c.vy += 260 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.a += c.spin * dt;
      if (c.y > scr.size.h + 20) confetti.splice(i, 1);
    }
    updateHud();
  }

  function play(dt) {
    R.t += dt;
    moveMe(dt);
    if (R.phase !== "play") return;
    if (R.magnet > 0) { R.magnet -= dt; pullDots(); if (R.phase !== "play") return; }
    meetBunnies();
    if (R.phase !== "play") return;
    if ((R.moodT -= dt) <= 0) { R.resting = !R.resting; R.moodT = R.resting ? R.cfg.rest : R.cfg.chase; }
    for (const e of R.bunnies) moveBunny(e, dt);
    meetBunnies();
    if (R.phase !== "play") return;
    if (R.power > 0 && (R.power -= dt) <= 0) { R.power = 0; for (const e of R.bunnies) e.pale = false; }
    spawnThings();
  }

  /* ---------- Finishing a maze, winning, losing ---------- */
  function clearMaze() {
    const n = window.CHOMP.MAZES.length;
    R.snack = R.item = R.gum = null;
    R.magnet = 0;
    R.cleared++;
    unlock(R.player, R.mazeNo + 2);
    // Every second maze gives back a lost life.
    const heal = R.cleared % 2 === 0 && R.lives < R.cfg.lives;
    if (heal) R.lives++;
    A.sfx.win();
    if (R.mazeNo % n === n - 1) { setPhase("party"); scr.burst("You win!"); }
    else { setPhase("clear"); scr.message(heal ? "All gone! +♥" : "All gone!", 1500); }
  }
  function nextMaze() { R.mazeNo++; startMaze(); }
  function throwConfetti(n) {
    const colors = BUNNIES.map(b => b.color).concat("#b8e986", CHALK);
    for (let i = 0; i < n; i++) confetti.push({
      x: Math.random() * scr.size.w, y: -10, vx: (Math.random() - 0.5) * 80, vy: 40 + Math.random() * 90,
      a: Math.random() * 6, spin: (Math.random() - 0.5) * 10, color: A.pick(colors)
    });
  }
  function showWin() {
    const loops = Math.round((R.mazeNo + 1) / window.CHOMP.MAZES.length);
    scr.showPanel({
      html: `<h2>${loops > 1 ? "You did it again!" : "You win!"}</h2>
        <p>That was the last maze, and every dot is gobbled up.</p>
        <p class="big-score">${R.score}</p>
        <p class="note">Keep going from the first maze for a bigger score. The ${R.twist === SWAP ? "Chompers" : "Dust Bunnies"} get a little faster each time around.</p>`,
      buttons: [{ label: "Keep chomping", cls: "big", run: nextMaze }, { label: "Stop here", cls: "ghost", run: () => endRound("Well chomped!") }]
    });
  }

  function endRound(title) {
    scr.stop();
    scr.hidePanel();
    const daily = R.mode === "daily", round = R;
    const res = Act.scores.submit(ID, R.level, R.player, R.score, { daily });
    if (res.newBest) { scr.burst("New best!"); A.sfx.win(); }
    const list = daily ? Act.scores.dailyTop(ID) : Act.scores.top(ID, R.level);
    const bestLine = R.player.id && !daily ? `<p class="note">Your best on ${LEVELS[R.level].name}: <b>${res.best}</b></p>` : "";
    setTimeout(() => {
      if (A.currentScreen !== "cm-play" || R !== round) return;
      scr.showPanel({
        html: `<h2>${title}</h2>
          ${daily ? `<p class="note">Daily twist: ${esc(R.twistName)}</p>` : ""}
          <p class="big-score">${R.score}</p>${bestLine}
          <h3 class="label">${daily ? "Today's top 5" : `Top 5 on ${LEVELS[R.level].name}`}</h3>
          ${Act.topListHtml(list, res.rank)}`,
        buttons: [{ label: "Play again", cls: "big", run: () => restart() }, { label: "Menu", cls: "ghost", run: () => (daily ? showMenu() : showLevels()) }]
      });
    }, res.newBest ? 900 : 300);
  }

  let hudText = "";
  function updateHud() {
    const n = Math.max(0, R.lives);
    const html = `<b>${R.score}</b><span class="lives" aria-label="${n} lives">${"♥".repeat(n)}<span class="gone">${"♥".repeat(R.cfg.lives - n)}</span></span>`
      + (R.mode === "daily" ? `<span class="twist">${esc(R.twistName)}</span>` : `<span class="maze">Maze ${R.mazeNo + 1}</span>`);
    if (html !== hudText) { scr.hud.innerHTML = html; hudText = html; }
  }

  /* ---------- Drawing the maze ----------
     The walls never change, so they're drawn once onto their own canvas for each maze and screen size. */
  let wallArt = null;
  const FONT = px => `${px}px "Gochi Hand", "Comic Sans MS", cursive`;
  function fitMaze() {
    if (!R || !R.maze || !scr.size.w) return;
    const { w, h, dpr } = scr.size, m = R.maze;
    // Only the inner half of the border wall is shown, which makes everything a little bigger on small phones.
    R.cell = Math.floor(Math.min((w - 2) / (m.w - 1), (h - 2) / (m.h - 1)) * 4) / 4;
    R.ox = Math.round((w - R.cell * m.w) / 2);
    R.oy = Math.round((h - R.cell * m.h) / 2);
    wallArt = document.createElement("canvas");
    wallArt.width = Math.ceil(R.cell * m.w * dpr);
    wallArt.height = Math.ceil(R.cell * m.h * dpr);
    const ctx = wallArt.getContext("2d");
    ctx.scale(dpr, dpr);
    drawWalls(ctx, m, R.cell);
  }
  function drawWalls(ctx, m, cs) {
    const isWall = (x, y) => x >= 0 && y >= 0 && x < m.w && y < m.h && m.def.rows[y][x] === "#";
    const at = (x, y) => y * m.w + x;
    // Group touching wall squares, so each block gets its own color.
    const group = new Map(), groups = [];
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
      if (!isWall(x, y) || group.has(at(x, y))) continue;
      const cells = [], todo = [{ x, y }];
      group.set(at(x, y), groups.length);
      while (todo.length) {
        const c = todo.pop();
        cells.push(c);
        for (const d of DIR_NAMES) {
          const nx = c.x + DIRS[d].x, ny = c.y + DIRS[d].y;
          if (isWall(nx, ny) && !group.has(at(nx, ny))) { group.set(at(nx, ny), groups.length); todo.push({ x: nx, y: ny }); }
        }
      }
      groups.push(cells);
    }
    const { tints, deco } = m.def;
    ctx.lineCap = ctx.lineJoin = "round";
    // One pass draws a block's shape at a given thickness: thick in chalk, then thinner in the fill color.
    const shape = (cells, width, color) => {
      ctx.strokeStyle = ctx.fillStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      for (const c of cells) {
        const X = (c.x + 0.5) * cs, Y = (c.y + 0.5) * cs;
        ctx.moveTo(X, Y); ctx.lineTo(X + 0.01, Y);
        if (isWall(c.x + 1, c.y)) { ctx.moveTo(X, Y); ctx.lineTo(X + cs, Y); }
        if (isWall(c.x, c.y + 1)) { ctx.moveTo(X, Y); ctx.lineTo(X, Y + cs); }
      }
      ctx.stroke();
      for (const c of cells) if (isWall(c.x + 1, c.y) && isWall(c.x, c.y + 1) && isWall(c.x + 1, c.y + 1)) ctx.fillRect((c.x + 0.5) * cs, (c.y + 0.5) * cs, cs, cs);
    };
    const thick = cs * 0.72, line = Math.max(cs < 8 ? 0.7 : 1.5, cs * 0.09);
    groups.forEach((cells, i) => {
      const edge = cells.some(c => c.x === 0 || c.y === 0);
      shape(cells, thick, m.def.line);
      shape(cells, thick - line * 2, edge ? m.def.edge || BOARD : tints[i % tints.length]);
    });
    // A small doodle here and there on the walls, to suit the place.
    ctx.lineWidth = Math.max(0.5, cs * 0.06);
    ctx.strokeStyle = ctx.fillStyle = deco === "leaf" ? "rgba(184,233,134,.45)" : "rgba(242,240,230,.32)";
    for (const cells of groups) for (const c of cells) {
      if (c.x === 0 || c.y === 0 || c.x === m.w - 1 || c.y === m.h - 1) continue;
      const X = (c.x + 0.5) * cs, Y = (c.y + 0.5) * cs, k = (c.x * 7 + c.y * 13) % 5, u = cs * 0.1;
      if (deco === "shine" ? cells[0] !== c : k > 2) continue;
      ctx.beginPath();
      if (deco === "shine") { ctx.moveTo(X - u, Y - u); ctx.lineTo(X + 3 * u, Y - u); }
      else if (deco === "leaf") ctx.arc(X + (k - 1) * u, Y + u / 2, u * 1.2, Math.PI, Math.PI * 1.9);
      else if (deco === "crumb") for (const [a, b] of [[-1, -0.6], [1, 0.4], [-0.3, 1]]) { ctx.moveTo(X + (a + 0.35) * u, Y + b * u); ctx.arc(X + a * u, Y + b * u, u * 0.35, 0, Math.PI * 2); }
      else if (deco === "wave") { ctx.moveTo(X - 2 * u, Y); ctx.quadraticCurveTo(X - u, Y - 1.6 * u, X, Y); ctx.quadraticCurveTo(X + u, Y + 1.6 * u, X + 2 * u, Y); }
      else if (deco === "plank") { ctx.moveTo(X - 2 * u, Y - u); ctx.lineTo(X + u, Y - u); ctx.moveTo(X - u, Y + u); ctx.lineTo(X + 2 * u, Y + u); }
      else if (deco === "swirl") { ctx.arc(X, Y, u * 1.7, 0, Math.PI * 1.4); ctx.moveTo(X + u * 0.7, Y); ctx.arc(X, Y, u * 0.7, 0, Math.PI * 1.4); }
      else if (deco === "web") for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3; ctx.moveTo(X - Math.cos(a) * 2 * u, Y - Math.sin(a) * 2 * u); ctx.lineTo(X + Math.cos(a) * 2 * u, Y + Math.sin(a) * 2 * u); }
      else if (deco === "star") for (const [a, b] of [[1, 0], [0, 1]]) { ctx.moveTo(X - a * 1.6 * u, Y - b * 1.6 * u); ctx.lineTo(X + a * 1.6 * u, Y + b * 1.6 * u); }
      if (deco === "crumb") ctx.fill(); else ctx.stroke();
    }
    // The den's door.
    ctx.strokeStyle = "#ffa8d8";
    ctx.lineWidth = Math.max(cs < 8 ? 1 : 2, cs * 0.14);
    ctx.setLineDash([cs * 0.16, cs * 0.24]);
    ctx.beginPath(); ctx.moveTo((m.door.x - 0.05) * cs, (m.door.y + 0.5) * cs); ctx.lineTo((m.door.x + 1.05) * cs, (m.door.y + 0.5) * cs); ctx.stroke();
  }

  /* ---------- Drawing a frame ---------- */
  function render() {
    const ctx = scr.ctx, { w, h } = scr.size;
    if (!R || !R.maze || !wallArt) return;
    const m = R.maze, cs = R.cell, me = R.me;
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.translate(R.ox, R.oy);
    ctx.beginPath(); ctx.rect(cs / 2, cs / 2, (m.w - 1) * cs, (m.h - 1) * cs); ctx.clip(); // tunnel trips slide out of view
    if ((R.phase === "clear" || R.phase === "party") && Math.floor(R.phaseT * 5) % 2) ctx.globalAlpha = 0.5; // the maze flashes when it's cleared
    ctx.drawImage(wallArt, 0, 0, wallArt.width / scr.size.dpr, wallArt.height / scr.size.dpr);
    ctx.globalAlpha = 1;
    const mid = v => (v + 0.5) * cs;

    // Dots: small ones in one go, big ones pulsing.
    ctx.fillStyle = CHALK;
    ctx.beginPath();
    for (let i = 0; i < R.dots.length; i++) if (R.dots[i] === 1) {
      const x = mid(i % m.w), y = mid(Math.floor(i / m.w));
      ctx.moveTo(x + cs * 0.11, y); ctx.arc(x, y, cs * 0.11, 0, Math.PI * 2);
    }
    ctx.fill();
    const bigDots = () => {
      ctx.fillStyle = "#f3d36b";
      for (let i = 0; i < R.dots.length; i++) if (R.dots[i] === 2) {
        ctx.beginPath(); ctx.arc(mid(i % m.w), mid(Math.floor(i / m.w)), cs * (0.3 + 0.05 * Math.sin(R.t * 5)), 0, Math.PI * 2); ctx.fill();
      }
    };
    bigDots();

    if (R.gum) drawGum(ctx, mid(R.gum.x), mid(R.gum.y), cs * 0.42);
    const fading = o => o.until - R.t < 2.5 && Math.floor(R.t * 7) % 2;
    if (R.snack) { ctx.globalAlpha = fading(R.snack) ? 0.35 : 1; drawSnack(ctx, R.snack.type, mid(R.snack.x), mid(R.snack.y), cs * 0.58); }
    if (R.item) {
      ctx.globalAlpha = fading(R.item) ? 0.35 : 1;
      const x = mid(R.item.x), y = mid(R.item.y) + Math.sin(R.t * 4) * cs * 0.06;
      if (R.item.kind === "gum") drawGumBall(ctx, x, y, cs * 0.55); else drawMagnet(ctx, x, y, cs * 0.55);
    }
    ctx.globalAlpha = 1;

    const p = place(me);
    p.x += me.offX; p.y += me.offY;
    const px = mid(p.x), py = mid(p.y);
    for (const f of flying) { // dots on their way to the magnet
      const k = Math.min(1, f.age / 0.18);
      ctx.fillStyle = CHALK;
      ctx.beginPath(); ctx.arc(mid(f.x) + (px - mid(f.x)) * k, mid(f.y) + (py - mid(f.y)) * k, cs * 0.11, 0, Math.PI * 2); ctx.fill();
    }

    // Anything partway through the tunnel shows at both ends.
    const twice = (x, draw) => { draw(mid(x)); if (x < 0) draw(mid(x + m.w)); else if (x > m.w - 1) draw(mid(x - m.w)); };
    const swap = R.twist === SWAP;
    const ending = R.power < Math.min(2.2, R.powerMax * 0.4) && Math.floor(R.power * 6) % 2 === 1;
    const chaser = (e, x, y, eyesOnly) => {
      const o = { dir: e.dir, t: R.t + e.wait, pale: e.pale && !ending, scared: e.pale, eyesOnly, stuck: e.stuck > 0 };
      if (swap) drawChomper(ctx, x, y, cs * 0.6, "classic", Object.assign(o, { color: e.b.color, open: 0.5 + 0.5 * Math.sin(R.t * 9 + x) }));
      else drawBunny(ctx, x, y, cs * 0.6, e.b, o);
    };
    const hide = R.phase === "clear" || R.phase === "party" || R.phase === "won";
    if (!hide) for (const e of R.bunnies) {
      const q = place(e);
      if (e.state === "puff") { drawPuff(ctx, mid(q.x), mid(q.y), cs * 0.45, e.b.color); continue; }
      twice(q.x, x => chaser(e, x, mid(q.y)));
      if (e.stuck > 0) drawGum(ctx, mid(q.x), mid(q.y) + cs * 0.35, cs * 0.45);
    }

    // Chomper (or, in the swapped twist, the bunny being chased).
    const size = cs * (giant() ? 1.25 : 0.66);
    let shrink = 1, spin = 0;
    if (R.phase === "caught") { shrink = Math.max(0, 1 - R.phaseT / 0.9); spin = R.phaseT * 9; }
    if (shrink > 0) twice(p.x, x => {
      ctx.save();
      ctx.translate(x, py); ctx.rotate(spin); ctx.scale(shrink, shrink);
      const o = { dir: me.dir, t: R.t, open: me.moving && R.phase === "play" ? 0.5 + 0.5 * Math.sin(me.chew * 16) : 0.35 };
      if (swap) drawBunny(ctx, 0, 0, size, { color: CHALK, ears: "tall" }, o);
      else drawChomper(ctx, 0, 0, size, R.themeId, o);
      ctx.restore();
    });
    if (R.phase === "play") {
      if (R.power > 0) ring(ctx, px, py, size + cs * 0.2, R.power / R.powerMax, "#f3d36b");
      if (R.magnet > 0) ring(ctx, px, py, cs * (MAGNET_REACH + 0.5), R.magnet / MAGNET_TIME, "rgba(255,143,122,.7)");
    }

    if (R.twist === DARK && !hide) {
      // Dark except around Chomper. The bunnies' eyes and the big dots still glow.
      const light = cs * (R.power > 0 ? 5.5 : 3.4), g = ctx.createRadialGradient(px, py, light * 0.55, px, py, light);
      g.addColorStop(0, "rgba(12,20,15,0)"); g.addColorStop(1, "rgba(12,20,15,.97)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, m.w * cs, m.h * cs);
      bigDots();
      for (const e of R.bunnies) if (e.state !== "puff") { const q = place(e); twice(q.x, x => chaser(e, x, mid(q.y), true)); }
    }
    ctx.restore();

    dustFx.draw(ctx);
    ctx.textAlign = "center";
    ctx.font = FONT(Math.round(Math.max(18, cs * 0.95)));
    for (const o of popups) {
      ctx.globalAlpha = 1 - o.age;
      const half = ctx.measureText(o.text).width / 2 + 4;
      const x = Math.max(half, Math.min(w - half, R.ox + mid(o.x))), y = R.oy + mid(o.y) - cs * 0.5 - o.age * 26;
      ctx.lineWidth = 4; ctx.lineJoin = "round"; ctx.strokeStyle = INK; ctx.strokeText(o.text, x, y);
      ctx.fillStyle = "#f3d36b"; ctx.fillText(o.text, x, y);
    }
    ctx.globalAlpha = 1;
    for (const c of confetti) {
      ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.a); ctx.fillStyle = c.color; ctx.fillRect(-5, -3, 10, 6); ctx.restore();
    }
  }

  function ring(ctx, x, y, r, share, color) { // a chalk ring that runs out like a timer
    ctx.strokeStyle = color; ctx.lineWidth = 2.5; ctx.lineCap = "round";
    ctx.beginPath(); ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, share)); ctx.stroke();
  }

  /* ---------- Characters (x, y: middle; r: body radius) ---------- */
  const circle = (ctx, x, y, r, color) => { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); };

  // Chomper always faces out of the board, with its eyes and big goofy teeth leaning the way it's going.
  const BALLOON = ["#f29a9a", "#f3d36b", "#9fd3e8", "#b8e986", "#d7b4f3"];
  function drawChomper(ctx, x, y, r, theme, o) {
    const d = DIRS[o.dir], fx = d.x * r * 0.22, fy = d.y * r * 0.16;
    ctx.save();
    ctx.translate(x, y);
    if (o.scared) ctx.translate(Math.sin(o.t * 22) * r * 0.08, 0);
    ctx.lineCap = ctx.lineJoin = "round";
    ctx.lineWidth = Math.max(1.5, r * 0.13);
    const line = (color, ...pts) => { ctx.strokeStyle = color; ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]); ctx.stroke(); };
    const eyeY = -r * 0.34 + fy;
    if (!o.eyesOnly) {
      let body = o.pale ? "#dfe5dc" : o.color;
      // Behind the body.
      if (theme === "balloons") { line(CHALK, 0, r * 0.95, r * 0.12, r * 1.2, -r * 0.05, r * 1.4); body = body || BALLOON[0]; }
      else if (theme === "rocket") {
        const f = 1 + 0.25 * Math.sin(o.t * 30);
        ctx.fillStyle = "#ff8a65"; ctx.beginPath(); ctx.moveTo(-r * 0.4, r * 0.8); ctx.lineTo(0, r * (1.05 + 0.35 * f)); ctx.lineTo(r * 0.4, r * 0.8); ctx.fill();
        ctx.fillStyle = "#ff8a65"; ctx.beginPath(); ctx.moveTo(-r * 0.75, r * 0.2); ctx.lineTo(-r * 1.25, r * 0.95); ctx.lineTo(-r * 0.4, r * 0.85); ctx.moveTo(r * 0.75, r * 0.2); ctx.lineTo(r * 1.25, r * 0.95); ctx.lineTo(r * 0.4, r * 0.85); ctx.fill();
        ctx.beginPath(); ctx.moveTo(-r * 0.55, -r * 0.75); ctx.lineTo(0, -r * 1.45); ctx.lineTo(r * 0.55, -r * 0.75); ctx.fill();
        body = body || "#d5dde3";
      } else if (theme === "pumpkin") { line("#7fb35a", 0, -r * 0.8, r * 0.12, -r * 1.25); body = body || "#f5a142"; }
      else if (theme === "monster") { line("#7fb35a", -r * 0.55, -r * 0.7, -r * 0.8, -r * 1.2); line("#7fb35a", r * 0.55, -r * 0.7, r * 0.8, -r * 1.2); body = body || "#b8e986"; }
      else if (theme === "snowman") {
        ctx.fillStyle = "#5b6f8c"; ctx.fillRect(-r * 0.5, -r * 1.4, r, r * 0.6); ctx.fillRect(-r * 0.8, -r * 0.92, r * 1.6, r * 0.18);
        body = body || CHALK;
      } else { // classic: a purple chalk monster with a tuft of hair
        body = body || "#c79bff";
        line(body, -r * 0.25, -r * 0.85, -r * 0.4, -r * 1.25); line(body, 0, -r * 0.9, 0, -r * 1.35); line(body, r * 0.25, -r * 0.85, r * 0.4, -r * 1.25);
      }
      // Stubby feet, then the body.
      if (theme !== "rocket" && theme !== "balloons") {
        const step = Math.sin(o.t * 16) * r * 0.1;
        ctx.fillStyle = body;
        for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(s * r * 0.42, r * 0.92 + s * step, r * 0.3, r * 0.18, 0, 0, Math.PI * 2); ctx.fill(); }
      }
      circle(ctx, 0, 0, r, body);
      if (theme === "pumpkin") { ctx.strokeStyle = "rgba(160,80,20,.5)"; for (const k of [0.4, 0.78]) { ctx.beginPath(); ctx.ellipse(0, 0, r * k, r * 0.97, 0, 0, Math.PI * 2); ctx.stroke(); } }
      if (theme === "balloons") circle(ctx, -r * 0.5, -r * 0.6, r * 0.14, "rgba(255,255,255,.6)");
      // Mouth and teeth.
      const mw = r * 0.68, mh = r * (0.14 + 0.42 * o.open), my = r * 0.2 + fy;
      ctx.fillStyle = INK;
      ctx.beginPath(); ctx.ellipse(fx, my + mh * 0.5, mw, mh * 0.5 + r * 0.1, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#fffdf4";
      ctx.strokeStyle = "rgba(38,61,48,.5)"; ctx.lineWidth = Math.max(0.8, r * 0.05);
      const tw = r * 0.3, th = r * 0.34;
      for (const s of [-1, 0]) { ctx.beginPath(); ctx.rect(fx + s * tw, my - r * 0.1, tw, th); ctx.fill(); ctx.stroke(); }
      if (theme === "snowman") { ctx.fillStyle = "#f2a65a"; ctx.beginPath(); ctx.moveTo(fx, -r * 0.18); ctx.lineTo(fx + (d.x || 0.6) * r * 0.65, -r * 0.02 + fy); ctx.lineTo(fx, r * 0.06); ctx.fill(); }
    }
    if (theme === "monster") { circle(ctx, fx, eyeY, r * 0.34, "#fffdf4"); circle(ctx, fx + d.x * r * 0.14, eyeY + d.y * r * 0.14, r * 0.16, INK); }
    else for (const s of [-1, 1]) {
      circle(ctx, fx + s * r * 0.3, eyeY, r * (s < 0 ? 0.27 : 0.23), "#fffdf4");
      circle(ctx, fx + s * r * 0.3 + d.x * r * 0.1, eyeY + d.y * r * 0.1, r * 0.12, INK);
    }
    ctx.restore();
  }

  function drawBunny(ctx, x, y, r, b, o) {
    const d = DIRS[o.dir], color = o.pale ? "#e6ebe2" : b.color;
    const wob = o.scared ? Math.sin(o.t * 24) * r * 0.1 : 0, hop = o.stuck ? 0 : Math.abs(Math.sin(o.t * 7)) * r * 0.12;
    ctx.save();
    ctx.translate(x + wob, y - hop);
    ctx.lineCap = "round";
    if (!o.eyesOnly) {
      if (o.pale) ctx.globalAlpha = 0.85;
      const ear = (s, ex, ey, rx, ry, tilt) => {
        ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(s * ex, ey, rx, ry, s * tilt, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "rgba(38,61,48,.22)"; ctx.beginPath(); ctx.ellipse(s * ex, ey, rx * 0.45, ry * 0.65, s * tilt, 0, Math.PI * 2); ctx.fill();
      };
      for (const s of [-1, 1]) {
        if (b.ears === "tall") ear(s, r * 0.38, -r * 1.12, r * 0.2, r * 0.6, 0.12);
        else if (b.ears === "floppy") ear(s, r * 0.95, -r * 0.3, r * 0.24, r * 0.62, -0.45);
        else if (b.ears === "swept") { // both blown back by the wind
          const lean = d.x ? -d.x : 0.7;
          ctx.save(); ctx.translate(lean * r * 0.45 + s * r * 0.16, -r * 0.95); ctx.rotate(lean * 0.95);
          ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(-r * 0.22, r * 0.3); ctx.lineTo(0, -r * 0.65); ctx.lineTo(r * 0.22, r * 0.3); ctx.fill();
          ctx.restore();
        } else ear(s, r * 0.5, -r * 0.92, r * 0.29, r * 0.42, 0.35);
      }
      // A fluffy ball of dust: a ring of puffs around the middle.
      ctx.fillStyle = color;
      ctx.beginPath();
      for (let i = 0; i < 9; i++) {
        const a = i / 9 * Math.PI * 2 + 0.2 * Math.sin(o.t * 4), X = Math.cos(a) * r * 0.68, Y = Math.sin(a) * r * 0.68;
        ctx.moveTo(X + r * 0.32, Y); ctx.arc(X, Y, r * 0.32, 0, Math.PI * 2);
      }
      ctx.moveTo(r * 0.8, 0); ctx.arc(0, 0, r * 0.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      const fx = d.x * r * 0.15, fy = d.y * r * 0.1;
      ctx.strokeStyle = INK; ctx.lineWidth = Math.max(1.2, r * 0.1);
      ctx.beginPath();
      if (o.scared) { ctx.moveTo(-r * 0.36 + fx, r * 0.42); for (let i = 1; i <= 4; i++) ctx.lineTo(-r * 0.36 + fx + i * r * 0.18, r * (i % 2 ? 0.3 : 0.42)); }
      else ctx.arc(fx, r * 0.22 + fy, r * 0.2, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
      circle(ctx, fx, r * 0.16 + fy, r * 0.09, "#ff7fa8");
    }
    for (const s of [-1, 1]) {
      const X = s * r * 0.32 + d.x * r * 0.15, Y = -r * 0.14 + d.y * r * 0.1;
      circle(ctx, X, Y, r * 0.23, "#fffdf4");
      circle(ctx, X + d.x * r * 0.09, Y + d.y * r * 0.09, r * (o.scared ? 0.08 : 0.13), INK);
    }
    ctx.restore();
  }

  function drawPuff(ctx, x, y, r, color) {
    ctx.globalAlpha = 0.6;
    for (let i = 0; i < 5; i++) { const a = R.t * 3 + i * 1.26; circle(ctx, x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.4, r * 0.42, i % 2 ? CHALK : color); }
    ctx.globalAlpha = 1;
    for (const s of [-1, 1]) circle(ctx, x + s * r * 0.3, y, r * 0.13, INK);
  }

  /* ---------- Snacks and items ---------- */
  function drawSnack(ctx, type, x, y, r) {
    ctx.save();
    ctx.translate(x, y);
    ctx.lineJoin = ctx.lineCap = "round";
    if (type === "cookie") {
      circle(ctx, 0, 0, r, "#d9a25f");
      circle(ctx, r * 0.75, -r * 0.7, r * 0.38, BOARD); // a bite
      for (const [a, b] of [[-0.4, -0.35], [0.15, 0.05], [-0.45, 0.35], [0.3, 0.55], [0.05, -0.6]]) circle(ctx, a * r, b * r, r * 0.14, "#5c3a22");
    } else if (type === "icecream") {
      ctx.fillStyle = "#e0b070"; ctx.beginPath(); ctx.moveTo(-r * 0.5, 0); ctx.lineTo(0, r * 1.15); ctx.lineTo(r * 0.5, 0); ctx.fill();
      circle(ctx, -r * 0.3, -r * 0.15, r * 0.42, "#ffb3cf"); circle(ctx, r * 0.3, -r * 0.15, r * 0.42, "#ffb3cf"); circle(ctx, 0, -r * 0.55, r * 0.45, "#fff3d6");
      circle(ctx, 0, -r * 1.02, r * 0.16, "#ff5b4a");
    } else {
      ctx.fillStyle = "#f7c95c"; ctx.beginPath(); ctx.moveTo(-r * 0.8, -r * 0.6); ctx.lineTo(r * 0.8, -r * 0.6); ctx.lineTo(0, r * 1.05); ctx.fill();
      ctx.strokeStyle = "#c98442"; ctx.lineWidth = r * 0.34; ctx.beginPath(); ctx.moveTo(-r * 0.8, -r * 0.65); ctx.lineTo(r * 0.8, -r * 0.65); ctx.stroke();
      for (const [a, b] of [[-0.3, -0.2], [0.3, -0.1], [0, 0.4]]) circle(ctx, a * r, b * r, r * 0.17, "#e2553f");
    }
    ctx.restore();
  }
  function drawGumBall(ctx, x, y, r) { // a wrapped piece of bubble gum
    ctx.fillStyle = "#ffd3ea";
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(x + s * r * 0.5, y); ctx.lineTo(x + s * r * 1.15, y - r * 0.5); ctx.lineTo(x + s * r * 1.15, y + r * 0.5); ctx.fill(); }
    circle(ctx, x, y, r * 0.7, "#ff7fbd");
    circle(ctx, x - r * 0.22, y - r * 0.25, r * 0.16, "rgba(255,255,255,.75)");
  }
  function drawGum(ctx, x, y, r) { // the sticky blob
    circle(ctx, x, y, r * 0.7, "#ff7fbd");
    for (let i = 0; i < 5; i++) { const a = i * 1.26 + 0.3; circle(ctx, x + Math.cos(a) * r * 0.75, y + Math.sin(a) * r * 0.6, r * 0.34, "#ff7fbd"); }
    circle(ctx, x - r * 0.25, y - r * 0.25, r * 0.16, "rgba(255,255,255,.7)");
  }
  function drawMagnet(ctx, x, y, r) {
    ctx.save();
    ctx.translate(x, y);
    ctx.lineCap = "butt";
    ctx.lineWidth = r * 0.5;
    ctx.strokeStyle = "#ff6f5e";
    ctx.beginPath(); ctx.moveTo(-r * 0.55, -r * 0.45); ctx.lineTo(-r * 0.55, r * 0.15); ctx.arc(0, r * 0.15, r * 0.55, Math.PI, 0, true); ctx.lineTo(r * 0.55, -r * 0.45); ctx.stroke();
    ctx.strokeStyle = CHALK;
    ctx.beginPath(); ctx.moveTo(-r * 0.55, -r * 0.85); ctx.lineTo(-r * 0.55, -r * 0.45); ctx.moveTo(r * 0.55, -r * 0.85); ctx.lineTo(r * 0.55, -r * 0.45); ctx.stroke();
    ctx.restore();
  }

  /* ---------- Register with the arcade ---------- */
  A.registerGame({
    id: ID,
    name: "Chalk Chomp",
    accent: ACCENT,
    twists: TWISTS,
    icon: `<circle class="acc" cx="18" cy="25" r="13"/><path d="M12 13 l-3 -6 M18 12 v-7 M24 13 l3 -6"/>
      <circle class="accf" cx="14" cy="20" r="2"/><circle class="accf" cx="22" cy="20" r="2"/>
      <path d="M9 27 h18 q-2 8 -9 8 q-7 0 -9 -8 M14 27 v4 h4 v-4 M18 31 h4 v-4"/>
      <circle cx="37" cy="26" r="1.5"/><circle cx="44" cy="26" r="1.5"/>`,
    open: showMenu,
    _round: () => R, // read-only peek at the round in progress, for testing
    badge: () => (todayTwist() ? "Daily twist" : null),
    tileStat(playerId) {
      const best = Act.scores.bestAny(ID, playerId);
      return best ? `Best: ${best}` : null;
    },
    resetStats() { Act.scores.reset(ID); A.store.remove("chalk-chomp:progress"); },
    forgetPlayer(id) {
      Act.scores.forgetPlayer(ID, id);
      const all = A.store.get("chalk-chomp:progress", {});
      delete all[id];
      A.store.set("chalk-chomp:progress", all);
    }
  });
})();
