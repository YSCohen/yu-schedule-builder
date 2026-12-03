# [YU schedule builder](https://yscohen.github.io/yu-schedule-builder/)

Unofficial Coursicle-style schedule builder for Yeshiva University. Search every section, filter by category/subject/days/time,
see what fits around your required classes, and lay it out on a weekly grid. Plans are saved in your browser.

Data comes from YU's public Banner class search and is refreshed every 30 minutes by a GitHub Action
(course descriptions are re-pulled once a day). Seat counts can be a little stale — always confirm in Banner before registering.

The semesters published are set by the repo variable `TERMS` (e.g. `202609 202701`); the page shows a dropdown to switch
between them. Without it, only the newest term is published.

Finals: YU only publishes finals as PDFs, so each term's schedule is transcribed into `finals/<term>.json`
(rules matched against section codes; see `finals/202609.json`). A term without that file just has no Finals button.

## Run local

    uv run yu_banner_pull.py 202609 202701 --out-dir data
    python -m http.server        # then open http://localhost:8000

# AI WARNING

This project is 100% AI-generated. Use at your own risk 🙂
