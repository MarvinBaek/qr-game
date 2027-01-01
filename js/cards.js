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

  var clueCards = c4.clues.map(function (clue) {
    return (
      '<article class="card">' +
        '<div class="who">' + clue.name + "</div>" +
        '<div class="line">' + clue.line + "</div>" +
        '<div class="tiny">코스 4 · ' + clue.name + "</div>" +
      "</article>"
    );
  }).join("");

  page(
    "<h2>코스 4 · 나는 요셉이라 · 예비 단서 카드</h2>" +
    "<p>통신이 안 될 때 이 단서 4장을 나눠 주세요. 네 장을 모두 봐야 자루 번호가 하나로 남습니다.</p>" +
    '<div class="grid">' + clueCards + "</div>"
  );

  page(
    "<h2>코스 4 · 진행자용 확인</h2>" +
    "<p>학생이 자루 번호를 말하면 진행자가 확인합니다. 오답이면 20초 기다린 뒤 다시 말하게 합니다.</p>" +
    '<div class="answer-box">정답이면 “' + c4.success + '”<br>오답이면 20초 대기<br><br>정답 번호는 진행자 정답지를 보세요. 금고 번호는 여기서 말하지 않습니다.</div>' +
    '<div class="grid" style="margin-top:8mm">' +
      '<article class="card"><div class="who">입력 카드</div><div class="line">은잔은 몇 번 자루?</div><div class="tiny">코스 4 · 답 확인</div></article>' +
    "</div>"
  );

  var fronts = data.c5cards.map(function (card) {
    return (
      '<article class="card front-same">' +
        '<div class="who">번호 ' + card.label + "</div>" +
        '<div class="line">진짜를 찾아라</div>' +
        '<div class="tiny">코스 5</div>' +
      "</article>"
    );
  });

  page(
    "<h2>코스 5 · 예비 카드 앞면</h2>" +
    "<p>앞면에는 번호만 있습니다. 번호는 이야기 순서가 아닙니다. 학생이 본문 카드와 비교해 진짜 글자를 고릅니다.</p>" +
    '<div class="grid">' + fronts.slice(0, 6).join("") + "</div>"
  );
  page(
    "<h2>코스 5 · 예비 카드 앞면 (이어서)</h2>" +
    '<div class="grid">' + fronts.slice(6).join("") + "</div>"
  );

  var backs = data.c5cards.map(function (card) {
    var media = card.image
      ? '<img src="' + card.image + '" alt="" style="width:100%;border-radius:6px;margin:6px 0">'
      : '<div class="line">' + card.text + "</div>";
    return (
      '<article class="card staff-back">' +
        '<div class="who">번호 ' + card.label + " · 글자 " + card.letter + "</div>" +
        media +
        '<div class="tiny">학생에게 보여 줄 내용 · 진짜/가짜는 말하지 마세요</div>' +
      "</article>"
    );
  }).join("");

  page(
    "<h2>코스 5 · 예비 카드 내용</h2>" +
    "<p>통신이 안 되면 해당 번호 카드의 문장 또는 사진과 글자를 보여 주세요. 진짜 글자를 이야기 순서대로 이어 단어를 말하게 합니다. 정답은 진행자 정답지를 보세요.</p>" +
    '<div class="answer-box">코스 5 정답 카드 · 학생이 단어를 말하면 진행자가 확인합니다. 오답이면 20초 대기. 정답은 진행자 정답지를 보세요.</div>' +
    '<div class="grid">' + backs + "</div>"
  );
})();
