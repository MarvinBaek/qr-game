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


def load_json(path: Path) -> dict:
    with path.open(encoding="utf-8") as f:
        return json.load(f)


def dump_json(path: Path, data: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write("\n")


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
    fragments = game["course5"]["fragments"]
    fake_count = int(game["course5"]["fakeCount"])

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
    c5_items_spec = []
    for i, _frag in enumerate(fragments):
        c5_items_spec.append({"role": "real", "fragmentIndex": i})
    for i in range(fake_count):
        c5_items_spec.append({"role": "fake", "fakeIndex": i})

    c5 = []
    reuse_c5 = (
        isinstance(stored_c5, list)
        and len(stored_c5) == len(c5_items_spec)
        and not new_slugs
    )
    if reuse_c5:
        for item in stored_c5:
            used.add(item["slug"])
        c5 = stored_c5
    else:
        # Mix real/fake so print order does not reveal which are real.
        order = list(range(len(c5_items_spec)))
        rng = secrets.SystemRandom()
        rng.shuffle(order)
        for print_index, spec_index in enumerate(order):
            spec = dict(c5_items_spec[spec_index])
            spec["slug"] = random_slug(used)
            spec["admin"] = f"5-{print_index + 1:02d}"
            c5.append(spec)

    pick = ensure_pick(stored.get("pick") if stored else None, c4_clues, c4_answer, c5, new_slugs)

    slugs = {
        "pepper": pepper,
        "sackSalt": sack_salt,
        "pinSalt": pin_salt,
        "start": start,
        "c4answer": c4_answer,
        "c4clues": c4_clues,
        "c5": c5,
        "pick": pick,
    }
    dump_json(SLUGS_PATH, slugs)
    return slugs


def ensure_pick(stored_pick, c4_clues, c4_answer, c5, new_slugs: bool) -> dict:
    clue_by_id = {item["id"]: item for item in c4_clues}
    c5_by_slug = {item["slug"]: item for item in c5}

    def valid_stored(pick) -> bool:
        if not isinstance(pick, dict) or new_slugs:
            return False
        clues = pick.get("c4clues")
        c5_pick = pick.get("c5")
        if pick.get("c4answer") != c4_answer:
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
        for i, item in enumerate(c5_pick):
            slug = item.get("slug")
            if item.get("n") != i + 1 or slug not in c5_by_slug:
                return False
            seen_slugs.add(slug)
        return seen_slugs == set(c5_by_slug)

    if valid_stored(stored_pick):
        return stored_pick

    rng = secrets.SystemRandom()
    clue_ids = [item["id"] for item in c4_clues]
    rng.shuffle(clue_ids)
    c5_slugs = [item["slug"] for item in c5]
    rng.shuffle(c5_slugs)
    return {
        "c4clues": [
            {"n": i + 1, "id": clue_id, "slug": clue_by_id[clue_id]["slug"]}
            for i, clue_id in enumerate(clue_ids)
        ],
        "c4answer": c4_answer,
        "c5": [{"n": i + 1, "slug": slug} for i, slug in enumerate(c5_slugs)],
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
    clue_by_id = {c["id"]: c for c in game["course4"]["clues"]}
    for item in slugs["c4clues"]:
        clue = clue_by_id[item["id"]]
        add_spot(
            item["slug"],
            {"k": "c4c", "id": clue["id"], "n": clue["name"], "l": clue["line"]},
        )

    fragments = game["course5"]["fragments"]
    for item in slugs["c5"]:
        if item["role"] == "real":
            idx = int(item["fragmentIndex"])
            add_spot(item["slug"], {"k": "c5r", "i": idx, "f": fragments[idx]})
        else:
            add_spot(item["slug"], {"k": "c5f"})

    answer = str(game["course4"]["answer"]).strip()
    pin = str(game["staffPin"]).strip()

    player = {
        "pepper": pepper,
        "pinHash": sha256_hex(slugs["pinSalt"] + ":" + pin),
        "pinSalt": slugs["pinSalt"],
        "sackHash": sha256_hex(slugs["sackSalt"] + ":" + answer),
        "sackSalt": slugs["sackSalt"],
        "sackMin": int(game["course4"]["sackMin"]),
        "sackMax": int(game["course4"]["sackMax"]),
        "clueCount": len(game["course4"]["clues"]),
        "fragmentCount": len(fragments),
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
            "alreadySolved": game["course4"]["alreadySolved"],
        },
        "course5": {
            "courseLabel": game["course5"]["courseLabel"],
            "title": game["course5"]["title"],
            "intro": game["course5"]["intro"],
            "fake": game["course5"]["fake"],
            "realTitle": game["course5"]["realTitle"],
            "fragmentLabel": game["course5"]["fragmentLabel"],
            "progressLabel": game["course5"]["progressLabel"],
            "alreadyHave": game["course5"]["alreadyHave"],
            "completeTitle": game["course5"]["completeTitle"],
            "completeHint": game["course5"]["completeHint"],
            "fullCodePacked": obfuscate(
                game["course5"]["fullCode"], pepper, "full-code"
            ),
            "fragmentPacks": [
                obfuscate(frag, pepper, f"frag-{i}") for i, frag in enumerate(fragments)
            ],
        },
        "spots": spots,
        "pickPath": "pick.html",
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
    for item in slugs["c5"]:
        print_qrs.append(
            {
                "admin": item["admin"],
                "course": "코스 5",
                "url": join_url(base, item["slug"]),
                "slug": item["slug"],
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
                "kind": f"단서 · {clue['name']}",
                "place": "D 구역, 숨겨 두거나 형제 카드와 함께",
                "url": join_url(base, item["slug"]),
                "detail": f"{clue['name']}: “{clue['line']}”",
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
    real_n = 0
    fake_n = 0
    for item in slugs["c5"]:
        if item["role"] == "real":
            real_n += 1
            idx = int(item["fragmentIndex"])
            kind = f"진짜 {real_n} · 조각 {idx + 1}"
            detail = f"조각: {fragments[idx]}"
            place = "E 구역 벽면 (진짜)"
        else:
            fake_n += 1
            kind = f"가짜 {fake_n}"
            detail = game["course5"]["fake"]
            place = "E 구역 벽면 (가짜)"
        staff_rows.append(
            {
                "admin": item["admin"],
                "course": "코스 5",
                "kind": kind,
                "place": place,
                "url": join_url(base, item["slug"]),
                "detail": detail,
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
                "kind": f"단서 · {clue['name']}",
                "detail": f"{clue['name']}: “{clue['line']}”",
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
        if src["role"] == "real":
            idx = int(src["fragmentIndex"])
            kind = f"진짜 · 조각 {idx + 1}"
            detail = f"조각: {fragments[idx]}"
        else:
            kind = "가짜"
            detail = game["course5"]["fake"]
        pick_rows.append(
            {
                "course": "코스 5",
                "number": str(item["n"]),
                "kind": kind,
                "detail": detail,
                "admin": src["admin"],
            }
        )

    write_js(
        PICK_DATA_PATH,
        "PICK_DATA",
        {
            "c4clues": [{"n": item["n"], "slug": item["slug"]} for item in pick["c4clues"]],
            "c4answer": pick["c4answer"],
            "c5": [{"n": item["n"], "slug": item["slug"]} for item in pick["c5"]],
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
            "fragments": fragments,
            "notes": game["staffNotes"],
            "clues": game["course4"]["clues"],
            "rows": staff_rows,
            "pickRows": pick_rows,
            "pickUrl": join_url(base, None) + "pick.html",
            "baseUrl": base,
        },
        "Generated by scripts/generate.py — staff answers. Do not link from player pages.",
    )

    card_c5 = []
    for item in slugs["c5"]:
        if item["role"] == "real":
            idx = int(item["fragmentIndex"])
            back = f"진짜 · 조각 「{fragments[idx]}」"
        else:
            back = game["course5"]["fake"]
        card_c5.append({"admin": item["admin"], "back": back})

    write_js(
        CARDS_DATA_PATH,
        "CARDS_DATA",
        {
            "event": game["event"],
            "course4": game["course4"],
            "course5": {
                "title": game["course5"]["title"],
                "fake": game["course5"]["fake"],
                "fullCode": game["course5"]["fullCode"],
                "fragments": fragments,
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

    c5_real = sum(1 for x in slugs["c5"] if x["role"] == "real")
    c5_fake = sum(1 for x in slugs["c5"] if x["role"] == "fake")
    print("생성 완료")
    print(f"  시작 QR 1 + 코스4 {len(slugs['c4clues']) + 1} + 코스5 {len(slugs['c5'])} (진짜 {c5_real} · 가짜 {c5_fake})")
    print(f"  player: {PLAYER_CONFIG_PATH.relative_to(ROOT)}")
    print(f"  slugs:  {SLUGS_PATH.relative_to(ROOT)}")
    print("  내용을 바꿨다면 이 스크립트를 다시 실행하세요. 슬러그를 유지하므로 이미 인쇄한 QR은 그대로 쓸 수 있습니다.")
    if args.new_slugs:
        print("  --new-slugs: QR 주소가 모두 바뀌었습니다. print.html을 다시 인쇄하세요.")


if __name__ == "__main__":
    main()
