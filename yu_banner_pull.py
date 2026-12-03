# /// script
# requires-python = ">=3.10"
# dependencies = ["httpx>=0.27"]
# ///
"""
Pull every section for one or more terms from YU's Banner 9 class search into
JSON files that the schedule builder page can load.

    uv run yu_banner_pull.py                 # list terms, pick one interactively
    uv run yu_banner_pull.py 202701          # pull a specific term code
    uv run yu_banner_pull.py 202701 -d       # also fetch course descriptions (slower)
    uv run yu_banner_pull.py --latest        # newest term, no prompt (for CI)
    uv run yu_banner_pull.py 202609 202701 --out-dir data   # several terms + data/terms.json index
    uv run yu_banner_pull.py 202701 -d --desc-cache cache   # reuse descriptions < 24h old (cache/<term>.json)

Output: yu-<term>.json  ({"term", "termDesc", "fetched", "partsOfTerm": {code: description}, "sections": [...raw Banner records...]})
"""

from __future__ import annotations

import argparse
import html
import json
import os
import random
import re
import string
import sys
import time
from datetime import datetime, timezone

import httpx

BASE = "https://banner.oci.yu.edu/StudentRegistrationSsb/ssb"
PAGE = 500


def session_id() -> str:
    return "".join(random.choices(string.ascii_lowercase + string.digits, k=5)) + str(int(time.time() * 1000))


def get_terms(c: httpx.Client, n: int = 30) -> list[dict]:
    r = c.get(f"{BASE}/classSearch/getTerms", params={"searchTerm": "", "offset": 1, "max": n})
    r.raise_for_status()
    return r.json()


def pick_term(c: httpx.Client) -> tuple[str, str]:
    terms = get_terms(c)
    for i, t in enumerate(terms):
        print(f"  [{i}] {t['code']}  {t['description']}")
    choice = input("Term number or code: ").strip()
    if choice.isdigit() and int(choice) < len(terms):
        t = terms[int(choice)]
    else:
        t = next((t for t in terms if t["code"] == choice), None)
        if not t:
            sys.exit(f"Unknown term {choice!r}")
    return t["code"], t["description"]


def select_term(c: httpx.Client, term: str, uid: str) -> None:
    # Prime the session cookie, then bind the term to it.
    c.get(f"{BASE}/term/termSelection", params={"mode": "search"})
    r = c.post(
        f"{BASE}/term/search",
        params={"mode": "search"},
        data={"term": term, "studyPath": "", "studyPathText": "", "startDatepicker": "", "endDatepicker": "", "uniqueSessionId": uid},
    )
    r.raise_for_status()
    # Clear any filters left on this session (matters when switching terms).
    c.post(f"{BASE}/classSearch/resetDataForm")


def fetch_sections(c: httpx.Client, term: str, uid: str) -> list[dict]:
    out: list[dict] = []
    offset = 0
    while True:
        r = c.get(
            f"{BASE}/searchResults/searchResults",
            params={
                "txt_term": term, "startDatepicker": "", "endDatepicker": "", "uniqueSessionId": uid,
                "pageOffset": offset, "pageMaxSize": PAGE, "sortColumn": "subjectDescription", "sortDirection": "asc",
            },
        )
        r.raise_for_status()
        body = r.json()
        if not body.get("success", True) and not body.get("data"):
            sys.exit(f"Banner refused the search: {body}")
        data = body.get("data") or []
        out.extend(data)
        total = body.get("totalCount", len(out))
        print(f"  {len(out)}/{total} sections", file=sys.stderr)
        offset += PAGE
        if not data or offset >= total:
            return out
        time.sleep(0.5)


def fetch_parts_of_term(c: httpx.Client, term: str) -> dict[str, str]:
    """Part-of-term code → description (e.g. "YC1" → "Yeshiva College Full Session …"). Optional: {} on failure."""
    try:
        r = c.get(f"{BASE}/classSearch/get_partOfTerm", params={"searchTerm": "", "term": term, "offset": 1, "max": 500})
        r.raise_for_status()
        return {p["code"]: p["description"] for p in r.json()}
    except (httpx.HTTPError, ValueError, KeyError, TypeError):
        return {}


def strip_html(s: str) -> str:
    s = re.sub(r"<br\s*/?>", "\n", s, flags=re.I)
    s = re.sub(r"<[^>]+>", "", s)
    return re.sub(r"[ \t]+", " ", html.unescape(s)).strip()


def load_desc_cache(path: str | None, term: str, max_age_h: float) -> tuple[dict[str, str], str | None]:
    """Return (cached descriptions, fetched timestamp if still fresh else None). Unusable cache → ({}, None)."""
    if not path:
        return {}, None
    try:
        with open(path, encoding="utf-8") as f:
            cache = json.load(f)
    except (OSError, ValueError):
        return {}, None
    if cache.get("term") != term:
        return {}, None
    try:
        age_h = (datetime.now(timezone.utc) - datetime.fromisoformat(cache["fetched"])).total_seconds() / 3600
    except (KeyError, TypeError, ValueError):
        age_h = float("inf")
    return cache.get("descriptions") or {}, cache["fetched"] if age_h < max_age_h else None


def fetch_descriptions(c: httpx.Client, term: str, sections: list[dict], cached: dict[str, str], fresh: bool) -> dict[str, str]:
    # One request per distinct course (not per section), politely spaced.
    # With a fresh cache only courses missing from it are fetched; a failed fetch never clobbers a cached description.
    by_course = dict(cached)
    courses = {s.get("subjectCourse") or f"{s['subject']}{s['courseNumber']}": s["courseReferenceNumber"] for s in sections}
    todo = {k: v for k, v in courses.items() if not fresh or k not in cached}
    print(f"  fetching {len(todo)} descriptions ({len(courses) - len(todo)} from cache)", file=sys.stderr)
    for i, (course, crn) in enumerate(todo.items(), 1):
        try:
            r = c.post(f"{BASE}/searchResults/getCourseDescription", data={"term": term, "courseReferenceNumber": crn})
            text = strip_html(r.text) if r.status_code == 200 else ""
        except httpx.HTTPError:
            text = ""
        if text or course not in by_course:
            by_course[course] = text
        if i % 25 == 0:
            print(f"  descriptions {i}/{len(todo)}", file=sys.stderr)
        time.sleep(0.25)
    for s in sections:
        s["_description"] = by_course.get(s.get("subjectCourse") or f"{s['subject']}{s['courseNumber']}", "")
    return by_course


HEADERS = {"User-Agent": "yu-schedule-builder (personal use)", "X-Requested-With": "XMLHttpRequest"}


def pull_term(term: str, desc: str, a: argparse.Namespace) -> dict:
    """Pull one term on its own client/session so cookies never carry over between terms."""
    with httpx.Client(headers=HEADERS, timeout=60, follow_redirects=True) as c:
        uid = session_id()
        print(f"Pulling {desc} ({term})…", file=sys.stderr)
        select_term(c, term, uid)
        sections = fetch_sections(c, term, uid)
        if not sections:
            sys.exit(f"No sections returned for {term}. Is the term published in class search yet?")
        parts = fetch_parts_of_term(c, term)
        if a.descriptions:
            cache_path = os.path.join(a.desc_cache, f"{term}.json") if a.desc_cache else None
            cached, cache_fetched = load_desc_cache(cache_path, term, a.desc_max_age)
            descs = fetch_descriptions(c, term, sections, cached, fresh=cache_fetched is not None)
            if cache_path:
                os.makedirs(a.desc_cache, exist_ok=True)
                with open(cache_path, "w", encoding="utf-8") as f:
                    json.dump({"term": term, "fetched": cache_fetched or datetime.now(timezone.utc).isoformat(timespec="seconds"),
                               "descriptions": descs}, f, ensure_ascii=False, sort_keys=True)
    return {"term": term, "termDesc": desc, "fetched": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "partsOfTerm": parts, "sections": sections}


def write_json(path: str, obj) -> None:
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("terms", nargs="*", metavar="term", help="Banner term code(s), e.g. 202609 202701 (omit to choose from a list)")
    ap.add_argument("-d", "--descriptions", action="store_true", help="also fetch course descriptions")
    out = ap.add_mutually_exclusive_group()
    out.add_argument("-o", "--out", help="output path for a single term (default yu-<term>.json)")
    out.add_argument("--out-dir", help="write <dir>/<term>.json per term plus <dir>/terms.json (index for the page)")
    ap.add_argument("--latest", action="store_true", help="no prompt: use the newest term Banner lists")
    ap.add_argument("--desc-cache", help="with -d: directory to reuse/save descriptions across runs (one file per term)")
    ap.add_argument("--desc-max-age", type=float, default=24, help="hours before cached descriptions are re-fetched (default 24)")
    a = ap.parse_args()
    if a.out and len(a.terms) > 1:
        ap.error("-o takes a single term; use --out-dir for several")

    with httpx.Client(headers=HEADERS, timeout=60, follow_redirects=True) as c:
        if a.terms:
            names = {t["code"]: t["description"] for t in get_terms(c, 60)}
            todo = [(t, names.get(t, t)) for t in dict.fromkeys(a.terms)]
        elif a.latest:
            t = get_terms(c, 5)[0]
            todo = [(t["code"], t["description"])]
        else:
            todo = [pick_term(c)]

    # Pull everything before writing anything, so a failed term never leaves a half-updated output.
    pulled = [pull_term(term, desc, a) for term, desc in todo]

    if a.out_dir:
        for d in pulled:
            write_json(os.path.join(a.out_dir, f"{d['term']}.json"), d)
            print(f"Wrote {len(d['sections'])} sections to {os.path.join(a.out_dir, d['term'] + '.json')}")
        index = sorted(({"term": d["term"], "termDesc": d["termDesc"], "fetched": d["fetched"], "n": len(d["sections"])} for d in pulled),
                       key=lambda x: x["term"], reverse=True)
        write_json(os.path.join(a.out_dir, "terms.json"), index)
    else:
        for d in pulled:
            path = a.out or f"yu-{d['term']}.json"
            write_json(path, d)
            print(f"Wrote {len(d['sections'])} sections to {path}")


if __name__ == "__main__":
    main()
