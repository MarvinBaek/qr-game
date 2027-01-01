(function () {
  "use strict";

  var STORE_GROUP = "qrGame.group";
  var STORE_C4 = "qrGame.c4.clues";
  var STORE_C4_SOLVED = "qrGame.c4.solved";
  var STORE_C5 = "qrGame.c5.tiles";
  var STORE_C4_WAIT = "qrGame.c4.waitUntil";
  var STORE_C5_WAIT = "qrGame.c5.waitUntil";
  var STORE_C5_SOLVED = "qrGame.c5.solved";
  var STORE_OPENED = "qrGame.opened";
  var TAP_NEED = 5;

  var cfg = window.GAME_CONFIG;
  var app = document.getElementById("app");
  var overlay = document.getElementById("reset-overlay");
  var tapCount = 0;
  var tapTimer = null;

  function $(id) {
    return document.getElementById(id);
  }

  function loadJson(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function saveJson(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  }

  function getGroup() {
    var g = localStorage.getItem(STORE_GROUP);
    return g && /^([1-9]|1[0-2])$/.test(g) ? g : null;
  }

  function setGroup(n) {
    localStorage.setItem(STORE_GROUP, String(n));
  }

  function getClues() {
    var list = loadJson(STORE_C4, []);
    return Array.isArray(list) ? list : [];
  }

  function addClue(id) {
    var list = getClues();
    if (list.indexOf(id) === -1) {
      list.push(id);
      saveJson(STORE_C4, list);
    }
    return list;
  }

  function getC5Tiles() {
    var list = loadJson(STORE_C5, []);
    return Array.isArray(list) ? list : [];
  }

  function addC5Tile(label, letter) {
    var list = getC5Tiles();
    var exists = list.some(function (tile) { return tile.label === label; });
    if (!exists) {
      list.push({ label: label, letter: letter });
      saveJson(STORE_C5, list);
    }
    return list;
  }

  function markOpened(slug) {
    if (!slug) return;
    var list = loadJson(STORE_OPENED, []);
    if (!Array.isArray(list)) list = [];
    if (list.indexOf(slug) === -1) {
      list.push(slug);
      saveJson(STORE_OPENED, list);
    }
  }

  function pickLinkHtml(label) {
    return (
      '<a class="btn secondary pick-back" href="pick.html">' +
        escapeHtml(label || cfg.ui.pickEntry) +
      "</a>"
    );
  }

  function bytesFromB64(b64) {
    var bin = atob(b64);
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function hexToBytes(hex) {
    var out = new Uint8Array(hex.length / 2);
    for (var i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
    return out;
  }

  function keystream(slug, length) {
    var out = new Uint8Array(length);
    var offset = 0;
    var counter = 0;
    while (offset < length) {
      var block = hexToBytes(sha256Hex(cfg.pepper + ":" + slug + ":" + counter));
      for (var i = 0; i < block.length && offset < length; i++, offset++) {
        out[offset] = block[i];
      }
      counter += 1;
    }
    return out;
  }

  function deobfuscate(b64, slug) {
    var data = bytesFromB64(b64);
    var stream = keystream(slug, data.length);
    var out = new Uint8Array(data.length);
    for (var i = 0; i < data.length; i++) out[i] = data[i] ^ stream[i];
    return new TextDecoder().decode(out);
  }

  function sha256Hex(text) {
    var bytes = new TextEncoder().encode(text);
    return sha256Bytes(bytes);
  }

  function sha256Bytes(bytes) {
    function rotr(n, x) { return (x >>> n) | (x << (32 - n)); }
    var K = [
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
    ];
    var h = [
      0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
      0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
    ];
    var bitLen = bytes.length * 8;
    var withOne = bytes.length + 1;
    var padLen = (withOne % 64 < 56) ? (56 - (withOne % 64)) : (120 - (withOne % 64));
    var total = withOne + padLen + 8;
    var buf = new Uint8Array(total);
    buf.set(bytes);
    buf[bytes.length] = 0x80;
    var view = new DataView(buf.buffer);
    view.setUint32(total - 4, bitLen, false);

    for (var offset = 0; offset < total; offset += 64) {
      var w = new Uint32Array(64);
      for (var i = 0; i < 16; i++) w[i] = view.getUint32(offset + i * 4, false);
      for (var j = 16; j < 64; j++) {
        var s0 = rotr(7, w[j - 15]) ^ rotr(18, w[j - 15]) ^ (w[j - 15] >>> 3);
        var s1 = rotr(17, w[j - 2]) ^ rotr(19, w[j - 2]) ^ (w[j - 2] >>> 10);
        w[j] = (w[j - 16] + s0 + w[j - 7] + s1) >>> 0;
      }
      var a = h[0], b = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], hh = h[7];
      for (var t = 0; t < 64; t++) {
        var S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
        var ch = (e & f) ^ (~e & g);
        var temp1 = (hh + S1 + ch + K[t] + w[t]) >>> 0;
        var S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
        var maj = (a & b) ^ (a & c) ^ (b & c);
        var temp2 = (S0 + maj) >>> 0;
        hh = g; g = f; f = e; e = (d + temp1) >>> 0;
        d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
      }
      h[0] = (h[0] + a) >>> 0;
      h[1] = (h[1] + b) >>> 0;
      h[2] = (h[2] + c) >>> 0;
      h[3] = (h[3] + d) >>> 0;
      h[4] = (h[4] + e) >>> 0;
      h[5] = (h[5] + f) >>> 0;
      h[6] = (h[6] + g) >>> 0;
      h[7] = (h[7] + hh) >>> 0;
    }
    return h.map(function (x) { return ("00000000" + x.toString(16)).slice(-8); }).join("");
  }

  function querySlug() {
    var params = new URLSearchParams(window.location.search);
    var q = (params.get("q") || "").trim().toLowerCase();
    return q || null;
  }

  function readSpot(slug) {
    if (!slug || !cfg.spots[slug]) return null;
    try {
      return JSON.parse(deobfuscate(cfg.spots[slug], slug));
    } catch (e) {
      return null;
    }
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function headerHtml(group) {
    var ev = cfg.event;
    var groupPill = group
      ? '<span class="pill">' + escapeHtml(group) + escapeHtml(cfg.ui.groupLabel) + "</span>"
      : "";
    return (
      '<header class="brand">' +
        '<p class="kicker">' + escapeHtml(ev.festival) + "<br>" + escapeHtml(ev.session) + "</p>" +
        "<h1>" + escapeHtml(ev.title) + "</h1>" +
        '<p class="sub">' + escapeHtml(ev.subtitle) + " · " + escapeHtml(ev.story) + "</p>" +
        '<div class="badge-row">' + groupPill + "</div>" +
      "</header>"
    );
  }

  function footerHtml() {
    return (
      '<div class="footer">' +
        '<button type="button" id="staff-tap" aria-label="창고">창고</button>' +
      "</div>"
    );
  }

  function sackSvg() {
    return (
      '<svg class="sack-art" viewBox="0 0 84 84" aria-hidden="true">' +
        '<ellipse cx="42" cy="70" rx="26" ry="8" fill="#c4922a" opacity=".35"/>' +
        '<path d="M24 30c0-8 8-14 18-14s18 6 18 14v28c0 8-8 14-18 14s-18-6-18-14V30z" fill="#c47a32"/>' +
        '<path d="M28 28c4-10 24-10 28 0" fill="none" stroke="#8a4a18" stroke-width="3"/>' +
        '<path d="M30 22c2-8 8-12 12-12s10 4 12 12" fill="#e0b84a"/>' +
        '<circle cx="42" cy="46" r="7" fill="#f4e2b8"/>' +
      "</svg>"
    );
  }

  function render(html) {
    app.innerHTML = html + footerHtml();
    bindStaffTap();
  }

  function renderPickGroup(pendingSlug) {
    var buttons = "";
    for (var i = 1; i <= 12; i++) {
      buttons += '<button type="button" data-group="' + i + '">' + i + "</button>";
    }
    render(
      headerHtml(null) +
      '<section class="card">' +
        sackSvg() +
        "<h2>" + escapeHtml(cfg.ui.pickGroupTitle) + "</h2>" +
        '<p class="lead">' + escapeHtml(cfg.ui.pickGroupHint) + "</p>" +
        '<div class="group-grid">' + buttons + "</div>" +
        pickLinkHtml() +
      "</section>"
    );
    app.querySelectorAll("[data-group]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        setGroup(btn.getAttribute("data-group"));
        route(pendingSlug);
      });
    });
  }

  function slotsHtml(total, got, mark) {
    var html = '<div class="slots">';
    for (var i = 0; i < total; i++) {
      html += '<div class="slot' + (i < got ? " got" : "") + '">' + (i < got ? mark : "") + "</div>";
    }
    html += "</div>";
    return html;
  }

  function renderHome(group) {
    var clues = getClues();
    var tiles = getC5Tiles();
    render(
      headerHtml(group) +
      '<section class="card">' +
        sackSvg() +
        "<h2>" + escapeHtml(group) + escapeHtml(cfg.ui.groupLabel) + "</h2>" +
        '<p class="lead">' + escapeHtml(cfg.ui.homeScanHint) + "</p>" +
        '<div class="home-stats">' +
          '<div class="stat">' + escapeHtml(cfg.course4.courseLabel) + " · " +
            escapeHtml(cfg.course4.progressLabel) + " " + clues.length + "/" + cfg.clueCount +
            slotsHtml(cfg.clueCount, clues.length, "✓") +
          "</div>" +
          '<div class="stat">' + escapeHtml(cfg.course5.courseLabel) + " · " +
            escapeHtml(cfg.course5.progressLabel) + " " + tiles.length + "/" + cfg.c5Count +
            slotsHtml(cfg.c5Count, tiles.length, "✓") +
          "</div>" +
        "</div>" +
        pickLinkHtml() +
      "</section>"
    );
  }

  function renderUnknown(group) {
    render(
      headerHtml(group) +
      '<section class="card">' +
        "<h2>" + escapeHtml(cfg.ui.unknownQr) + "</h2>" +
        pickLinkHtml(cfg.ui.pickBack) +
      "</section>"
    );
  }

  function renderC4Clue(group, spot) {
    var clues = addClue(spot.id);
    render(
      headerHtml(group) +
      '<section class="card">' +
        '<p class="course-tag">' + escapeHtml(cfg.course4.courseLabel) + " · " +
          escapeHtml(cfg.course4.title) + "</p>" +
        '<p class="brother">' + escapeHtml(spot.n) + "</p>" +
        '<p class="quote">' + escapeHtml(spot.l) + "</p>" +
        '<p class="progress">' + escapeHtml(cfg.course4.progressLabel) + " " +
          clues.length + "/" + cfg.clueCount + "</p>" +
        slotsHtml(cfg.clueCount, clues.length, "✓") +
        pickLinkHtml(cfg.ui.pickBack) +
      "</section>"
    );
  }

  function normalizeSack(value) {
    return String(value || "")
      .trim()
      .replace(/번.*$/, "")
      .replace(/자루/g, "")
      .replace(/\s+/g, "")
      .replace(/^0+/, "") || "0";
  }

  function checkSack(value) {
    var normalized = normalizeSack(value);
    var n = parseInt(normalized, 10);
    if (!n || n < cfg.sackMin || n > cfg.sackMax) return false;
    return sha256Hex(cfg.sackSalt + ":" + String(n)) === cfg.sackHash;
  }

  function renderC4Answer(group) {
    var solved = localStorage.getItem(STORE_C4_SOLVED) === "1";
    var body;
    if (solved) {
      body =
        '<p class="msg ok">' + escapeHtml(cfg.course4.alreadySolved) + "</p>";
    } else {
      body =
        '<p class="lead">' + escapeHtml(cfg.course4.answerHint) + "</p>" +
        '<form id="answer-form">' +
          '<input id="sack-input" type="tel" inputmode="numeric" pattern="[0-9]*" maxlength="3" placeholder="' +
            escapeHtml(cfg.course4.answerPlaceholder) + '" autocomplete="off">' +
          '<button class="btn" type="submit">' + escapeHtml(cfg.course4.answerSubmit) + "</button>" +
        "</form>" +
        '<p class="msg" id="answer-msg" hidden></p>';
    }
    render(
      headerHtml(group) +
      '<section class="card">' +
        '<p class="course-tag">' + escapeHtml(cfg.course4.courseLabel) + " · " +
          escapeHtml(cfg.course4.title) + "</p>" +
        "<h2>" + escapeHtml(cfg.course4.answerTitle) + "</h2>" +
        body +
        pickLinkHtml(cfg.ui.pickBack) +
      "</section>"
    );
    var form = $("answer-form");
    if (!form) return;
    var waitUntil = parseInt(localStorage.getItem(STORE_C4_WAIT) || "0", 10);
    if (waitUntil > Date.now()) {
      form.hidden = true;
      var waitMsg = $("answer-msg");
      waitMsg.hidden = false;
      waitMsg.className = "msg bad";
      waitMsg.textContent = cfg.course4.fail;
    }
    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var input = $("sack-input");
      var msg = $("answer-msg");
      var lockedUntil = parseInt(localStorage.getItem(STORE_C4_WAIT) || "0", 10);
      if (lockedUntil > Date.now()) {
        msg.hidden = false;
        msg.className = "msg bad";
        msg.textContent = cfg.course4.fail;
        return;
      }
      var ok = checkSack(input.value);
      msg.hidden = false;
      if (ok) {
        localStorage.setItem(STORE_C4_SOLVED, "1");
        localStorage.removeItem(STORE_C4_WAIT);
        msg.className = "msg ok";
        msg.textContent = cfg.course4.success;
        form.hidden = true;
        msg.parentNode.classList.add("celebrate");
      } else {
        localStorage.setItem(
          STORE_C4_WAIT,
          String(Date.now() + (cfg.course4.waitSeconds || 20) * 1000)
        );
        msg.className = "msg bad";
        msg.textContent = cfg.course4.fail;
        form.hidden = true;
      }
    });
  }

  function renderC5(group, spot) {
    var tiles = addC5Tile(spot.label, spot.letter);
    var media = "";
    if (spot.img) {
      media = '<img class="qr-photo" src="' + escapeHtml(spot.img) + '" alt="">';
    } else {
      media = '<p class="quote">' + escapeHtml(spot.text) + "</p>";
    }
    render(
      headerHtml(group) +
      '<section class="card">' +
        '<p class="course-tag">' + escapeHtml(cfg.course5.courseLabel) + " · " +
          escapeHtml(cfg.course5.title) + "</p>" +
        "<h2>표식 " + escapeHtml(spot.label) + "</h2>" +
        media +
        '<p class="lead">' + escapeHtml(cfg.course5.judgeHint) + "</p>" +
        '<p class="letter-label">' + escapeHtml(cfg.course5.letterLabel) + "</p>" +
        '<p class="letter">' + escapeHtml(spot.letter) + "</p>" +
        '<p class="progress">' + escapeHtml(cfg.course5.progressLabel) + " " +
          tiles.length + "/" + cfg.c5Count + "</p>" +
        pickLinkHtml(cfg.ui.pickBack) +
      "</section>"
    );
  }

  function normalizeWord(value) {
    return String(value || "").replace(/\s+/g, "");
  }

  function checkWord(value) {
    var normalized = normalizeWord(value);
    if (!normalized) return false;
    return sha256Hex(cfg.wordSalt + ":" + normalized) === cfg.wordHash;
  }

  function renderC5Answer(group) {
    var solved = localStorage.getItem(STORE_C5_SOLVED) === "1";
    var tiles = getC5Tiles();
    var tileHtml = tiles.map(function (tile, idx) {
      return '<button type="button" class="tile" data-tile="' + idx + '">' +
        escapeHtml(tile.letter) + "</button>";
    }).join("");
    var body;
    if (solved) {
      body =
        '<div class="celebrate"><div class="burst">✦</div>' +
        '<p class="msg ok">' + escapeHtml(cfg.course5.success) + "</p></div>";
    } else {
      body =
        '<p class="lead">' + escapeHtml(cfg.course5.answerHint) + "</p>" +
        '<p class="letter-label">' + escapeHtml(cfg.course5.tilesHint) + "</p>" +
        '<div class="tile-row" id="tile-row">' + tileHtml + "</div>" +
        '<form id="word-form">' +
          '<input id="word-input" type="text" maxlength="20" placeholder="' +
            escapeHtml(cfg.course5.answerPlaceholder) + '" autocomplete="off">' +
          '<button class="btn" type="submit">' + escapeHtml(cfg.course5.answerSubmit) + "</button>" +
        "</form>" +
        '<p class="msg" id="word-msg" hidden></p>';
    }
    render(
      headerHtml(group) +
      '<section class="card">' +
        '<p class="course-tag">' + escapeHtml(cfg.course5.courseLabel) + " · " +
          escapeHtml(cfg.course5.title) + "</p>" +
        "<h2>" + escapeHtml(cfg.course5.answerTitle) + "</h2>" +
        body +
        pickLinkHtml(cfg.ui.pickBack) +
      "</section>"
    );
    var form = $("word-form");
    if (!form) return;
    var input = $("word-input");
    var waitUntil = parseInt(localStorage.getItem(STORE_C5_WAIT) || "0", 10);
    if (waitUntil > Date.now()) {
      form.hidden = true;
      var waitMsg = $("word-msg");
      waitMsg.hidden = false;
      waitMsg.className = "msg bad";
      waitMsg.textContent = cfg.course5.fail;
    }
    app.querySelectorAll("[data-tile]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var tile = tiles[parseInt(btn.getAttribute("data-tile"), 10)];
        if (!tile) return;
        input.value = normalizeWord(input.value) + tile.letter;
        btn.classList.add("used");
      });
    });
    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var msg = $("word-msg");
      var lockedUntil = parseInt(localStorage.getItem(STORE_C5_WAIT) || "0", 10);
      if (lockedUntil > Date.now()) {
        msg.hidden = false;
        msg.className = "msg bad";
        msg.textContent = cfg.course5.fail;
        return;
      }
      msg.hidden = false;
      if (checkWord(input.value)) {
        localStorage.setItem(STORE_C5_SOLVED, "1");
        localStorage.removeItem(STORE_C5_WAIT);
        renderC5Answer(group);
      } else {
        localStorage.setItem(
          STORE_C5_WAIT,
          String(Date.now() + (cfg.course5.waitSeconds || 20) * 1000)
        );
        msg.className = "msg bad";
        msg.textContent = cfg.course5.fail;
        form.hidden = true;
      }
    });
  }

  function route(slug) {
    var group = getGroup();
    if (!group) {
      renderPickGroup(slug);
      return;
    }
    if (!slug) {
      renderHome(group);
      return;
    }
    var spot = readSpot(slug);
    if (!spot) {
      renderUnknown(group);
      return;
    }
    markOpened(slug);
    if (spot.k === "start") {
      renderHome(group);
      return;
    }
    if (spot.k === "c4c") {
      renderC4Clue(group, spot);
      return;
    }
    if (spot.k === "c4a") {
      renderC4Answer(group);
      return;
    }
    if (spot.k === "c5") {
      renderC5(group, spot);
      return;
    }
    if (spot.k === "c5a") {
      renderC5Answer(group);
      return;
    }
    renderUnknown(group);
  }

  function bindStaffTap() {
    var btn = $("staff-tap");
    if (!btn) return;
    btn.addEventListener("click", function () {
      tapCount += 1;
      clearTimeout(tapTimer);
      tapTimer = setTimeout(function () { tapCount = 0; }, 1600);
      if (tapCount >= TAP_NEED) {
        tapCount = 0;
        openReset();
      }
    });
  }

  function openReset() {
    overlay.hidden = false;
    $("reset-pin").value = "";
    $("reset-msg").hidden = true;
    $("reset-pin").focus();
  }

  function closeReset() {
    overlay.hidden = true;
  }

  function tryReset() {
    var pin = $("reset-pin").value.trim();
    var ok = sha256Hex(cfg.pinSalt + ":" + pin) === cfg.pinHash;
    var msg = $("reset-msg");
    if (!ok) {
      msg.hidden = false;
      msg.className = "msg bad";
      msg.textContent = cfg.ui.resetWrong;
      return;
    }
    localStorage.removeItem(STORE_GROUP);
    localStorage.removeItem(STORE_C4);
    localStorage.removeItem(STORE_C4_SOLVED);
    localStorage.removeItem(STORE_C5);
    localStorage.removeItem(STORE_C4_WAIT);
    localStorage.removeItem(STORE_C5_WAIT);
    localStorage.removeItem(STORE_C5_SOLVED);
    localStorage.removeItem(STORE_OPENED);
    closeReset();
    renderPickGroup(querySlug());
  }

  function initOverlay() {
    $("reset-title").textContent = cfg.ui.resetTitle;
    $("reset-hint").textContent = cfg.ui.resetHint;
    $("reset-pin").placeholder = cfg.ui.resetPinPlaceholder;
    $("reset-confirm").textContent = cfg.ui.resetConfirm;
    $("reset-cancel").textContent = cfg.ui.resetCancel;
    $("reset-cancel").addEventListener("click", closeReset);
    $("reset-form").addEventListener("submit", function (ev) {
      ev.preventDefault();
      tryReset();
    });
    overlay.addEventListener("click", function (ev) {
      if (ev.target === overlay) closeReset();
    });
  }

  if (!cfg) {
    app.innerHTML = "<p>설정 파일을 불러오지 못했습니다.</p>";
    return;
  }

  document.title = cfg.event.title;
  initOverlay();
  route(querySlug());
})();
