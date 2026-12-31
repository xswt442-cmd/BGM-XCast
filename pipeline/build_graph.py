#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Build compact, pre-aggregated Bangumi graph shards from a bangumi/Archive zip."""
from __future__ import annotations

import argparse
import collections
import datetime
import gzip
import hashlib
import io
import json
import os
import re
import sys
import zipfile
from typing import Any

HERE = os.path.dirname(os.path.abspath(__file__))
DEFAULT_POSITIONS = os.path.join(HERE, "positions.json")

SUBJECT_TYPE_MAP = {
    "book": 1,
    "anime": 2,
    "music": 3,
    "game": 4,
    "real": 6,
}

# Match only horizontal whitespace after '=' so empty fields never bleed into the next line.
RE_GENDER = re.compile(r"^\|[ \t]*性别[ \t]*=[ \t]*([^\r\n]*)$", re.MULTILINE)
RE_CN_NAME = re.compile(r"^\|[ \t]*简体中文名[ \t]*=[ \t]*([^\r\n]*)$", re.MULTILINE)

GENDER_FEMALE = {"女", "女性", "female", "Female", "♀"}
GENDER_MALE = {"男", "男性", "male", "Male", "♂"}

MINOR_ROLE_TYPE = 4  # 闲角
LEAD_ROLE_TYPE = 1   # 主角


def parse_infobox_gender(infobox: str) -> str:
    if not infobox:
        return ""
    m = RE_GENDER.search(infobox.replace("\r\n", "\n"))
    if not m:
        return ""
    raw = m.group(1).strip()
    if raw in GENDER_FEMALE:
        return "f"
    if raw in GENDER_MALE:
        return "m"
    return ""


def parse_infobox_cn_name(infobox: str) -> str:
    if not infobox:
        return ""
    m = RE_CN_NAME.search(infobox.replace("\r\n", "\n"))
    if not m:
        return ""
    return m.group(1).strip()


def sha256_file(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def load_positions(path: str) -> dict[str, Any]:
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def build_from_zip(
    zf: zipfile.ZipFile,
    subject_type: str,
    positions_data: dict[str, Any],
    version: str,
    archive_name: str,
    archive_sha256: str,
) -> tuple[dict[str, Any], dict[str, Any], dict[str, Any], dict[str, Any]]:
    if subject_type not in SUBJECT_TYPE_MAP:
        raise ValueError(f"Unsupported subject type: {subject_type}")
    subject_type_id = SUBJECT_TYPE_MAP[subject_type]
    valid_pos_ids = {int(k) for k in positions_data.get("positions", {}).keys()}

    # 1. Subjects
    subjects: dict[str, list[Any]] = {}
    subject_ids: set[int] = set()
    with zf.open("subject.jsonlines") as f:
        for line in f:
            if not line.strip():
                continue
            o = json.loads(line)
            if o.get("type") != subject_type_id:
                continue
            sid = int(o["id"])
            subject_ids.add(sid)
            name = o.get("name") or ""
            name_cn = o.get("name_cn") or name
            date = o.get("date") or ""
            year = int(date[:4]) if len(date) >= 4 and date[:4].isdigit() else 0
            score = o.get("score") or 0
            score_val = round(float(score), 2) if score and float(score) > 0 else 0
            nsfw = 1 if o.get("nsfw") else 0
            subjects[str(sid)] = [name_cn, name, year, score_val, nsfw]

    # 2. Subject-Characters: (sid, cid) -> smallest role type
    sc_role: dict[tuple[int, int], int] = {}
    with zf.open("subject-characters.jsonlines") as f:
        for line in f:
            if not line.strip():
                continue
            o = json.loads(line)
            sid = int(o["subject_id"])
            if sid not in subject_ids:
                continue
            cid = int(o["character_id"])
            rt = int(o.get("type") or 0)
            if rt <= 0:
                continue
            key = (sid, cid)
            prev = sc_role.get(key)
            if prev is None or rt < prev:
                sc_role[key] = rt

    # 3. Person-Characters: deduplicate (sid, pid, cid), join role type, pre-aggregate CV denominators
    cv_edges: dict[str, list[int]] = collections.defaultdict(list)
    cv_dub_all: dict[str, list[int]] = collections.defaultdict(list)
    cv_pids: set[int] = set()
    used_cids: set[int] = set()
    seen_pc: set[tuple[int, int, int]] = set()
    cv_tmp: dict[int, list[Any]] = collections.defaultdict(
        lambda: [set(), set(), 0, 0, set(), set(), 0]
    )
    cv_edge_count = 0

    with zf.open("person-characters.jsonlines") as f:
        for line in f:
            if not line.strip():
                continue
            o = json.loads(line)
            sid = int(o["subject_id"])
            if sid not in subject_ids:
                continue
            pid = int(o["person_id"])
            cid = int(o["character_id"])
            key = (sid, pid, cid)
            if key in seen_pc:
                continue
            rt = sc_role.get((sid, cid), 0)
            if rt <= 0:
                continue
            dub_type = int(o.get("type") or 0)
            seen_pc.add(key)
            sid_key = str(sid)
            cv_edges[sid_key].extend([pid, cid, rt])
            cv_dub_all[sid_key].append(dub_type)
            cv_pids.add(pid)
            used_cids.add(cid)
            cv_edge_count += 1

            st = cv_tmp[pid]
            st[4].add(sid)
            st[5].add(cid)
            st[6] += 1
            if rt != MINOR_ROLE_TYPE:
                st[0].add(sid)
                st[1].add(cid)
                st[2] += 1
                if rt == LEAD_ROLE_TYPE:
                    st[3] += 1

    # Sparse dub-type sidecar: only include subjects with at least one non-zero dub type.
    cv_dub: dict[str, list[int]] = {
        sid_key: dubs for sid_key, dubs in cv_dub_all.items() if any(dubs)
    }

    cv_den: dict[str, list[int]] = {
        str(pid): [len(st[0]), len(st[1]), st[2], st[3], len(st[4]), len(st[5]), st[6]]
        for pid, st in cv_tmp.items()
    }

    # 4. Subject-Persons: deduplicate (sid, pid, pos), keep only valid positions for subject_type
    staff_edges: dict[str, list[int]] = collections.defaultdict(list)
    staff_pids: set[int] = set()
    seen_sp: set[tuple[int, int, int]] = set()
    staff_edge_count = 0

    with zf.open("subject-persons.jsonlines") as f:
        for line in f:
            if not line.strip():
                continue
            o = json.loads(line)
            sid = int(o["subject_id"])
            if sid not in subject_ids:
                continue
            pos = int(o.get("position") or 0)
            if pos not in valid_pos_ids:
                continue
            pid = int(o["person_id"])
            key = (sid, pid, pos)
            if key in seen_sp:
                continue
            seen_sp.add(key)
            staff_edges[str(sid)].extend([pid, pos])
            staff_pids.add(pid)
            staff_edge_count += 1

    # 5. Persons dictionary (only referenced pids)
    all_pids = cv_pids | staff_pids
    persons: dict[str, list[Any]] = {}
    with zf.open("person.jsonlines") as f:
        for line in f:
            if not line.strip():
                continue
            o = json.loads(line)
            pid = int(o["id"])
            if pid not in all_pids:
                continue
            ib = o.get("infobox") or ""
            name = o.get("name") or ""
            cn_name = parse_infobox_cn_name(ib)
            ptype = int(o.get("type") or 0)
            gender = parse_infobox_gender(ib)
            career = o.get("career") or []
            is_seiyu = 1 if "seiyu" in career else 0
            persons[str(pid)] = [name, cn_name, ptype, gender, is_seiyu]

    # 6. Characters dictionary (CV-referenced cids only)
    characters: dict[str, str] = {}
    with zf.open("character.jsonlines") as f:
        for line in f:
            if not line.strip():
                continue
            o = json.loads(line)
            cid = int(o["id"])
            if cid not in used_cids:
                continue
            characters[str(cid)] = o.get("name") or ""

    generated_at = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    core_name = f"{subject_type}-core.json"
    staff_name = f"{subject_type}-staff.json"
    chars_name = f"{subject_type}-chars.json"

    manifest: dict[str, Any] = {
        "schemaVersion": 1,
        "subjectType": subject_type,
        "subjectTypeId": subject_type_id,
        "version": version,
        "generatedAt": generated_at,
        "archiveName": archive_name,
        "archiveSha256": archive_sha256,
        "stats": {
            "subjects": len(subjects),
            "persons": len(persons),
            "cvEdges": cv_edge_count,
            "staffEdges": staff_edge_count,
            "characters": len(characters),
        },
        "files": {
            "core": core_name,
            "staff": staff_name,
            "chars": chars_name,
        },
    }

    core_payload = {
        "manifest": manifest,
        "positions": positions_data,
        "subjects": subjects,
        "persons": persons,
        "cvDen": cv_den,
        "cvEdges": dict(cv_edges),
        "cvDub": cv_dub,
    }
    staff_payload = {
        "version": version,
        "staffEdges": dict(staff_edges),
    }
    chars_payload = {
        "version": version,
        "characters": characters,
    }
    return manifest, core_payload, staff_payload, chars_payload


def write_json(path: str, payload: dict[str, Any], also_gzip: bool = False) -> None:
    raw = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    with open(path, "wb") as f:
        f.write(raw)
    if also_gzip:
        gz = gzip.compress(raw, compresslevel=9)
        with open(path + ".gz", "wb") as f:
            f.write(gz)


def make_fixture_zip() -> bytes:
    """Build a deterministic in-memory Bangumi archive zip for CI and E2E tests."""
    buf = io.BytesIO()
    subjects = [
        {"id": 8, "type": 2, "name": "コードギアス 反逆のルルーシュR2", "name_cn": "Code Geass 反叛的鲁路修 R2", "date": "2008-04-06", "score": 8.2, "nsfw": False},
        {"id": 253, "type": 2, "name": "カウボーイビバップ", "name_cn": "星际牛仔", "date": "1998-04-03", "score": 9.1, "nsfw": False},
        {"id": 18635, "type": 2, "name": "ギルティクラウン", "name_cn": "罪恶王冠", "date": "2011-10-13", "score": 6.6, "nsfw": False},
        {"id": 328609, "type": 2, "name": "ぼっち・ざ・ろっく！", "name_cn": "孤独摇滚！", "date": "2022-10-08", "score": 8.4, "nsfw": False},
        {"id": 999001, "type": 4, "name": "Not Anime Game", "name_cn": "非动画游戏", "date": "2020-01-01", "score": 7.0, "nsfw": False},
    ]
    persons = [
        {"id": 4765, "type": 1, "name": "花澤香菜", "career": ["seiyu", "artist"], "infobox": "{{Infobox\n|简体中文名= 花泽香菜\n|性别= 女\n|生日= 1989年2月25日\n}}"},
        {"id": 3818, "type": 1, "name": "福山潤", "career": ["seiyu"], "infobox": "{{Infobox\n|简体中文名= 福山润\n|性别= 男\n|生日= 1978年11月26日\n}}"},
        {"id": 30858, "type": 1, "name": "長谷川育美", "career": ["seiyu"], "infobox": "{{Infobox\n|简体中文名= 长谷川育美\n|性别= 女\n|生日= 5月31日\n}}"},
        {"id": 185, "type": 1, "name": "谷口悟朗", "career": ["director"], "infobox": "{{Infobox\n|简体中文名= 谷口悟朗\n|性别= 男\n}}"},
        {"id": 389, "type": 1, "name": "大河内一楼", "career": ["writer"], "infobox": "{{Infobox\n|简体中文名= 大河内一楼\n|性别=\n|生日= 1968年3月28日\n}}"},
        {"id": 100, "type": 1, "name": "渡辺信一郎", "career": ["director"], "infobox": "{{Infobox\n|简体中文名= 渡边信一郎\n|性别= 男\n}}"},
        {"id": 189, "type": 2, "name": "サンライズ", "career": ["producer"], "infobox": "{{Infobox\n|简体中文名= 日升\n}}"},
        {"id": 32356, "type": 2, "name": "CloverWorks", "career": ["producer"], "infobox": "{{Infobox\n|简体中文名= CloverWorks\n}}"},
        {"id": 1286, "type": 2, "name": "Production I.G", "career": ["producer"], "infobox": "{{Infobox\n|简体中文名= Production I.G\n}}"},
    ]
    characters = [
        {"id": 1, "name": "ルルーシュ・ランペルージ"},
        {"id": 2, "name": "C.C."},
        {"id": 3, "name": "モブ騎士"},
        {"id": 4, "name": "スパイク"},
        {"id": 5, "name": "楪いのり"},
        {"id": 6, "name": "喜多郁代"},
        {"id": 7, "name": "天城カレン"},
    ]
    subject_characters = [
        {"subject_id": 8, "character_id": 1, "type": 1},
        {"subject_id": 8, "character_id": 2, "type": 1},
        {"subject_id": 8, "character_id": 3, "type": 4},
        {"subject_id": 253, "character_id": 4, "type": 1},
        {"subject_id": 18635, "character_id": 5, "type": 1},
        {"subject_id": 18635, "character_id": 7, "type": 2},
        {"subject_id": 328609, "character_id": 6, "type": 1},
        {"subject_id": 328609, "character_id": 3, "type": 4},
    ]
    person_characters = [
        {"subject_id": 8, "person_id": 3818, "character_id": 1},
        {"subject_id": 8, "person_id": 4765, "character_id": 2},
        {"subject_id": 8, "person_id": 4765, "character_id": 3},
        {"subject_id": 253, "person_id": 3818, "character_id": 4},
        {"subject_id": 18635, "person_id": 4765, "character_id": 5},
        {"subject_id": 18635, "person_id": 30858, "character_id": 7},
        {"subject_id": 328609, "person_id": 30858, "character_id": 6},
        {"subject_id": 328609, "person_id": 30858, "character_id": 3},
        {"subject_id": 8, "person_id": 4765, "character_id": 99999},  # orphan dropped
    ]
    subject_persons = [
        {"subject_id": 8, "person_id": 185, "position": 2},
        {"subject_id": 8, "person_id": 185, "position": 4},
        {"subject_id": 8, "person_id": 389, "position": 10},
        {"subject_id": 8, "person_id": 189, "position": 67},
        {"subject_id": 8, "person_id": 189, "position": 42},
        {"subject_id": 253, "person_id": 100, "position": 2},
        {"subject_id": 253, "person_id": 189, "position": 67},
        {"subject_id": 18635, "person_id": 389, "position": 10},
        {"subject_id": 18635, "person_id": 1286, "position": 67},
        {"subject_id": 328609, "person_id": 32356, "position": 67},
        {"subject_id": 8, "person_id": 185, "position": 4003},  # invalid pos dropped
    ]

    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for fname, rows in (
            ("subject.jsonlines", subjects),
            ("person.jsonlines", persons),
            ("character.jsonlines", characters),
            ("subject-characters.jsonlines", subject_characters),
            ("person-characters.jsonlines", person_characters),
            ("subject-persons.jsonlines", subject_persons),
        ):
            payload = "\n".join(json.dumps(r, ensure_ascii=False) for r in rows) + "\n"
            zf.writestr(fname, payload.encode("utf-8"))
    return buf.getvalue()


def main() -> int:
    parser = argparse.ArgumentParser(description="Build BGM-XCast offline graph shards.")
    parser.add_argument("--subject-type", default="anime", choices=sorted(SUBJECT_TYPE_MAP.keys()))
    parser.add_argument("--archive", help="Path to bangumi/Archive dump zip file")
    parser.add_argument("--fixture", action="store_true", help="Build deterministic fixture graph for CI/E2E")
    parser.add_argument("--positions", default=DEFAULT_POSITIONS, help="Path to positions.json")
    parser.add_argument("--out", required=True, help="Output directory")
    parser.add_argument("--version", default="", help="Override version label")
    parser.add_argument("--gzip", action="store_true", help="Also write .json.gz files for release uploads")
    args = parser.parse_args()

    if not args.archive and not args.fixture:
        parser.error("Provide either --archive <zip> or --fixture")

    positions_data = load_positions(args.positions)
    os.makedirs(args.out, exist_ok=True)

    if args.fixture:
        raw_zip = make_fixture_zip()
        archive_name = "fixture"
        archive_sha = hashlib.sha256(raw_zip).hexdigest()
        version = args.version or "fixture-v1"
        with zipfile.ZipFile(io.BytesIO(raw_zip)) as zf:
            manifest, core, staff, chars = build_from_zip(
                zf, args.subject_type, positions_data, version, archive_name, archive_sha
            )
    else:
        archive_name = os.path.basename(args.archive)
        archive_sha = sha256_file(args.archive)
        version = args.version or re.sub(r"^dump-|\.zip$", "", archive_name)
        with zipfile.ZipFile(args.archive) as zf:
            manifest, core, staff, chars = build_from_zip(
                zf, args.subject_type, positions_data, version, archive_name, archive_sha
            )

    write_json(os.path.join(args.out, "manifest.json"), manifest, also_gzip=False)
    write_json(os.path.join(args.out, manifest["files"]["core"]), core, also_gzip=args.gzip)
    write_json(os.path.join(args.out, manifest["files"]["staff"]), staff, also_gzip=args.gzip)
    write_json(os.path.join(args.out, manifest["files"]["chars"]), chars, also_gzip=args.gzip)

    print(json.dumps(manifest, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
