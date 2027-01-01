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
  var page = document.body.getAttribute("data-page") || "home";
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
    var exists = list.some(function (tile) { return String(tile.label) === String(label); });
    if (!exists) {
      list.push({ label: String(label), letter: letter });
      saveJson(STORE_C5, list);
    }
    return list;
  }

  function getOpened() {
    var list = loadJson(STORE_OPENED, []);
    return Array.isArray(list) ? list : [];
  }

  function markOpened(slug) {
    if (!slug) return;
    var list = getOpened();
    if (list.indexOf(slug) === -1) {
      list.push(slug);
      saveJson(STORE_OPENED, list);
    }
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

  function topHtml(group, title) {
    var groupText = group
      ? '<p class="group">' + escapeHtml(group) + escapeHtml(cfg.ui.groupLabel) + "</p>"
      : "";
    return (
      '<header class="top">' +
        "<h1>" + escapeHtml(title || cfg.event.title) + "</h1>" +
        '<div class="top-actions">' +
          groupText +
          '<button type="button" class="restart" id="restart-btn">' +
            escapeHtml(cfg.ui.restart) +
          "</button>" +
        "</div>" +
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

  function homeLinkHtml() {
    return '<a class="btn secondary" href="./">' + escapeHtml(cfg.ui.homeLink) + "</a>";
  }

  function render(html) {
    app.innerHTML = html + footerHtml();
    bindStaffTap();
    bindRestart();
  }

  function clearProgress() {
    localStorage.removeItem(STORE_GROUP);
    localStorage.removeItem(STORE_C4);
    localStorage.removeItem(STORE_C4_SOLVED);
    localStorage.removeItem(STORE_C5);
    localStorage.removeItem(STORE_C4_WAIT);
    localStorage.removeItem(STORE_C5_WAIT);
    localStorage.removeItem(STORE_C5_SOLVED);
    localStorage.removeItem(STORE_OPENED);
  }

  function bindRestart() {
    var btn = $("restart-btn");
    if (!btn) return;
    btn.addEventListener("click", openStartOver);
  }

  function slotsHtml(total, got) {
    var html = '<div class="slots" aria-hidden="true">';
    for (var i = 0; i < total; i++) {
      html += '<div class="slot' + (i < got ? " got" : "") + '"></div>';
    }
    html += "</div>";
    return html;
  }

  function renderPickGroup(pendingSlug) {
    var buttons = "";
    for (var i = 1; i <= 12; i++) {
      buttons += '<button type="button" data-group="' + i + '">' + i + "</button>";
    }
    render(
      topHtml(null, cfg.event.festival) +
      '<section class="panel">' +
        "<h2>" + escapeHtml(cfg.ui.pickGroupTitle) + "</h2>" +
        '<p class="hint">' + escapeHtml(cfg.ui.pickGroupHint) + "</p>" +
        '<div class="group-grid">' + buttons + "</div>" +
      "</section>"
    );
    app.querySelectorAll("[data-group]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        setGroup(btn.getAttribute("data-group"));
        route(pendingSlug);
      });
    });
  }

  function renderHome(group) {
    render(
      topHtml(group, cfg.event.title) +
      '<section class="panel">' +
        "<h2>" + escapeHtml(cfg.ui.homeChoose) + "</h2>" +
        '<p class="hint">' + escapeHtml(cfg.ui.homeScanHint) + "</p>" +
        '<div class="stack">' +
          '<a class="choice c4" href="' + escapeHtml(cfg.ui.course4Path) + '">' +
            "<strong>" + escapeHtml(cfg.ui.course4Entry) + "</strong>" +
            "<span>" + escapeHtml(cfg.course4.intro) + "</span>" +
          "</a>" +
          '<a class="choice c5" href="' + escapeHtml(cfg.ui.course5Path) + '">' +
            "<strong>" + escapeHtml(cfg.ui.course5Entry) + "</strong>" +
            "<span>" + escapeHtml(cfg.course5.intro) + "</span>" +
          "</a>" +
        "</div>" +
      "</section>"
    );
  }

  function renderUnknown(group) {
    render(
      topHtml(group, cfg.event.title) +
      '<section class="panel">' +
        "<h2>" + escapeHtml(cfg.ui.unknownQr) + "</h2>" +
        homeLinkHtml() +
      "</section>"
    );
  }

  function c4ClueButtons(selectedSlug) {
    var opened = getOpened();
    return (cfg.c4Menu || []).map(function (item) {
      var seen = opened.indexOf(item.slug) !== -1;
      var on = selectedSlug && item.slug === selectedSlug;
      return (
        '<button type="button" class="' + (on ? "on " : "") + (seen ? "seen" : "") +
          '" data-c4="' + escapeHtml(item.slug) + '">' +
          escapeHtml(cfg.ui.pickClue) + " " + item.n +
        "</button>"
      );
    }).join("");
  }

  function bindC4Buttons() {
    app.querySelectorAll("[data-c4]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        window.location.href = cfg.ui.course4Path + "?q=" + encodeURIComponent(btn.getAttribute("data-c4"));
      });
    });
  }

  function clueNumber(slug, spot) {
    var menu = cfg.c4Menu || [];
    for (var i = 0; i < menu.length; i++) {
      if (menu[i].slug === slug) return menu[i].n;
    }
    var match = String((spot && spot.n) || "").match(/(\d+)/);
    return match ? match[1] : "";
  }

  function c4Missing() {
    var found = getClues();
    return (cfg.c4Menu || []).filter(function (item) {
      return found.indexOf(item.id) === -1;
    });
  }

  function c4Ready() {
    return c4Missing().length === 0 && (cfg.c4Menu || []).length === cfg.clueCount;
  }

  function c4ChipsHtml() {
    var found = getClues();
    return '<div class="chips">' + (cfg.c4Menu || []).map(function (item) {
      var got = found.indexOf(item.id) !== -1;
      return '<div class="chip' + (got ? " got" : "") + '">' + item.n + "</div>";
    }).join("") + "</div>";
  }

  function c4LockHtml() {
    var missing = c4Missing();
    var found = cfg.clueCount - missing.length;
    var names = missing.map(function (item) { return item.n; }).join(", ");
    return (
      '<p class="lock">단서 ' + found + " / " + cfg.clueCount + " — " +
        escapeHtml(cfg.ui.c4Lock) +
        (names ? "<br>" + escapeHtml(cfg.ui.c4Missing) + " " + escapeHtml(names) : "") +
      "</p>"
    );
  }

  function renderC4Home(group) {
    var clues = getClues();
    render(
      topHtml(group, cfg.course4.courseLabel) +
      '<section class="panel">' +
        "<h2>" + escapeHtml(cfg.course4.title) + "</h2>" +
        '<p class="hint">' + escapeHtml(cfg.ui.pickTempNote) + "</p>" +
        '<p class="label">' + escapeHtml(cfg.course4.progressLabel) + " " +
          clues.length + " / " + cfg.clueCount + "</p>" +
        c4ChipsHtml() +
        '<div class="clue-grid">' + c4ClueButtons(null) + "</div>" +
        '<a class="btn" href="' + escapeHtml(cfg.ui.course4Path) + "?q=" +
          encodeURIComponent(cfg.c4Answer) + '">정답 입력</a>' +
      "</section>"
    );
    bindC4Buttons();
  }

  function renderC4Clue(group, spot, slug) {
    addClue(spot.id);
    var num = clueNumber(slug, spot);
    render(
      topHtml(group, cfg.course4.courseLabel) +
      '<section class="panel">' +
        '<p class="label">단서 ' + escapeHtml(num) + " / " + cfg.clueCount + "</p>" +
        c4ChipsHtml() +
        '<p class="hero">' + escapeHtml(spot.l) + "</p>" +
        '<p class="hint">단서 4장을 모아 자루를 찾으세요.</p>' +
        '<a class="btn secondary" href="' + escapeHtml(cfg.ui.course4Path) + '">' +
          escapeHtml(cfg.ui.course4Back) +
        "</a>" +
      "</section>"
    );
  }

  function renderC4Answer(group) {
    var solved = localStorage.getItem(STORE_C4_SOLVED) === "1";
    var body;
    if (solved) {
      body = '<p class="msg ok">' + escapeHtml(cfg.course4.success) + "</p>";
    } else if (!c4Ready()) {
      body =
        c4LockHtml() +
        '<form id="answer-form">' +
          '<input id="sack-input" type="tel" inputmode="numeric" pattern="[0-9]*" maxlength="3" placeholder="' +
            escapeHtml(cfg.course4.answerPlaceholder) + '" autocomplete="off" disabled>' +
          '<button class="btn" type="submit" disabled>' + escapeHtml(cfg.course4.answerSubmit) + "</button>" +
        "</form>";
    } else {
      body =
        '<p class="hint">' + escapeHtml(cfg.course4.answerHint) + "</p>" +
        '<form id="answer-form">' +
          '<input id="sack-input" type="tel" inputmode="numeric" pattern="[0-9]*" maxlength="3" placeholder="' +
            escapeHtml(cfg.course4.answerPlaceholder) + '" autocomplete="off">' +
          '<button class="btn" type="submit">' + escapeHtml(cfg.course4.answerSubmit) + "</button>" +
        "</form>" +
        '<p class="msg" id="answer-msg" hidden></p>';
    }
    render(
      topHtml(group, cfg.course4.courseLabel) +
      '<section class="panel">' +
        '<p class="label">코스 4 정답</p>' +
        c4ChipsHtml() +
        '<p class="hero">' + escapeHtml(cfg.course4.answerTitle) + "</p>" +
        body +
        '<a class="btn secondary" href="' + escapeHtml(cfg.ui.course4Path) + '">' +
          escapeHtml(cfg.ui.course4Back) +
        "</a>" +
      "</section>"
    );
    bindC4Answer(group);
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

  function bindC4Answer(group) {
    var form = $("answer-form");
    if (!form) return;
    if (!c4Ready()) {
      form.addEventListener("submit", function (ev) {
        ev.preventDefault();
        renderC4Answer(group);
      });
      return;
    }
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
      if (!c4Ready()) {
        renderC4Answer(group);
        return;
      }
      var input = $("sack-input");
      var msg = $("answer-msg");
      if (!input || !msg) return;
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
        renderC4Answer(group);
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

  function c5NumberRow(selected) {
    var opened = getOpened();
    return (cfg.c5Menu || []).map(function (item) {
      var seen = opened.indexOf(item.slug) !== -1;
      var on = selected && String(item.n) === String(selected);
      return (
        '<button type="button" class="' + (on ? "on " : "") + (seen ? "seen" : "") +
          '" data-c5="' + escapeHtml(item.slug) + '">' + item.n + "</button>"
      );
    }).join("");
  }

  function bindC5Numbers() {
    app.querySelectorAll("[data-c5]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        window.location.href = cfg.ui.course5Path + "?q=" + encodeURIComponent(btn.getAttribute("data-c5"));
      });
    });
  }

  function c5ItemHtml(spot) {
    if (!spot) {
      return '<p class="hint">' + escapeHtml(cfg.course5.emptyHint) + "</p>";
    }
    var kind = spot.img ? "번 사진" : "번 문장";
    var media = spot.img
      ? '<img class="qr-photo" src="' + escapeHtml(spot.img) + '" alt="">'
      : '<p class="hero">' + escapeHtml(spot.text) + "</p>";
    return (
      '<p class="label">' + escapeHtml(spot.label) + kind + "</p>" +
      media +
      '<div class="letter-tile">' + escapeHtml(spot.letter) + "</div>" +
      '<p class="caption">' + escapeHtml(cfg.course5.letterLabel) + "</p>" +
      '<p class="hint">본문 카드와 비교하세요.</p>'
    );
  }

  function c5Missing() {
    var opened = getOpened();
    return (cfg.c5Menu || []).filter(function (item) {
      return opened.indexOf(item.slug) === -1;
    });
  }

  function c5Ready() {
    return (cfg.c5Menu || []).length === cfg.c5Count && c5Missing().length === 0;
  }

  function c5LockHtml() {
    var missing = c5Missing();
    var found = cfg.c5Count - missing.length;
    var names = missing.map(function (item) { return item.n; }).join(", ");
    return (
      '<p class="lock">' + cfg.c5Count + "개 중 " + found + "개 확인 — " +
        escapeHtml(cfg.ui.c5Lock) +
        (names ? "<br>" + escapeHtml(cfg.ui.c5Missing) + " " + escapeHtml(names) : "") +
      "</p>"
    );
  }

  function c5AnswerHtml() {
    var solved = localStorage.getItem(STORE_C5_SOLVED) === "1";
    if (solved) {
      return '<p class="msg ok">' + escapeHtml(cfg.course5.success) + "</p>";
    }
    if (!c5Ready()) {
      return (
        c5LockHtml() +
        '<form id="word-form">' +
          '<input id="word-input" type="text" maxlength="20" placeholder="' +
            escapeHtml(cfg.course5.answerPlaceholder) + '" autocomplete="off" disabled>' +
          '<button class="btn" type="submit" disabled>' + escapeHtml(cfg.course5.answerSubmit) + "</button>" +
        "</form>"
      );
    }
    var tiles = getC5Tiles();
    var tileHtml = tiles.map(function (tile, idx) {
      return '<button type="button" class="tile" data-tile="' + idx + '">' +
        escapeHtml(tile.letter) + "</button>";
    }).join("");
    return (
      '<p class="hint">' + escapeHtml(cfg.course5.answerHint) + "</p>" +
      '<p class="caption">' + escapeHtml(cfg.course5.tilesHint) + "</p>" +
      '<div class="tile-row" id="tile-row">' + tileHtml + "</div>" +
      '<form id="word-form">' +
        '<input id="word-input" type="text" maxlength="20" placeholder="' +
          escapeHtml(cfg.course5.answerPlaceholder) + '" autocomplete="off">' +
        '<button class="btn" type="submit">' + escapeHtml(cfg.course5.answerSubmit) + "</button>" +
      "</form>" +
      '<button type="button" class="text-btn" id="tile-clear">' +
        escapeHtml(cfg.course5.tilesClear) +
      "</button>" +
      '<p class="msg" id="word-msg" hidden></p>'
    );
  }

  function renderC5Page(group, spot) {
    if (spot) addC5Tile(spot.label, spot.letter);
    render(
      topHtml(group, cfg.course5.courseLabel) +
      '<div class="num-grid">' + c5NumberRow(spot ? spot.label : null) + "</div>" +
      '<section class="panel">' +
        c5ItemHtml(spot) +
        '<div class="answer-block" id="c5-answer">' +
          '<p class="label">코스 5 정답</p>' +
          '<p class="hero">' + escapeHtml(cfg.course5.answerTitle) + "</p>" +
          c5AnswerHtml() +
        "</div>" +
      "</section>"
    );
    bindC5Numbers();
    bindC5Answer(group, spot);
  }

  function normalizeWord(value) {
    return String(value || "").replace(/\s+/g, "");
  }

  function checkWord(value) {
    var normalized = normalizeWord(value);
    if (!normalized) return false;
    return sha256Hex(cfg.wordSalt + ":" + normalized) === cfg.wordHash;
  }

  function bindC5Answer(group, spot) {
    var form = $("word-form");
    if (!form) return;
    if (!c5Ready()) {
      form.addEventListener("submit", function (ev) {
        ev.preventDefault();
        renderC5Page(group, spot);
      });
      return;
    }
    var input = $("word-input");
    var tiles = getC5Tiles();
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
    var clearBtn = $("tile-clear");
    if (clearBtn) {
      clearBtn.addEventListener("click", function () {
        input.value = "";
        app.querySelectorAll("[data-tile]").forEach(function (btn) {
          btn.classList.remove("used");
        });
      });
    }
    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      if (!c5Ready()) {
        renderC5Page(group, spot);
        return;
      }
      var msg = $("word-msg");
      if (!msg || !input) return;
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
        renderC5Page(group, spot);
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

  function go(path) {
    window.location.replace(path);
  }

  function route(slug) {
    var group = getGroup();
    if (!group) {
      renderPickGroup(slug);
      return;
    }

    var spot = slug ? readSpot(slug) : null;
    if (slug && !spot) {
      renderUnknown(group);
      return;
    }
    if (spot) markOpened(slug);

    if (spot && spot.k === "start") {
      if (page !== "home") {
        go("./");
        return;
      }
      renderHome(group);
      return;
    }

    if (page === "c4" || (spot && (spot.k === "c4c" || spot.k === "c4a"))) {
      if (spot && (spot.k === "c5" || spot.k === "c5a")) {
        go(cfg.ui.course5Path + (slug ? "?q=" + encodeURIComponent(slug) : ""));
        return;
      }
      if (page !== "c4" && spot && (spot.k === "c4c" || spot.k === "c4a")) {
        go(cfg.ui.course4Path + "?q=" + encodeURIComponent(slug));
        return;
      }
      if (spot && spot.k === "c4c") {
        renderC4Clue(group, spot, slug);
        return;
      }
      if (spot && spot.k === "c4a") {
        renderC4Answer(group);
        return;
      }
      renderC4Home(group);
      return;
    }

    if (page === "c5" || (spot && (spot.k === "c5" || spot.k === "c5a"))) {
      if (spot && (spot.k === "c4c" || spot.k === "c4a")) {
        go(cfg.ui.course4Path + "?q=" + encodeURIComponent(slug));
        return;
      }
      if (page !== "c5") {
        go(cfg.ui.course5Path + (slug ? "?q=" + encodeURIComponent(slug) : ""));
        return;
      }
      if (spot && spot.k === "c5") {
        renderC5Page(group, spot);
        return;
      }
      renderC5Page(group, null);
      return;
    }

    if (!slug) {
      renderHome(group);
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
    clearProgress();
    closeReset();
    window.location.href = "./";
  }

  function openStartOver() {
    var box = $("start-overlay");
    if (box) box.hidden = false;
  }

  function closeStartOver() {
    var box = $("start-overlay");
    if (box) box.hidden = true;
  }

  function confirmStartOver() {
    clearProgress();
    window.location.href = "./";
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

    var startOverlay = $("start-overlay");
    if (!startOverlay) return;
    $("start-title").textContent = cfg.ui.restartAsk;
    $("start-cancel").textContent = cfg.ui.restartCancel;
    $("start-confirm").textContent = cfg.ui.restartConfirm;
    $("start-cancel").addEventListener("click", closeStartOver);
    $("start-confirm").addEventListener("click", confirmStartOver);
    startOverlay.addEventListener("click", function (ev) {
      if (ev.target === startOverlay) closeStartOver();
    });
  }

  if (!cfg) {
    app.innerHTML = "<p>설정 파일을 불러오지 못했습니다.</p>";
    return;
  }

  if (page === "home") document.title = cfg.event.title;
  document.body.setAttribute("data-page", page);
  initOverlay();
  route(querySlug());
})();
