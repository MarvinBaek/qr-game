(function () {
  "use strict";

  var STORE_GROUP = "qrGame.group";
  var STORE_OPENED = "qrGame.opened";
  var cfg = window.GAME_CONFIG;
  var pick = window.PICK_DATA;
  var app = document.getElementById("app");

  function loadJson(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function getGroup() {
    var g = localStorage.getItem(STORE_GROUP);
    return g && /^([1-9]|1[0-2])$/.test(g) ? g : null;
  }

  function setGroup(n) {
    localStorage.setItem(STORE_GROUP, String(n));
  }

  function getOpened() {
    var list = loadJson(STORE_OPENED, []);
    return Array.isArray(list) ? list : [];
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

  function openSlug(slug) {
    window.location.href = "./?q=" + encodeURIComponent(slug);
  }

  function renderPickGroup() {
    var buttons = "";
    for (var i = 1; i <= 12; i++) {
      buttons += '<button type="button" data-group="' + i + '">' + i + "</button>";
    }
    app.innerHTML =
      headerHtml(null) +
      '<section class="card">' +
        "<h2>" + escapeHtml(cfg.ui.pickGroupTitle) + "</h2>" +
        '<p class="lead">' + escapeHtml(cfg.ui.pickGroupHint) + "</p>" +
        '<div class="group-grid">' + buttons + "</div>" +
      "</section>";
    app.querySelectorAll("[data-group]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        setGroup(btn.getAttribute("data-group"));
        renderPicker();
      });
    });
  }

  function buttonHtml(label, slug, opened, extraClass) {
    var isOpen = opened.indexOf(slug) !== -1;
    return (
      '<button type="button" class="pick-btn' + (extraClass ? " " + extraClass : "") +
        (isOpen ? " opened" : "") + '" data-slug="' + escapeHtml(slug) + '">' +
        '<span class="pick-num">' + escapeHtml(label) + "</span>" +
        (isOpen ? '<span class="pick-mark">' + escapeHtml(cfg.ui.pickOpened) + "</span>" : "") +
      "</button>"
    );
  }

  function renderPicker() {
    var group = getGroup();
    if (!group) {
      renderPickGroup();
      return;
    }
    var opened = getOpened();
    var c4 = pick.c4clues.map(function (item) {
      return buttonHtml(cfg.ui.pickClue + " " + item.n, item.slug, opened);
    }).join("");
    var c5 = pick.c5.map(function (item) {
      return buttonHtml(item.label, item.slug, opened, "compact");
    }).join("");

    app.innerHTML =
      headerHtml(group) +
      '<section class="card">' +
        "<h2>" + escapeHtml(cfg.ui.pickTitle) + "</h2>" +
        '<p class="temp-note">' + escapeHtml(cfg.ui.pickTempNote) + "</p>" +
        '<p class="course-tag">' + escapeHtml(cfg.ui.pickCourse4) + "</p>" +
        '<div class="pick-grid c4">' + c4 +
          buttonHtml(cfg.ui.pickAnswer, pick.c4answer, opened, "wide") +
        "</div>" +
        '<p class="course-tag pick-gap">' + escapeHtml(cfg.ui.pickCourse5) + "</p>" +
        '<div class="pick-grid c5">' + c5 +
          buttonHtml(cfg.ui.pickAnswer, pick.c5answer, opened, "wide") +
        "</div>" +
        '<a class="btn secondary pick-home" href="./">' + escapeHtml(cfg.ui.pickHome) + "</a>" +
      "</section>";

    app.querySelectorAll("[data-slug]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        openSlug(btn.getAttribute("data-slug"));
      });
    });
  }

  if (!cfg || !pick) {
    app.innerHTML = "<p>설정 파일을 불러오지 못했습니다.</p>";
    return;
  }

  document.title = cfg.ui.pickTitle;
  renderPicker();
})();
