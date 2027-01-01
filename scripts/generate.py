#!/usr/bin/env python3
"""Generate unguessable QR slugs and obfuscated player config.

Edit content/game.json, then run:

    python3 scripts/generate.py

Keep existing slugs (printed QR codes stay valid):

    python3 scripts/generate.py

Create brand-new slugs (reprint every QR afterwards):

    python3 scripts/generate.py --new-slugs
"""

from __future__ import annotations

import argparse
import base64
import hashlib
import json
import re
import secrets
import string
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CONTENT_PATH = ROOT / "content" / "game.json"
SLUGS_PATH = ROOT / "config" / "slugs.json"
PLAYER_CONFIG_PATH = ROOT / "js" / "config.js"
STAFF_DATA_PATH = ROOT / "js" / "staff-data.js"
PRINT_DATA_PATH = ROOT / "js" / "print-data.js"
CARDS_DATA_PATH = ROOT / "js" / "cards-data.js"
PICK_DATA_PATH = ROOT / "js" / "pick-data.js"

SLUG_ALPHABET = string.ascii_lowercase + string.digits
SLUG_LENGTH = 14
HTML_PAGES = (
    "index.html",
    "course4.html",
    "course5.html",
    "404.html",
    "pick.html",
    "print.html",
    "staff.html",
    "cards.html",
)
ASSET_REF = re.compile(
    r"""(?P<attr>href|src)=(?P<quote>["'])(?P<path>(?:css|js)/[^"'?]+)(?:\?v=[^"']*)?(?P=quote)"""
)


def load_json(path: Path) -> dict:
    with path.open(encoding="utf-8") as f:
        return json.load(f)


def dump_json(path: Path, data: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write("\n")


def asset_version(rel_path: str) -> str:
    data = (ROOT / rel_path).read_bytes()
    return hashlib.sha256(data).hexdigest()[:8]


def bust_html_assets() -> None:
    """Point CSS/JS tags at ?v=<content hash> so a deploy is not stuck in cache."""
    for name in HTML_PAGES:
        path = ROOT / name
        if not path.exists():
            continue
        text = path.read_text(encoding="utf-8")

        def replace(match: re.Match[str]) -> str:
            rel = match.group("path")
            asset = ROOT / rel
            if not asset.is_file():
                return match.group(0)
            version = asset_version(rel)
            quote = match.group("quote")
            return f"{match.group('attr')}={quote}{rel}?v={version}{quote}"

        updated = ASSET_REF.sub(replace, text)
        if updated != text:
            path.write_text(updated, encoding="utf-8")


def write_js(path: Path, global_name: str, data: dict, banner: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    payload = json.dumps(data, ensure_ascii=False, indent=2)
    text = f"/* {banner} */\nwindow.{global_name} = {payload};\n"
    path.write_text(text, encoding="utf-8")


def random_slug(existing: set[str]) -> str:
    while True:
        slug = "".join(secrets.choice(SLUG_ALPHABET) for _ in range(SLUG_LENGTH))
        if slug not in existing and not slug.isdigit():
            existing.add(slug)
            return slug


def sha256_hex(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def keystream(pepper: str, slug: str, length: int) -> bytes:
    out = bytearray()
    counter = 0
    while len(out) < length:
        block = hashlib.sha256(f"{pepper}:{slug}:{counter}".encode("utf-8")).digest()
        out.extend(block)
        counter += 1
    return bytes(out[:length])


def obfuscate(text: str, pepper: str, slug: str) -> str:
    data = text.encode("utf-8")
    stream = keystream(pepper, slug, len(data))
    xored = bytes(b ^ stream[i] for i, b in enumerate(data))
    return base64.b64encode(xored).decode("ascii")


def normalize_base_url(url: str) -> str:
    url = (url or "").strip()
    if not url:
        url = "https://marvinbaek.github.io/qr-game/"
    if not url.endswith("/"):
        url += "/"
    return url


def join_url(base: str, slug: str | None) -> str:
    base = normalize_base_url(base)
    if not slug:
        return base
    return f"{base}?q={slug}"


def ensure_slugs(game: dict, new_slugs: bool) -> dict:
    clues = game["course4"]["clues"]
    c5_items = game["course5"]["items"]

    stored = {}
    if SLUGS_PATH.exists() and not new_slugs:
        stored = load_json(SLUGS_PATH)

    used: set[str] = set()

    def take(key_path: list, factory):
        node = stored
        for key in key_path[:-1]:
            node = node.get(key, {}) if isinstance(node, dict) else {}
        last = key_path[-1]
        value = node.get(last) if isinstance(node, dict) else None
        if isinstance(value, str) and value and not new_slugs:
            used.add(value)
            return value
        return factory()

    pepper = stored.get("pepper") if stored and not new_slugs else None
    sack_salt = stored.get("sackSalt") if stored and not new_slugs else None
    pin_salt = stored.get("pinSalt") if stored and not new_slugs else None
    if not pepper:
        pepper = secrets.token_hex(16)
    if not sack_salt:
        sack_salt = secrets.token_hex(8)
    if not pin_salt:
        pin_salt = secrets.token_hex(8)

    start = stored.get("start") if stored and not new_slugs else None
    if not start:
        start = random_slug(used)
    else:
        used.add(start)

    c4_answer = stored.get("c4answer") if stored and not new_slugs else None
    if not c4_answer:
        c4_answer = random_slug(used)
    else:
        used.add(c4_answer)

    c5_answer = stored.get("c5answer") if stored and not new_slugs else None
    if not c5_answer:
        c5_answer = random_slug(used)
    else:
        used.add(c5_answer)

    word_salt = stored.get("wordSalt") if stored and not new_slugs else None
    if not word_salt:
        word_salt = secrets.token_hex(8)

    stored_clues = stored.get("c4clues") if stored else None
    c4_clues = []
    for i, clue in enumerate(clues):
        slug = None
        admin = f"4-{i + 1}"
        if (
            isinstance(stored_clues, list)
            and i < len(stored_clues)
            and not new_slugs
            and stored_clues[i].get("id") == clue["id"]
            and stored_clues[i].get("slug")
        ):
            slug = stored_clues[i]["slug"]
            used.add(slug)
            admin = stored_clues[i].get("admin", admin)
        if not slug:
            slug = random_slug(used)
        c4_clues.append({"id": clue["id"], "slug": slug, "admin": admin})

    stored_c5 = stored.get("c5") if stored else None
    c5 = []
    reuse_c5 = (
        isinstance(stored_c5, list)
        and len(stored_c5) == len(c5_items)
        and not new_slugs
        and all(stored_c5[i].get("n") == c5_items[i]["n"] and stored_c5[i].get("slug") for i in range(len(c5_items)))
    )
    if reuse_c5:
        for item in stored_c5:
            used.add(item["slug"])
        c5 = stored_c5
    else:
        for spec in c5_items:
            c5.append(
                {
                    "n": spec["n"],
                    "role": spec["role"],
                    "slug": random_slug(used),
                    "admin": f"5-{int(spec['n']):02d}",
                }
            )

    numbers = list(range(1, len(c5) + 1))
    have_numbers = all(str(item.get("label", "")).isdigit() for item in c5)
    label_set = {int(item["label"]) for item in c5} if have_numbers else set()
    if (not have_numbers) or label_set != set(numbers) or new_slugs:
        assign_c5_numbers(c5, game["course5"]["items"])

    pick = ensure_pick(stored.get("pick") if stored else None, c4_clues, c4_answer, c5, c5_answer, new_slugs)

    slugs = {
        "pepper": pepper,
        "sackSalt": sack_salt,
        "wordSalt": word_salt,
        "pinSalt": pin_salt,
        "start": start,
        "c4answer": c4_answer,
        "c5answer": c5_answer,
        "c4clues": c4_clues,
        "c5": c5,
        "pick": pick,
    }
    dump_json(SLUGS_PATH, slugs)
    return slugs


def assign_c5_numbers(c5: list, specs: list) -> None:
    numbers = list(range(1, len(c5) + 1))
    real_story = [int(spec["n"]) for spec in specs if spec["role"] == "real"]
    rng = secrets.SystemRandom()
    chosen = None
    for _ in range(400):
        shuffled = numbers[:]
        rng.shuffle(shuffled)
        mapping = {int(item["n"]): num for item, num in zip(c5, shuffled)}
        if any(mapping[n] == n for n in mapping):
            continue
        real_visible = [mapping[n] for n in real_story]
        if real_visible == sorted(real_visible):
            continue
        chosen = shuffled
        break
    if chosen is None:
        chosen = numbers[:]
        rng.shuffle(chosen)
    for item, num in zip(c5, chosen):
        item["label"] = num


def ensure_pick(stored_pick, c4_clues, c4_answer, c5, c5_answer, new_slugs: bool) -> dict:
    clue_by_id = {item["id"]: item for item in c4_clues}
    c5_by_slug = {item["slug"]: item for item in c5}

    def valid_stored(pick) -> bool:
        if not isinstance(pick, dict) or new_slugs:
            return False
        clues = pick.get("c4clues")
        c5_pick = pick.get("c5")
        if pick.get("c4answer") != c4_answer or pick.get("c5answer") != c5_answer:
            return False
        try:
            c5_pick_labels = [int(item.get("n") or item.get("label") or 0) for item in (pick.get("c5") or [])]
            stored_labels = [int(item.get("label")) for item in c5]
        except (TypeError, ValueError):
            return False
        if sorted(c5_pick_labels) != sorted(stored_labels):
            return False
        if not isinstance(clues, list) or len(clues) != len(c4_clues):
            return False
        if not isinstance(c5_pick, list) or len(c5_pick) != len(c5):
            return False
        seen_ids = set()
        for i, item in enumerate(clues):
            if item.get("n") != i + 1 or item.get("id") not in clue_by_id:
                return False
            if item.get("slug") != clue_by_id[item["id"]]["slug"]:
                return False
            seen_ids.add(item["id"])
        if seen_ids != set(clue_by_id):
            return False
        seen_slugs = set()
        labels_in_order = sorted(int(item.get("label")) for item in c5)
        for i, item in enumerate(c5_pick):
            slug = item.get("slug")
            try:
                visible = int(item.get("n") or item.get("label") or 0)
                mapped = int(c5_by_slug[slug].get("label"))
            except (TypeError, ValueError, KeyError):
                return False
            if visible != labels_in_order[i] or slug not in c5_by_slug:
                return False
            if mapped != visible:
                return False
            seen_slugs.add(slug)
        return seen_slugs == set(c5_by_slug)

    if valid_stored(stored_pick):
        return stored_pick

    return {
        "c4clues": [
            {"n": i + 1, "id": item["id"], "slug": item["slug"]}
            for i, item in enumerate(c4_clues)
        ],
        "c4answer": c4_answer,
        "c5answer": c5_answer,
        "c5": [
            {"n": int(item["label"]), "slug": item["slug"]}
            for item in sorted(c5, key=lambda row: int(row["label"]))
        ],
    }


def build_outputs(game: dict, slugs: dict) -> None:
    pepper = slugs["pepper"]
    spots = {}

    def add_spot(slug: str, payload: dict) -> None:
        packed = dict(payload)
        packed["z"] = secrets.token_hex(3)
        spots[slug] = obfuscate(json.dumps(packed, ensure_ascii=False, separators=(",", ":")), pepper, slug)

    add_spot(slugs["start"], {"k": "start"})
    add_spot(
        slugs["c4answer"],
        {
            "k": "c4a",
        },
    )
    add_spot(slugs["c5answer"], {"k": "c5a"})
    clue_by_id = {c["id"]: c for c in game["course4"]["clues"]}
    for item in slugs["c4clues"]:
        clue = clue_by_id[item["id"]]
        add_spot(
            item["slug"],
            {"k": "c4c", "id": clue["id"], "n": clue["name"], "l": clue["line"]},
        )

    c5_by_n = {int(item["n"]): item for item in game["course5"]["items"]}
    for item in slugs["c5"]:
        spec = c5_by_n[int(item["n"])]
        add_spot(
            item["slug"],
            {
                "k": "c5",
                "label": str(item["label"]),
                "letter": spec["letter"],
                "text": spec.get("text") or "",
                "img": spec.get("image") or "",
            },
        )

    answer = str(game["course4"]["answer"]).strip()
    word = "".join(str(game["course5"]["fullCode"]).split())
    pin = str(game["staffPin"]).strip()

    player = {
        "pepper": pepper,
        "pinHash": sha256_hex(slugs["pinSalt"] + ":" + pin),
        "pinSalt": slugs["pinSalt"],
        "sackHash": sha256_hex(slugs["sackSalt"] + ":" + answer),
        "sackSalt": slugs["sackSalt"],
        "wordHash": sha256_hex(slugs["wordSalt"] + ":" + word),
        "wordSalt": slugs["wordSalt"],
        "sackMin": int(game["course4"]["sackMin"]),
        "sackMax": int(game["course4"]["sackMax"]),
        "clueCount": len(game["course4"]["clues"]),
        "c5Count": len(game["course5"]["items"]),
        "event": game["event"],
        "ui": game["ui"],
        "course4": {
            "courseLabel": game["course4"]["courseLabel"],
            "title": game["course4"]["title"],
            "intro": game["course4"]["intro"],
            "progressLabel": game["course4"]["progressLabel"],
            "answerTitle": game["course4"]["answerTitle"],
            "answerHint": game["course4"]["answerHint"],
            "answerPlaceholder": game["course4"]["answerPlaceholder"],
            "answerSubmit": game["course4"]["answerSubmit"],
            "success": game["course4"]["success"],
            "fail": game["course4"]["fail"],
            "waitSeconds": int(game["course4"].get("waitSeconds") or 20),
            "alreadySolved": game["course4"]["alreadySolved"],
        },
        "course5": {
            "courseLabel": game["course5"]["courseLabel"],
            "title": game["course5"]["title"],
            "intro": game["course5"]["intro"],
            "judgeHint": game["course5"]["judgeHint"],
            "letterLabel": game["course5"]["letterLabel"],
            "progressLabel": game["course5"]["progressLabel"],
            "answerTitle": game["course5"]["answerTitle"],
            "answerHint": game["course5"]["answerHint"],
            "answerPlaceholder": game["course5"]["answerPlaceholder"],
            "answerSubmit": game["course5"]["answerSubmit"],
            "success": game["course5"]["success"],
            "fail": game["course5"]["fail"],
            "waitSeconds": int(game["course5"].get("waitSeconds") or 20),
            "alreadySolved": game["course5"]["alreadySolved"],
            "tilesHint": game["course5"]["tilesHint"],
            "tilesClear": game["course5"]["tilesClear"],
            "emptyHint": game["course5"]["emptyHint"],
        },
        "spots": spots,
        "c4Answer": slugs["c4answer"],
        "c5Answer": slugs["c5answer"],
        "c4Menu": [{"n": item["n"], "id": item["id"], "slug": item["slug"]} for item in slugs["pick"]["c4clues"]],
        "c5Menu": [{"n": int(item["n"]), "slug": item["slug"]} for item in slugs["pick"]["c5"]],
    }
    write_js(
        PLAYER_CONFIG_PATH,
        "GAME_CONFIG",
        player,
        "Generated by scripts/generate.py — do not edit by hand. Edit content/game.json and regenerate.",
    )

    base = normalize_base_url(game["baseUrl"])
    print_qrs = [
        {
            "admin": "시작",
            "course": "시작",
            "url": join_url(base, slugs["start"]),
            "slug": slugs["start"],
        }
    ]
    for item in slugs["c4clues"]:
        print_qrs.append(
            {
                "admin": item["admin"],
                "course": "코스 4",
                "url": join_url(base, item["slug"]),
                "slug": item["slug"],
            }
        )
    print_qrs.append(
        {
            "admin": "4-답",
            "course": "코스 4",
            "url": join_url(base, slugs["c4answer"]),
            "slug": slugs["c4answer"],
        }
    )
    for item in sorted(slugs["c5"], key=lambda row: int(row["label"])):
        print_qrs.append(
            {
                "admin": str(item["label"]),
                "course": f"코스 5 · {item['label']}",
                "url": join_url(base, item["slug"]),
                "slug": item["slug"],
            }
        )
    print_qrs.append(
        {
            "admin": "5-답",
            "course": "코스 5",
            "url": join_url(base, slugs["c5answer"]),
            "slug": slugs["c5answer"],
        }
    )

    write_js(
        PRINT_DATA_PATH,
        "PRINT_DATA",
        {
            "baseUrl": base,
            "eventTitle": game["event"]["title"],
            "qrs": print_qrs,
        },
        "Generated by scripts/generate.py — print sheet URLs only, no answers.",
    )

    staff_rows = [
        {
            "admin": "시작",
            "course": "시작",
            "kind": "시작 화면 (조 번호 선택)",
            "place": "입구 또는 조별 출발 안내",
            "url": join_url(base, slugs["start"]),
            "detail": "첫 스캔 시 조 번호(1~12)를 고릅니다.",
        }
    ]
    for item in slugs["c4clues"]:
        clue = clue_by_id[item["id"]]
        staff_rows.append(
            {
                "admin": item["admin"],
                "course": "코스 4",
                "kind": clue["name"],
                "place": "D 구역 단서 QR",
                "url": join_url(base, item["slug"]),
                "detail": clue["line"],
            }
        )
    staff_rows.append(
        {
            "admin": "4-답",
            "course": "코스 4",
            "kind": "자루 번호 입력",
            "place": "D 구역 진행 테이블",
            "url": join_url(base, slugs["c4answer"]),
            "detail": f"정답 {answer}번 자루. 성공 문구에 금고 번호를 넣지 않습니다.",
        }
    )
    for item in sorted(slugs["c5"], key=lambda row: int(row["label"])):
        spec = c5_by_n[int(item["n"])]
        kind = "진짜" if spec["role"] == "real" else "가짜"
        shown = spec["text"] if spec.get("text") else "사진"
        detail = f"{shown} · 글자 {spec['letter']} · {spec['verse']}"
        if spec.get("why"):
            detail += f" · {spec['why']}"
        staff_rows.append(
            {
                "admin": str(item["label"]),
                "course": "코스 5",
                "kind": f"번호 {item['label']} · 이야기 {spec['n']} · {kind}",
                "place": "E 구역 벽면",
                "url": join_url(base, item["slug"]),
                "detail": detail,
            }
        )
    staff_rows.append(
        {
            "admin": "5-답",
            "course": "코스 5",
            "kind": "단어 입력",
            "place": "E 구역 진행 테이블",
            "url": join_url(base, slugs["c5answer"]),
            "detail": f"정답 {game['course5']['fullCode']}. 띄어쓰기는 무시합니다.",
        }
    )

    pick = slugs["pick"]
    pick_rows = []
    slug_clue_by_id = {item["id"]: item for item in slugs["c4clues"]}
    for item in pick["c4clues"]:
        clue = clue_by_id[item["id"]]
        pick_rows.append(
            {
                "course": "코스 4",
                "number": f"단서 {item['n']}",
                "kind": clue["name"],
                "detail": clue["line"],
                "admin": slug_clue_by_id[item["id"]]["admin"],
            }
        )
    pick_rows.append(
        {
            "course": "코스 4",
            "number": "정답 입력",
            "kind": "자루 번호 입력",
            "detail": f"정답 {answer}번 자루",
            "admin": "4-답",
        }
    )
    c5_by_slug = {item["slug"]: item for item in slugs["c5"]}
    for item in pick["c5"]:
        src = c5_by_slug[item["slug"]]
        spec = c5_by_n[int(src["n"])]
        kind = "진짜" if spec["role"] == "real" else "가짜"
        shown = spec["text"] if spec.get("text") else "사진"
        pick_rows.append(
            {
                "course": "코스 5",
                "number": str(item["n"]),
                "kind": f"이야기 {spec['n']} · {kind}",
                "detail": f"{shown} · 글자 {spec['letter']} · {spec['verse']}",
                "admin": str(src["label"]),
            }
        )

    write_js(
        PICK_DATA_PATH,
        "PICK_DATA",
        {
            "c4clues": [{"n": item["n"], "slug": item["slug"]} for item in pick["c4clues"]],
            "c4answer": pick["c4answer"],
            "c5": [{"n": int(item["n"]), "slug": item["slug"]} for item in pick["c5"]],
            "c5answer": pick["c5answer"],
        },
        "Generated by scripts/generate.py — number picker slug map only, no answers.",
    )

    write_js(
        STAFF_DATA_PATH,
        "STAFF_DATA",
        {
            "event": game["event"],
            "staffPin": pin,
            "answer": answer,
            "fullCode": game["course5"]["fullCode"],
            "fragments": [c5_by_n[n]["letter"] for n in sorted(c5_by_n) if c5_by_n[n]["role"] == "real"],
            "notes": game["staffNotes"],
            "clues": game["course4"]["clues"],
            "rows": staff_rows,
            "pickRows": pick_rows,
            "pickUrl": join_url(base, None),
            "course4Url": join_url(base, None) + "course4.html",
            "course5Url": join_url(base, None) + "course5.html",
            "baseUrl": base,
        },
        "Generated by scripts/generate.py — staff answers. Do not link from player pages.",
    )

    card_c5 = []
    for item in sorted(slugs["c5"], key=lambda row: int(row["label"])):
        spec = c5_by_n[int(item["n"])]
        shown = spec["text"] if spec.get("text") else "사진 카드"
        card_c5.append(
            {
                "admin": str(item["label"]),
                "label": str(item["label"]),
                "n": spec["n"],
                "letter": spec["letter"],
                "text": shown,
                "image": spec.get("image") or "",
                "role": "진짜" if spec["role"] == "real" else "가짜",
            }
        )

    write_js(
        CARDS_DATA_PATH,
        "CARDS_DATA",
        {
            "event": game["event"],
            "course4": game["course4"],
            "course5": {
                "title": game["course5"]["title"],
                "fullCode": game["course5"]["fullCode"],
            },
            "c5cards": card_c5,
            "answer": answer,
        },
        "Generated by scripts/generate.py — paper backup cards.",
    )


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate QR slugs and site config")
    parser.add_argument(
        "--new-slugs",
        action="store_true",
        help="Discard saved slugs and create new ones (reprint all QR sheets)",
    )
    args = parser.parse_args()

    if not CONTENT_PATH.exists():
        raise SystemExit(f"Missing {CONTENT_PATH}")

    game = load_json(CONTENT_PATH)
    slugs = ensure_slugs(game, new_slugs=args.new_slugs)
    build_outputs(game, slugs)
    bust_html_assets()

    c5_real = sum(1 for x in game["course5"]["items"] if x["role"] == "real")
    c5_fake = sum(1 for x in game["course5"]["items"] if x["role"] == "fake")
    print("생성 완료")
    print(f"  시작 QR 1 + 코스4 {len(slugs['c4clues']) + 1} + 코스5 {len(slugs['c5'])} (진짜 {c5_real} · 가짜 {c5_fake})")
    print(f"  player: {PLAYER_CONFIG_PATH.relative_to(ROOT)}")
    print(f"  slugs:  {SLUGS_PATH.relative_to(ROOT)}")
    print("  내용을 바꿨다면 이 스크립트를 다시 실행하세요. 슬러그를 유지하므로 이미 인쇄한 QR은 그대로 쓸 수 있습니다.")
    if args.new_slugs:
        print("  --new-slugs: QR 주소가 모두 바뀌었습니다. print.html을 다시 인쇄하세요.")


if __name__ == "__main__":
    main()
