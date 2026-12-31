(function () {
  "use strict";

  var data = window.PRINT_DATA;
  var baseInput = document.getElementById("base-url");
  var layoutSel = document.getElementById("layout");
  var mount = document.getElementById("sheets");
  var countEl = document.getElementById("qr-count");

  function normalizeBase(url) {
    url = (url || "").trim();
    if (!url) url = data.baseUrl;
    if (!url.endsWith("/")) url += "/";
    return url;
  }

  function urlFor(item, base) {
    if (!item.slug) return base;
    return base + "?q=" + item.slug;
  }

  function makeQrCanvas(text) {
    var qr = qrcode(0, "M");
    qr.addData(text);
    qr.make();
    var cell = 8;
    var margin = 4;
    var n = qr.getModuleCount();
    var size = (n + margin * 2) * cell;
    var canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    var ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = "#1a1008";
    for (var r = 0; r < n; r++) {
      for (var c = 0; c < n; c++) {
        if (qr.isDark(r, c)) {
          ctx.fillRect((c + margin) * cell, (r + margin) * cell, cell, cell);
        }
      }
    }
    return canvas;
  }

  function blockHtml(item) {
    return (
      '<div class="qr-block" data-admin="' + item.admin + '">' +
        '<div class="course-label">' + item.course + "</div>" +
        '<div class="qr-mount"></div>' +
        '<div class="admin">' + item.admin + "</div>" +
      "</div>"
    );
  }

  function render() {
    var base = normalizeBase(baseInput.value);
    localStorage.setItem("qrGame.printBase", base);
    var layout = layoutSel.value;
    mount.innerHTML = "";
    var items = data.qrs;
    countEl.textContent = String(items.length);

    if (layout === "half") {
      for (var i = 0; i < items.length; i += 2) {
        var pair = document.createElement("section");
        pair.className = "pair";
        [items[i], items[i + 1]].forEach(function (item) {
          if (!item) return;
          var sheet = document.createElement("div");
          sheet.className = "sheet half";
          sheet.innerHTML = blockHtml(item);
          pair.appendChild(sheet);
        });
        mount.appendChild(pair);
      }
    } else {
      items.forEach(function (item) {
        var sheet = document.createElement("section");
        sheet.className = "sheet";
        sheet.innerHTML = blockHtml(item);
        mount.appendChild(sheet);
      });
    }

    var blocks = mount.querySelectorAll(".qr-block");
    blocks.forEach(function (block, idx) {
      var item = items[idx];
      var canvas = makeQrCanvas(urlFor(item, base));
      block.querySelector(".qr-mount").appendChild(canvas);
    });
  }

  var saved = localStorage.getItem("qrGame.printBase");
  baseInput.value = saved || data.baseUrl;
  document.getElementById("btn-render").addEventListener("click", render);
  document.getElementById("btn-print").addEventListener("click", function () {
    render();
    window.print();
  });
  layoutSel.addEventListener("change", render);
  render();
})();
