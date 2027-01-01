(function () {
  "use strict";

  var data = window.STAFF_DATA;
  var gate = document.getElementById("gate");
  var main = document.getElementById("main");
  var pinInput = document.getElementById("staff-pin");
  var err = document.getElementById("gate-err");

  function unlock() {
    gate.hidden = true;
    main.hidden = false;
    sessionStorage.setItem("qrGame.staffOk", "1");
    fill();
  }

  function fill() {
    document.getElementById("pin-value").textContent = data.staffPin;
    document.getElementById("answer-value").textContent = data.answer + "번 자루";
    document.getElementById("code-value").textContent = data.fullCode;
    document.getElementById("frag-value").textContent = data.fragments.join(" / ");
    document.getElementById("base-value").textContent = data.baseUrl;
    document.getElementById("course4-url").textContent = data.course4Url || "course4.html";
    document.getElementById("course5-url").textContent = data.course5Url || "course5.html";

    var notes = document.getElementById("notes");
    notes.innerHTML = "";
    Object.keys(data.notes).forEach(function (key) {
      var p = document.createElement("p");
      p.className = "note";
      p.textContent = data.notes[key];
      notes.appendChild(p);
    });

    var tbody = document.getElementById("qr-body");
    tbody.innerHTML = "";
    var pickBody = document.getElementById("pick-body");
    pickBody.innerHTML = "";
    (data.pickRows || []).forEach(function (row) {
      var tr = document.createElement("tr");
      tr.innerHTML =
        "<td>" + row.course + "</td>" +
        "<td>" + row.number + "</td>" +
        "<td>" + row.kind + "</td>" +
        "<td>" + row.detail + "</td>" +
        "<td>" + row.admin + "</td>";
      pickBody.appendChild(tr);
    });

    data.rows.forEach(function (row) {
      var tr = document.createElement("tr");
      tr.innerHTML =
        "<td>" + row.admin + "</td>" +
        "<td>" + row.course + "</td>" +
        "<td>" + row.kind + "</td>" +
        "<td>" + row.place + "</td>" +
        "<td>" + row.detail + "</td>" +
        '<td class="small">' + row.url + "</td>";
      tbody.appendChild(tr);
    });
  }

  document.getElementById("gate-form").addEventListener("submit", function (ev) {
    ev.preventDefault();
    if (pinInput.value.trim() === data.staffPin) {
      unlock();
    } else {
      err.hidden = false;
    }
  });

  if (sessionStorage.getItem("qrGame.staffOk") === "1") unlock();
})();
