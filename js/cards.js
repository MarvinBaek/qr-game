(function () {
  "use strict";

  var data = window.CARDS_DATA;
  var root = document.getElementById("pages");
  var c4 = data.course4;

  function page(html) {
    var el = document.createElement("section");
    el.className = "page";
    el.innerHTML = html;
    root.appendChild(el);
  }

  var clueCards = c4.clues.map(function (clue, i) {
    return (
      '<article class="card">' +
        '<div class="who">' + clue.name + "</div>" +
        '<div class="line">“' + clue.line + "”</div>" +
        '<div class="tiny">코스 4 · 단서 ' + (i + 1) + "</div>" +
      "</article>"
    );
  }).join("");

  page(
    "<h2>코스 4 · 자루 찾기 · 예비 단서 카드</h2>" +
    "<p>통신이 안 될 때 이 카드를 형제 단서 대신 나눠 주세요. 화면과 같이 누가 거짓인지는 적지 않습니다.</p>" +
    '<div class="grid">' + clueCards + "</div>"
  );

  page(
    "<h2>코스 4 · 진행자용 확인</h2>" +
    "<p>학생이 자루 번호를 말하면 진행자가 확인합니다.</p>" +
    '<div class="answer-box">정답이면 “' + c4.success + '”<br>오답이면 “' + c4.fail + '”<br><br>정답 번호는 진행자 정답지를 보세요. 금고 번호는 여기서 말하지 않습니다.</div>' +
    '<div class="grid" style="margin-top:8mm">' +
      '<article class="card"><div class="who">입력 카드</div><div class="line">은잔은 몇 번 자루?</div><div class="tiny">코스 4 · 답 확인</div></article>' +
    "</div>"
  );

  var fronts = data.c5cards.map(function (card) {
    return (
      '<article class="card front-same">' +
        '<div class="who">코스 5</div>' +
        '<div class="line">진짜를 찾아라</div>' +
        '<div class="tiny">' + card.admin + "</div>" +
      "</article>"
    );
  });

  page(
    "<h2>코스 5 · 예비 카드 앞면</h2>" +
    "<p>앞면은 모두 같습니다. 작은 관리 코드만 진행자가 구분합니다.</p>" +
    '<div class="grid">' + fronts.slice(0, 8).join("") + "</div>"
  );
  page(
    "<h2>코스 5 · 예비 카드 앞면 (이어서)</h2>" +
    '<div class="grid">' + fronts.slice(8).join("") + "</div>"
  );

  var backs = data.c5cards.map(function (card) {
    return (
      '<article class="card staff-back">' +
        '<div class="who">' + card.admin + "</div>" +
        '<div class="line">' + card.back + "</div>" +
        '<div class="tiny">진행자만 뒷면을 보여 주세요</div>' +
      "</article>"
    );
  });

  page(
    "<h2>코스 5 · 예비 카드 뒷면 (진행자)</h2>" +
    "<p>학생이 고른 카드의 뒷면만 보여 주세요. 진짜 카드 4장을 모두 모으면 암호는 <strong>" +
      data.course5.fullCode + "</strong> 입니다.</p>" +
    '<div class="grid">' + backs.slice(0, 8).join("") + "</div>"
  );
  page(
    "<h2>코스 5 · 예비 카드 뒷면 (이어서)</h2>" +
    '<div class="grid">' + backs.slice(8).join("") + "</div>"
  );
})();
