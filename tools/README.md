# Fast-loading build
`public/index.html` is the app (edit it directly). The heavy atlas data sits in `public/a/`, compressed without any loss and cached for a year. File names carry a fingerprint, so a changed file is always fetched fresh.

- `core-*.bin` is everything the first view needs. `edges-*.bin` is the smooth-border detail, loaded straight after.
- The cut shader opens on a light build (HEALTHY) and prepares the full one in the background. See "graphics programs" in index.html.
- To rebuild the data from a single-file build: `node tools/pack.js build.html /tmp/out`, gzip `/tmp/core.raw` and `/tmp/edges.raw` to `/tmp/core.gz` and `/tmp/edges.gz`, then `python3 tools/split.py build.html`. The packer stops if anything fails to round-trip exactly. `split.py` rewrites `public/index.html`, so carry over later edits first.
