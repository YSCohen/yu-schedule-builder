# /// script
# requires-python = ">=3.10"
# dependencies = ["httpx>=0.27"]
# ///
"""
Pull every section for one term from YU's Banner 9 class search into a JSON
file that the schedule builder page can load.

    uv run yu_banner_pull.py                 # list terms, pick one interactively
    uv run yu_banner_pull.py 202701          # pull a specific term code
    uv run yu_banner_pull.py 202701 -d       # also fetch course descriptions (slower)
    uv run yu_banner_pull.py --latest        # newest term, no prompt (for CI)

Output: yu-<term>.json  ({"term", "termDesc", "fetched", "sections": [...raw Banner records...]})
"""

from __future__ import annotations

import argparse
import html
import json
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


def strip_html(s: str) -> str:
    s = re.sub(r"<br\s*/?>", "\n", s, flags=re.I)
    s = re.sub(r"<[^>]+>", "", s)
    return re.sub(r"[ \t]+", " ", html.unescape(s)).strip()


def fetch_descriptions(c: httpx.Client, term: str, sections: list[dict]) -> None:
    # One request per distinct course (not per section), politely spaced.
    by_course: dict[str, str] = {}
    courses = {s.get("subjectCourse") or f"{s['subject']}{s['courseNumber']}": s["courseReferenceNumber"] for s in sections}
    for i, (course, crn) in enumerate(courses.items(), 1):
        try:
            r = c.post(f"{BASE}/searchResults/getCourseDescription", data={"term": term, "courseReferenceNumber": crn})
            by_course[course] = strip_html(r.text) if r.status_code == 200 else ""
        except httpx.HTTPError:
            by_course[course] = ""
        if i % 25 == 0:
            print(f"  descriptions {i}/{len(courses)}", file=sys.stderr)
        time.sleep(0.25)
    for s in sections:
        s["_description"] = by_course.get(s.get("subjectCourse") or f"{s['subject']}{s['courseNumber']}", "")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("term", nargs="?", help="Banner term code, e.g. 202701 (omit to choose from a list)")
    ap.add_argument("-d", "--descriptions", action="store_true", help="also fetch course descriptions")
    ap.add_argument("-o", "--out", help="output path (default yu-<term>.json)")
    ap.add_argument("--latest", action="store_true", help="no prompt: use the newest term Banner lists")
    a = ap.parse_args()

    headers = {"User-Agent": "yu-schedule-builder (personal use)", "X-Requested-With": "XMLHttpRequest"}
    with httpx.Client(headers=headers, timeout=60, follow_redirects=True) as c:
        if not a.term and a.latest:
            t = get_terms(c, 5)[0]
            a.term = t["code"]
        if a.term:
            desc = next((t["description"] for t in get_terms(c, 60) if t["code"] == a.term), a.term)
            term = a.term
        else:
            term, desc = pick_term(c)
        uid = session_id()
        print(f"Pulling {desc} ({term})…", file=sys.stderr)
        select_term(c, term, uid)
        sections = fetch_sections(c, term, uid)
        if not sections:
            sys.exit("No sections returned. Is the term published in class search yet?")
        if a.descriptions:
            fetch_descriptions(c, term, sections)

    out = a.out or f"yu-{term}.json"
    import os
    os.makedirs(os.path.dirname(out) or ".", exist_ok=True)
    with open(out, "w", encoding="utf-8") as f:
        json.dump({"term": term, "termDesc": desc, "fetched": datetime.now(timezone.utc).isoformat(timespec="seconds"),
                   "sections": sections}, f, ensure_ascii=False)
    print(f"Wrote {len(sections)} sections to {out}")


if __name__ == "__main__":
    main()
