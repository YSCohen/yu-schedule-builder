# YU schedule builder

Unofficial Coursicle-style schedule builder for Yeshiva University. Search every section, filter by category/subject/days/time,
see what fits around your required classes, and lay it out on a weekly grid. Plans are saved in your browser.

Data comes from YU's public Banner class search and is refreshed every 6 hours by a GitHub Action.
Seat counts can be a few hours old — always confirm in Banner before registering.

## Run local

    uv run yu_banner_pull.py -o data/current.json
    python -m http.server        # then open http://localhost:8000

# AI WARNING

This project is 100% AI-generated. Use at your own risk 🙂

