# [YU schedule builder](https://yscohen.github.io/yu-schedule-builder/)

**An unofficial schedule builder for Yeshiva University.** It shows every section in Banner, lets you plan your week around the classes you need, and works out your finals from what you picked.

It's a single static page with no account or server-side data: your plans stay in your browser.

## What it does

- **Search and filter every section.** Search by course, title, professor, CRN or category, and filter by part of term, subject, category, instructor, campus and more. You can also filter by the days you're free and a time window.
- **Plan around what's fixed.** Mark classes as *required*, then show only sections that fit around them (or around your whole plan). Hover a section to see it on your week before adding it.
- **Keep several plans per semester.** Plan A, Plan B, a backup: each is saved separately, and you can duplicate and rename them.
- **Copy CRNs** in one click, ready to paste into Banner for registration.
- **Save your weekly schedule as an image.** Pick an hour range and the image trims itself to fit. Classes outside the range are listed underneath, so one early Friday class doesn't stretch the whole picture.
- **Finals.** See the exam date and time for each class in your plan, with clashes flagged. You can save that as an image too.
- **Switch semesters.** For example, look at the current term's finals while planning next term's registration.

Seat counts refresh every 30 minutes, so they can be a little behind. **Always confirm in Banner before you register.**

## Where the data comes from

| | Source | How often |
|---|---|---|
| Sections and seats | YU's public Banner class search | every 30 minutes |
| Course descriptions | Banner (cached between runs) | once a day |
| Finals | YU's published PDFs, typed up by hand into `finals/<term>.json` | per semester |

A GitHub Action (`.github/workflows/pages.yml`) runs `yu_banner_pull.py` for each term in the repo variable `TERMS` (e.g. `202609 202701`) and deploys the page to GitHub Pages. Without `TERMS`, it publishes the newest term. Set `DESCRIPTIONS=true` to include course descriptions.

### Adding a semester's finals

YU posts finals only as PDFs (linked from the [registrar's registration page](https://www.yu.edu/registrar/registration)), keyed by **section code**. To add a semester, copy `finals/202609.json` to `finals/<term>.json` and update:

- `rules`, tried in order, first match wins. A rule can match on course, subject, schedule type, a section-code regex, or the student's school, and gives either an exam date and time, or *no formal final* / *scheduled by the instructor*.
- `schools` and `durations`. Exam lengths can depend on the school.
- `source`, linking the exact PDF, and any `notes`.

A semester without a finals file just doesn't show the Finals button. The schedules are tentative, and the page says so.

## Run it locally

```
uv run yu_banner_pull.py 202609 202701 --out-dir data      # add -d for course descriptions
python -m http.server                                      # then open http://localhost:8000
```

Run `uv run yu_banner_pull.py --help` for everything else: a single term with `-o`, the interactive term picker, and `--desc-cache`.

# AI WARNING

This project is 100% AI-generated. Use at your own risk 🙂
