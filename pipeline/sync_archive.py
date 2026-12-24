#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Fetch latest bangumi/Archive dump, verify sha256, and build gzipped graph shards."""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import subprocess
import sys
import urllib.request

LATEST_URL = "https://raw.githubusercontent.com/bangumi/Archive/master/aux/latest.json"
HERE = os.path.dirname(os.path.abspath(__file__))


def fetch_json(url: str) -> dict:
    req = urllib.request.Request(url, headers={"User-Agent": "bgm-xcast-sync/1.0"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)


def download_file(url: str, dest: str) -> str:
    h = hashlib.sha256()
    req = urllib.request.Request(url, headers={"User-Agent": "bgm-xcast-sync/1.0"})
    with urllib.request.urlopen(req, timeout=300) as r, open(dest, "wb") as f:
        while True:
            chunk = r.read(1024 * 1024)
            if not chunk:
                break
            h.update(chunk)
            f.write(chunk)
    return h.hexdigest()


def main() -> int:
    parser = argparse.ArgumentParser(description="Sync latest bangumi/Archive and build graph shards.")
    parser.add_argument("--out", required=True, help="Output directory for manifest.json and .json.gz")
    parser.add_argument("--work-dir", default=os.path.join(HERE, "_tmp"), help="Temp dir for archive download")
    parser.add_argument("--subject-type", default="anime")
    parser.add_argument("--current-manifest", help="Optional path or URL to current manifest.json")
    parser.add_argument("--force", action="store_true", help="Rebuild even if archive version matches")
    args = parser.parse_args()

    latest = fetch_json(LATEST_URL)
    archive_name = latest["name"]
    download_url = latest["browser_download_url"]
    expected_digest = (latest.get("digest") or "").removeprefix("sha256:")

    if not args.force and args.current_manifest:
        try:
            if args.current_manifest.startswith("http"):
                cur = fetch_json(args.current_manifest)
            elif os.path.isfile(args.current_manifest):
                with open(args.current_manifest, encoding="utf-8") as f:
                    cur = json.load(f)
            else:
                cur = None
            if cur and cur.get("archiveName") == archive_name:
                print(f"UP_TO_DATE {archive_name}")
                return 0
        except Exception as exc:
            print(f"Note: could not read current manifest ({exc}); proceeding with build.", file=sys.stderr)

    os.makedirs(args.work_dir, exist_ok=True)
    zip_path = os.path.join(args.work_dir, archive_name)
    print(f"Downloading {download_url} -> {zip_path}", flush=True)
    actual_sha = download_file(download_url, zip_path)
    if expected_digest and actual_sha != expected_digest:
        raise RuntimeError(f"SHA256 mismatch: expected {expected_digest}, got {actual_sha}")

    build_script = os.path.join(HERE, "build_graph.py")
    cmd = [
        sys.executable,
        build_script,
        "--subject-type",
        args.subject_type,
        "--archive",
        zip_path,
        "--out",
        args.out,
        "--gzip",
    ]
    subprocess.run(cmd, check=True)
    print(f"BUILT {archive_name}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
