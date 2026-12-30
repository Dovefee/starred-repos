# Starred repositories

`starred-repositories.md` is a searchable Markdown catalog of Dovefee's public GitHub stars. The static browser catalog is in `docs/` and reads its data from `docs/data/stars.json`; pins and notes stay in the browser's local storage and can be exported or imported as JSON.

The daily GitHub Actions workflow runs `scripts/sync_stars.py` to refresh both catalogs, then runs the unit tests. Category corrections live in `scripts/overrides.json`. Run the workflow manually with `workflow_dispatch` to refresh the catalog sooner. To publish the web app with GitHub Pages, select the `main` branch and `/docs` as the Pages source.
