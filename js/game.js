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

  function iconRestart() {
    return '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M12 5V2L7 6l5 4V7a5 5 0 1 1-5 5H5a7 7 0 1 0 7-7z"/></svg>';
  }

  function iconBack() {
    return '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M14.8 5.2 8 12l6.8 6.8 1.5-1.5L11 12l5.3-5.3z"/></svg>';
  }

  function topHtml(group, back) {
    var left = back
      ? '<a class="back-btn" href="' + escapeHtml(back.href) + '" aria-label="' + escapeHtml(back.label) + '로 돌아가기">' +
          iconBack() + "<span>" + escapeHtml(back.label) + "</span></a>"
      : '<span class="place">보물 지도</span>';
    var groupText = group ? '<p class="group">' + escapeHtml(group) + "조</p>" : "";
    return (
      '<header class="top">' + left +
        '<div class="top-actions">' + groupText +
          '<button type="button" class="icon-btn" id="restart-btn" aria-label="처음으로">' + iconRestart() + "</button>" +
        "</div>" +
      "</header>"
    );
  }

  function footerHtml() {
    return '<div class="footer"><button type="button" id="staff-tap" aria-label="창고">창고</button></div>';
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
    if (btn) btn.addEventListener("click", openStartOver);
  }

  function scrollArt() {
    return '<svg viewBox="0 0 240 86" width="200" height="72" aria-hidden="true"><ellipse cx="36" cy="43" rx="16" ry="28" fill="#e2c48a" stroke="#8a6408" stroke-width="3"/><ellipse cx="204" cy="43" rx="16" ry="28" fill="#e2c48a" stroke="#8a6408" stroke-width="3"/><rect x="36" y="16" width="168" height="54" rx="4" fill="#fff6df" stroke="#8a6408" stroke-width="3"/><path d="M62 36h116M62 50h78" stroke="#b85c38" stroke-width="3" stroke-linecap="round"/></svg>';
  }

  function mapArt() {
    return (
      '<svg class="map-art" viewBox="0 0 390 560" aria-hidden="true">' +
        '<rect width="390" height="560" fill="#f4e4b8"/>' +
        '<circle cx="58" cy="54" r="22" fill="#f0c75a"/>' +
        '<path d="M0 390c80-36 130-8 190 10 64 18 118-20 200-8v168H0z" fill="#dcc48a"/>' +
        '<path d="M286 18c-28 70-6 118-30 176-22 54 8 96-10 168-12 48 16 92 4 150" fill="none" stroke="#1b4f72" stroke-width="26" stroke-linecap="round"/>' +
        '<path d="M292 40c-16 54 2 96-16 142" fill="none" stroke="#7fb0cc" stroke-width="8" stroke-linecap="round"/>' +
        '<path d="M46 455 L108 332 L170 455 Z" fill="#c9a45c"/>' +
        '<path d="M108 332 L132 382 L84 382 Z" fill="#a7843e"/>' +
        '<path d="M148 468 L196 368 L244 468 Z" fill="#d0ae66"/>' +
        '<path d="M196 368 L216 410 L176 410 Z" fill="#b8924c"/>' +
        '<ellipse cx="78" cy="500" rx="16" ry="20" fill="#c8962e"/>' +
        '<ellipse cx="104" cy="504" rx="14" ry="18" fill="#b8860b"/>' +
        '<path d="M36 168 C92 198, 138 128, 196 176 S286 250, 338 198" fill="none" stroke="#b85c38" stroke-width="3.5" stroke-dasharray="1 11" stroke-linecap="round"/>' +
        '<circle cx="332" cy="86" r="26" fill="#fff6df" stroke="#1b4f72" stroke-width="2"/>' +
        '<path d="M332 64v44M310 86h44" stroke="#1b4f72" stroke-width="2"/>' +
        '<path d="M332 62l5 18-5 5-5-5z" fill="#b85c38"/>' +
        '<text x="332" y="122" text-anchor="middle" font-size="11" fill="#1b4f72">N</text>' +
      "</svg>"
    );
  }

  function chestArt(open) {
    if (open) {
      return '<svg viewBox="0 0 180 140" aria-hidden="true"><ellipse cx="90" cy="128" rx="62" ry="8" fill="#d7bc82"/><path d="M30 70h120v50H30z" fill="#8a4e22"/><path d="M30 70h120v12H30z" fill="#e0b84a"/><path d="M38 28c0-8 104-8 104 0v28H38z" fill="#a8642c"/><path d="M38 56h104" stroke="#e0b84a" stroke-width="6"/><circle cx="90" cy="96" r="7" fill="#f6dc8a"/><path d="M62 78h56" stroke="#f3d27a" stroke-width="3"/></svg>';
    }
    return '<svg viewBox="0 0 180 140" aria-hidden="true"><ellipse cx="90" cy="128" rx="62" ry="8" fill="#d7bc82"/><path d="M30 62h120v58H30z" fill="#8a4e22"/><path d="M26 46h128v22H26z" fill="#a8642c"/><path d="M26 64h128" stroke="#e0b84a" stroke-width="6"/><rect x="78" y="78" width="24" height="20" rx="4" fill="#f0c75a"/><path d="M90 66c8 0 12 6 12 12h-24c0-6 4-12 12-12z" fill="none" stroke="#f0c75a" stroke-width="4"/></svg>';
  }

  function c4Missing() {
    var found = getClues();
    return (cfg.c4Menu || []).filter(function (item) { return found.indexOf(item.id) === -1; });
  }

  function c4Ready() {
    return (cfg.c4Menu || []).length === cfg.clueCount && c4Missing().length === 0;
  }

  function c5Missing() {
    var opened = getOpened();
    return (cfg.c5Menu || []).filter(function (item) { return opened.indexOf(item.slug) === -1; });
  }

  function c5Ready() {
    return (cfg.c5Menu || []).length === cfg.c5Count && c5Missing().length === 0;
  }

  function wantsGroupPick() {
    return new URLSearchParams(window.location.search).get("choose") === "1";
  }

  function renderPickGroup(pendingSlug) {
    var current = getGroup();
    var pins = "";
    for (var i = 1; i <= 12; i++) {
      var on = current && String(i) === String(current);
      pins += '<button type="button" class="pin' + (on ? " on" : "") + '" data-group="' + i + '"' +
        (on ? ' aria-current="true"' : "") + '><span class="medal">' + i + "</span><span>" + i + "조</span></button>";
    }
    render(
      topHtml(null) +
      '<section class="scroll">' + scrollArt() +
        '<h2 class="display">요셉의 보물 지도</h2>' +
        '<p class="hint">' + (current ? "조를 다시 골라도 찾은 기록은 그대로입니다" : "우리 조 번호를 골라 주세요") + "</p>" +
      "</section>" +
      '<div class="pins">' + pins + "</div>"
    );
    app.querySelectorAll("[data-group]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        setGroup(btn.getAttribute("data-group"));
        if (wantsGroupPick() && !pendingSlug) {
          window.location.replace("./");
          return;
        }
        route(pendingSlug);
      });
    });
  }

  function renderHome(group) {
    var c4 = getClues().length;
    var c5 = (cfg.c5Menu || []).filter(function (item) { return getOpened().indexOf(item.slug) !== -1; }).length;
    render(
      topHtml(group, { href: "./?choose=1", label: "조" }) +
      '<section class="map-stage">' + mapArt() +
        '<a class="landmark c5" href="course5.html"><strong>고센 땅</strong><span>진짜를 찾아라</span><i class="stamp">' + c5 + "/12</i></a>" +
        '<a class="landmark c4" href="course4.html"><strong>곡식 창고</strong><span>베냐민의 자루</span><i class="stamp">' + c4 + "/4</i></a>" +
      "</section>"
    );
  }

  function renderUnknown(group) {
    render(
      topHtml(group, { href: "./", label: "지도" }) +
      '<section class="card"><p class="hero">이 표식은 지도에 없어요</p><a class="btn" href="./">지도로</a></section>'
    );
  }

  function renderC4Home(group) {
    var opened = getOpened();
    var slots = (cfg.c4Menu || []).map(function (item) {
      var open = opened.indexOf(item.slug) !== -1;
      return '<button type="button" class="slot' + (open ? " open" : "") + '" data-go="course4.html?q=' + item.slug + '">' +
        (open ? "단서 " + item.n : "봉인 " + item.n) + "</button>";
    }).join("");
    var ready = c4Ready();
    render(
      topHtml(group, { href: "./", label: "지도" }) +
      '<section class="mission"><p class="label">코스 4 · 곡식 창고</p><p class="hero" style="font-size:22px">단서 네 장을 모아 베냐민의 자루를 찾으세요.</p></section>' +
      '<div class="slot-grid c4">' + slots + "</div>" +
      '<p class="note">지금은 번호로 열고, 나중에 QR로 대체됩니다.</p>' +
      '<a class="vault' + (ready ? "" : " locked") + '" href="course4.html?q=' + encodeURIComponent(cfg.c4Answer) + '">' +
        (ready ? "자루 금고 열기" : "잠긴 금고 · 단서 " + getClues().length + "/4") +
      "</a>"
    );
    bindGo();
  }

  function renderC5Home(group) {
    var opened = getOpened();
    var slots = (cfg.c5Menu || []).map(function (item) {
      var open = opened.indexOf(item.slug) !== -1;
      return '<button type="button" class="slot' + (open ? " open" : "") + '" data-go="course5.html?q=' + item.slug + '">' + item.n + "</button>";
    }).join("");
    var found = cfg.c5Count - c5Missing().length;
    var ready = c5Ready();
    render(
      topHtml(group, { href: "./", label: "지도" }) +
      '<section class="mission"><p class="label">코스 5 · 고센 땅</p><p class="hero" style="font-size:22px">번호 열두 개를 열어 진짜 글자를 고르세요.</p></section>' +
      '<div class="slot-grid c5">' + slots + "</div>" +
      '<p class="note">지금은 번호로 열고, 나중에 QR로 대체됩니다.</p>' +
      '<a class="vault' + (ready ? "" : " locked") + '" href="course5.html?q=' + encodeURIComponent(cfg.c5Answer || "") + '">' +
        (ready ? "암호 상자 열기" : "잠긴 상자 · " + found + "/12") +
      "</a>"
    );
    bindGo();
  }

  function bindGo() {
    app.querySelectorAll("[data-go]").forEach(function (btn) {
      btn.addEventListener("click", function () { window.location.href = btn.getAttribute("data-go"); });
    });
  }

  function renderC4Clue(group, spot, slug, first) {
    addClue(spot.id);
    var num = "";
    (cfg.c4Menu || []).forEach(function (item) { if (item.slug === slug) num = item.n; });
    render(
      topHtml(group, { href: "course4.html", label: "창고" }) +
      '<article class="card reveal">' +
        (first ? '<div class="found">찾았다!</div>' : "") +
        '<p class="label">단서 ' + escapeHtml(num) + " / 4</p>" +
        '<p class="hero">' + escapeHtml(spot.l) + "</p>" +
      "</article>" +
      '<a class="btn" href="course4.html">창고로</a>'
    );
  }

  function renderC5Item(group, spot, first) {
    addC5Tile(spot.label, spot.letter);
    var media = spot.img
      ? '<img class="qr-photo" src="' + escapeHtml(spot.img) + '" alt="">'
      : '<p class="hero">' + escapeHtml(spot.text) + "</p>";
    render(
      topHtml(group, { href: "course5.html", label: "고센" }) +
      '<article class="card reveal">' +
        (first ? '<div class="found">찾았다!</div>' : "") +
        '<p class="label">' + escapeHtml(spot.label) + "번</p>" +
        media +
        '<div class="seal">' + escapeHtml(spot.letter) + "</div>" +
        '<p class="hint">글자</p>' +
      "</article>" +
      '<a class="btn" href="course5.html">고센으로</a>'
    );
  }

  function normalizeSack(value) {
    return String(value || "").trim().replace(/번.*$/, "").replace(/자루/g, "").replace(/\s+/g, "").replace(/^0+/, "") || "0";
  }

  function checkSack(value) {
    var n = parseInt(normalizeSack(value), 10);
    if (!n || n < cfg.sackMin || n > cfg.sackMax) return false;
    return sha256Hex(cfg.sackSalt + ":" + String(n)) === cfg.sackHash;
  }

  function waitLeft(key) {
    var until = parseInt(localStorage.getItem(key) || "0", 10);
    return Math.max(0, Math.ceil((until - Date.now()) / 1000));
  }

  function renderC4Answer(group) {
    var solved = localStorage.getItem(STORE_C4_SOLVED) === "1";
    var left = waitLeft(STORE_C4_WAIT);
    var body;
    if (solved) {
      body = '<div class="chest-wrap burst">' + chestArt(true) + '</div><p class="msg ok">정답! 이제 줄 세우기로 가세요</p>';
    } else if (!c4Ready()) {
      body = '<div class="chest-wrap">' + chestArt(false) + '</div><p class="hero" style="font-size:24px">아직 잠겨 있어요</p><p class="hint">단서 ' + getClues().length + " / 4를 모두 찾으면 열 수 있어요</p>";
    } else if (left > 0) {
      body = '<div class="chest-wrap shake">' + chestArt(false) + '</div><p class="msg bad">다시 생각해 보세요</p><p class="timer" id="wait-timer">' + left + '</p><p class="hint">모래시계가 끝나면 다시 고를 수 있어요</p>';
    } else {
      var sacks = "";
      for (var i = cfg.sackMin; i <= cfg.sackMax; i++) {
        sacks += '<button type="button" class="sack" data-sack="' + i + '">' + i + "</button>";
      }
      body = '<div class="chest-wrap">' + chestArt(false) + '</div><p class="label">은잔이 든 자루</p><div class="sack-grid">' + sacks + '</div><button class="btn" type="button" id="sack-confirm">이 자루로 확인</button><p class="msg" id="answer-msg" hidden></p>';
    }
    render(topHtml(group, { href: "course4.html", label: "창고" }) + '<section class="vault-panel">' + body + "</section>");
    if (solved || !c4Ready()) return;
    if (left > 0) {
      tickWait(STORE_C4_WAIT, function () { renderC4Answer(group); });
      return;
    }
    var picked = null;
    app.querySelectorAll("[data-sack]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        picked = btn.getAttribute("data-sack");
        app.querySelectorAll("[data-sack]").forEach(function (other) { other.classList.remove("on"); });
        btn.classList.add("on");
      });
    });
    $("sack-confirm").addEventListener("click", function () {
      if (!c4Ready() || !picked) return;
      if (checkSack(picked)) {
        localStorage.setItem(STORE_C4_SOLVED, "1");
        localStorage.removeItem(STORE_C4_WAIT);
        renderC4Answer(group);
      } else {
        localStorage.setItem(STORE_C4_WAIT, String(Date.now() + (cfg.course4.waitSeconds || 20) * 1000));
        renderC4Answer(group);
      }
    });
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
    var left = waitLeft(STORE_C5_WAIT);
    var body;
    if (solved) {
      body = '<div class="chest-wrap burst">' + chestArt(true) + '</div><p class="msg ok">정답! 사랑의 암호를 완성했어요</p>';
    } else if (!c5Ready()) {
      var missing = c5Missing().map(function (item) { return item.n; }).join(", ");
      body = '<div class="chest-wrap">' + chestArt(false) + '</div><p class="hero" style="font-size:24px">아직 잠겨 있어요</p><p class="hint">12개 중 ' + (cfg.c5Count - c5Missing().length) + '개 확인</p><p class="hint">남은 번호 ' + escapeHtml(missing) + '</p>';
    } else if (left > 0) {
      body = '<div class="chest-wrap shake">' + chestArt(false) + '</div><p class="msg bad">아직 아니에요</p><p class="timer" id="wait-timer">' + left + '</p><p class="hint">모래시계가 끝나면 다시 맞춰 보세요</p>';
    } else {
      var tiles = getC5Tiles().map(function (tile, idx) {
        return '<button type="button" class="tile" data-tile="' + idx + '">' + escapeHtml(tile.letter) + "</button>";
      }).join("");
      body = '<div class="chest-wrap">' + chestArt(false) + '</div><p class="label">모은 글자를 순서대로 누르세요</p><div class="tile-row">' + tiles + '</div><input id="word-input" type="text" maxlength="20" placeholder="단어" autocomplete="off"><button class="btn" type="button" id="word-confirm">확인</button><button type="button" class="text-btn" id="tile-clear">지우기</button><p class="msg" id="word-msg" hidden></p>';
    }
    render(topHtml(group, { href: "course5.html", label: "고센" }) + '<section class="vault-panel">' + body + "</section>");
    if (solved || !c5Ready()) return;
    if (left > 0) {
      tickWait(STORE_C5_WAIT, function () { renderC5Answer(group); });
      return;
    }
    var input = $("word-input");
    var tiles = getC5Tiles();
    app.querySelectorAll("[data-tile]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var tile = tiles[parseInt(btn.getAttribute("data-tile"), 10)];
        if (!tile) return;
        input.value = normalizeWord(input.value) + tile.letter;
        btn.classList.add("used");
      });
    });
    $("tile-clear").addEventListener("click", function () {
      input.value = "";
      app.querySelectorAll("[data-tile]").forEach(function (btn) { btn.classList.remove("used"); });
    });
    $("word-confirm").addEventListener("click", function () {
      if (!c5Ready()) return;
      if (checkWord(input.value)) {
        localStorage.setItem(STORE_C5_SOLVED, "1");
        localStorage.removeItem(STORE_C5_WAIT);
        renderC5Answer(group);
      } else {
        localStorage.setItem(STORE_C5_WAIT, String(Date.now() + (cfg.course5.waitSeconds || 20) * 1000));
        renderC5Answer(group);
      }
    });
  }

  function tickWait(key, done) {
    var el = $("wait-timer");
    var timer = setInterval(function () {
      var left = waitLeft(key);
      if (el) el.textContent = String(left);
      if (left <= 0) {
        clearInterval(timer);
        done();
      }
    }, 250);
  }

  function go(path) { window.location.replace(path); }

  function route(slug) {
    var group = getGroup();
    if (!group || (page === "home" && wantsGroupPick() && !slug)) {
      renderPickGroup(slug);
      return;
    }
    var spot = slug ? readSpot(slug) : null;
    if (slug && !spot) {
      renderUnknown(group);
      return;
    }
    var first = !!(slug && getOpened().indexOf(slug) === -1);
    if (spot) markOpened(slug);

    if (spot && spot.k === "start") {
      if (page !== "home") { go("./"); return; }
      renderHome(group);
      return;
    }

    if (page === "c4" || (spot && (spot.k === "c4c" || spot.k === "c4a"))) {
      if (spot && (spot.k === "c5" || spot.k === "c5a")) {
        go(cfg.ui.course5Path + "?q=" + encodeURIComponent(slug));
        return;
      }
      if (page !== "c4" && spot) {
        go(cfg.ui.course4Path + "?q=" + encodeURIComponent(slug));
        return;
      }
      if (spot && spot.k === "c4c") { renderC4Clue(group, spot, slug, first); return; }
      if (spot && spot.k === "c4a") { renderC4Answer(group); return; }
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
      if (spot && spot.k === "c5") { renderC5Item(group, spot, first); return; }
      if (spot && spot.k === "c5a") { renderC5Answer(group); return; }
      renderC5Home(group);
      return;
    }

    if (!slug) { renderHome(group); return; }
    renderUnknown(group);
  }

  function bindStaffTap() {
    var btn = $("staff-tap");
    if (!btn) return;
    btn.addEventListener("click", function () {
      tapCount += 1;
      clearTimeout(tapTimer);
      tapTimer = setTimeout(function () { tapCount = 0; }, 1600);
      if (tapCount >= TAP_NEED) { tapCount = 0; openReset(); }
    });
  }

  function openReset() {
    overlay.hidden = false;
    $("reset-pin").value = "";
    $("reset-msg").hidden = true;
    $("reset-pin").focus();
  }
  function closeReset() { overlay.hidden = true; }
  function tryReset() {
    var pin = $("reset-pin").value.trim();
    var msg = $("reset-msg");
    if (sha256Hex(cfg.pinSalt + ":" + pin) !== cfg.pinHash) {
      msg.hidden = false;
      msg.className = "msg bad";
      msg.textContent = cfg.ui.resetWrong;
      return;
    }
    clearProgress();
    closeReset();
    window.location.href = "./";
  }
  function openStartOver() { var box = $("start-overlay"); if (box) box.hidden = false; }
  function closeStartOver() { var box = $("start-overlay"); if (box) box.hidden = true; }
  function confirmStartOver() { clearProgress(); window.location.href = "./"; }

  function initOverlay() {
    $("reset-title").textContent = cfg.ui.resetTitle;
    $("reset-hint").textContent = cfg.ui.resetHint;
    $("reset-pin").placeholder = cfg.ui.resetPinPlaceholder;
    $("reset-confirm").textContent = cfg.ui.resetConfirm;
    $("reset-cancel").textContent = cfg.ui.resetCancel;
    $("reset-cancel").addEventListener("click", closeReset);
    $("reset-form").addEventListener("submit", function (ev) { ev.preventDefault(); tryReset(); });
    overlay.addEventListener("click", function (ev) { if (ev.target === overlay) closeReset(); });
    var startOverlay = $("start-overlay");
    if (!startOverlay) return;
    $("start-title").textContent = cfg.ui.restartAsk;
    $("start-cancel").textContent = cfg.ui.restartCancel;
    $("start-confirm").textContent = cfg.ui.restartConfirm;
    $("start-cancel").addEventListener("click", closeStartOver);
    $("start-confirm").addEventListener("click", confirmStartOver);
    startOverlay.addEventListener("click", function (ev) { if (ev.target === startOverlay) closeStartOver(); });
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
