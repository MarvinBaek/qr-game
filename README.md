# 중고등부 QR 게임

2027 글로벌 청소년·청년 구속사 페스티벌 둘째 날, 중고등부 코스 4(자루 찾기)와 코스 5(진짜를 찾아라)용 모바일 사이트입니다. 빌드 없이 HTML/CSS/JS만으로 GitHub Pages에서 동작합니다.

기본 주소: [https://marvinbaek.github.io/qr-game/](https://marvinbaek.github.io/qr-game/)

## GitHub Pages 켜기

저장소에 코드가 `main`에 올라간 뒤, 저장소 주인이 한 번만 켜면 됩니다.

1. GitHub에서 [MarvinBaek/qr-game](https://github.com/MarvinBaek/qr-game) 저장소를 엽니다.
2. **Settings → Pages** 로 갑니다.
3. **Build and deployment** 에서 Source를 **Deploy from a branch** 로 고릅니다.
4. Branch는 **main**, 폴더는 **/ (root)** 를 고르고 Save 합니다.
5. 1~2분 뒤 `https://marvinbaek.github.io/qr-game/` 가 열리면 배포된 것입니다.

이 사이트는 `/qr-game/` 경로 아래에서 돌아가도록 **상대 경로**만 씁니다.

## 게임 흐름

- QR을 찍으면 이 사이트로 들어옵니다.
- 처음이면 조 번호(1~12)를 고릅니다. 한 번 고르면 그 휴대폰에 저장됩니다.
- 코스 4: 단서 QR 4장을 모아 자루 번호를 찾습니다. 정답은 6입니다. 오답이면 20초 동안 다시 입력할 수 없습니다. 성공 화면에는 금고 번호가 나오지 않습니다.
- 코스 5: 표식 QR 12장입니다. 화면에는 문장 또는 사진과 글자만 나오고, 진짜·가짜와 성경 장절은 보이지 않습니다. 본문 카드와 비교해 진짜 글자 6개를 이야기 순서대로 이어 **사랑의예수님**을 입력합니다. 띄어쓰기는 무시합니다. 오답이면 코스 4와 같이 20초 대기합니다.

QR을 아직 인쇄하지 않았거나 시험할 때는 [pick.html](https://marvinbaek.github.io/qr-game/pick.html) 에서 열 수 있습니다. **지금은 번호로 열고, 나중에 QR로 대체됩니다.** 코스 4는 단서 1~4와 정답 입력, 코스 5는 표식 A~L과 정답 입력입니다. 표식 순서는 이야기 순서를 알려 주지 않습니다. 이미 연 항목은 그 휴대폰에 **열림**으로 표시됩니다.

진행 상황과 조 번호는 브라우저 `localStorage`에만 저장됩니다. 서버는 없습니다.

## 내용 수정

모든 게임 문구·정답·조각·PIN은 [`content/game.json`](content/game.json) 한 파일에서 고칩니다.

1. `content/game.json`을 수정합니다.
2. 저장소 루트에서 아래를 실행합니다.

```bash
python3 scripts/generate.py
```

3. 바뀐 파일을 커밋하고 `main`에 올립니다.

`generate.py`는 QR 주소에 쓰는 무작위 슬러그를 [`config/slugs.json`](config/slugs.json)에 보관합니다. 문구만 바꿀 때는 슬러그가 유지되므로 **이미 인쇄한 QR을 다시 뽑지 않아도** 됩니다.

슬러그를 새로 만들고 싶다면(주소가 바뀌므로 QR을 전부 다시 인쇄해야 합니다):

```bash
python3 scripts/generate.py --new-slugs
```

플레이어 화면이 읽는 파일은 [`js/config.js`](js/config.js)입니다. 정답과 조각은 해시·난독화되어 있어 소스를 그냥 열어 보는 것만으로는 바로 보이지 않습니다. 손으로 `js/config.js`를 고치지 마세요.

코스 5 완성 단어는 `fullCode`입니다. 기본값은 `사랑의예수님`입니다.

진행자 PIN도 `staffPin`에서 바꿉니다. 바꾼 뒤 반드시 `generate.py`를 다시 실행하세요.

## 인쇄

배포된 사이트에서 [print.html](https://marvinbaek.github.io/qr-game/print.html) 을 엽니다.

- 기본 주소는 `https://marvinbaek.github.io/qr-game/` 입니다. 다른 주소에 올렸다면 칸을 고치고 **다시 그리기**를 누릅니다.
- **한 장에 QR 하나**(벽면용) 또는 **한 장에 QR 둘**을 고를 수 있습니다.
- QR은 페이지 안의 라이브러리로 그려지며, 외부 CDN을 쓰지 않습니다.
- 각 장에는 코스 번호와 아주 작은 관리 코드만 있습니다. 코스 5 진짜·가짜는 관리 코드 말고는 같아 보여야 합니다.
- 인쇄 매수: 시작 1 + 코스 4 단서 4 + 코스 4 답 입력 1 + 코스 5 표식 12 + 코스 5 정답 1 = **19장**(한 장에 하나일 때). 코스 5 인쇄물에는 이야기 번호가 아니라 표식 A~L이 보입니다.

인쇄 대화상자에서 용지는 A4, 여백은 없음 또는 최소, 배경 그래픽은 켜는 것을 권합니다.

진행자 정답·배치표: [staff.html](https://marvinbaek.github.io/qr-game/staff.html)  
PIN을 넣으면 모든 QR의 관리 코드, 정체, 정답, 초기화 PIN이 나옵니다. 학생 화면에는 링크가 없고, 검색에도 안 잡히게 해 두었습니다.

통신이 끊길 때 종이 예비 카드: [cards.html](https://marvinbaek.github.io/qr-game/cards.html)

## 현장에서 시험하기

1. 휴대폰으로 시작 QR 또는 사이트 주소를 엽니다.
2. 조 번호를 고릅니다.
3. QR이 없으면 **번호로 열기** 또는 `pick.html`에서 단서·표식·정답을 누릅니다. 지금은 번호로 열고, 나중에 QR로 대체됩니다.
4. 코스 4 단서 QR을 찍어 단서 문장과 모은 칸이 보이는지 확인합니다.
5. 답 입력에서 `5`는 오답 안내와 20초 대기, `6`은 `정답! 이제 줄 세우기로 가세요`가 나와야 합니다. 금고 번호가 보이면 안 됩니다.
6. 코스 5 화면은 표식, 문장 또는 사진, 글자만 보여야 합니다. 이야기 번호, 장절, 진짜·가짜가 나오면 안 됩니다.
7. 코스 5 정답 입력에서 `사랑의 예수님`처럼 띄어 써도 정답이어야 하고, 성공 화면이 나와야 합니다. 표식과 이야기 순서의 대응은 진행자 정답지에만 있습니다.
8. 화면 맨 아래 **창고**를 다섯 번 누르고, 진행자 정답지의 PIN으로 초기화되는지 확인합니다.

컴퓨터에서 먼저 보려면 저장소 루트에서:

```bash
python3 -m http.server 8080
```

브라우저에서 `http://localhost:8080/` 로 엽니다. GitHub Pages와 같은 하위 경로를 흉내 내려면 상위 폴더에서 서버를 띄우고 `http://localhost:8080/qr-game/` 로 열면 됩니다.

## 초기화

조 휴대폰을 다음 조가 쓰기 전에 초기화합니다.

1. 플레이 화면 맨 아래 작은 **창고**를 다섯 번 누릅니다.
2. 진행자 정답지에 있는 PIN을 입력합니다.

PIN은 학생에게 알려 주지 마세요.

## 파일 안내

| 파일 | 역할 |
| --- | --- |
| `index.html` | 학생용 게임 |
| `pick.html` | QR 없이 번호로 같은 화면 열기 |
| `print.html` | A4 QR 인쇄 |
| `staff.html` | 진행자 정답·배치표 |
| `cards.html` | 통신 두절용 종이 카드 |
| `content/game.json` | 수정용 원본 내용 |
| `scripts/generate.py` | 슬러그·설정 다시 만들기 |
| `js/qrcode.js` | QR 그리기 라이브러리 (MIT, Kazuhiko Arase) |
