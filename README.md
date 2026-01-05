# Novel EPUB Scraper

Project link: https://github.com/forblueeeee-source/novel-web

This project downloads chapters from supported TOC pages (e.g. ixdzs8.com or m.shuhaige.net) and assembles them into a single EPUB with a table of contents.

## Setup

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

## Usage

```bash
python3 shuhaige_epub.py --toc-url https://ixdzs8.com/read/555296/
```

Shuhaige example:

```bash
python3 shuhaige_epub.py --toc-url https://m.shuhaige.net/304466_1/
```

Optional flags:

- `--config config.yaml` load defaults from a YAML config file
- `--delay 0.5` delay between requests in seconds
- `--start 1` starting chapter index (1-based)
- `--end 100` ending chapter index (inclusive)
- `--max-chapters 10` limit how many chapters to download (useful for testing)
- `--out data/outputs/custom.epub` override output path (default: `data/outputs/<book title>.epub`)
- `--retries 3` retry count for network/challenge failures
- `--retry-backoff 0.8` backoff seconds between retries
- `--min-paragraphs 2` minimum paragraphs to accept a chapter
- `--min-chars 120` minimum characters to accept a chapter
- `--use-mirrors` use ixdzs mirrors when a chapter is empty
- `--convert-simplified auto` convert Traditional to Simplified (`auto`, `always`, `never`)
- `--cache-dir data/cache` cache directory for SQLite cache
- `--no-cache` disable chapter cache
- `--refresh-cache` ignore cached chapters and refetch
- `--clear-cache` clear cached chapters older than 30 days
- `--workers 4` concurrent workers (default 1)
- `--progress` show progress bar
- `--log-level INFO` log level: DEBUG, INFO, WARNING, ERROR
- `--log-file path/to/log.txt` write logs to a file
- `--strict` fail on missing/empty chapters (default: skip and record)
- Cover images are used when the site provides a novel cover.
- Traditional to Simplified conversion uses OpenCC.
- Chapter cache uses SQLite and will import any legacy JSON cache automatically.

Config example (keys can use `-` or `_`):

```yaml
toc_url: https://ixdzs8.com/read/555296/
workers: 4
convert_simplified: auto
log_level: INFO
```

## Directory Layout

- `novel_web/` backend source code
- `novel-web-ui/` frontend source code
- `data/outputs/` generated EPUB files
- `data/cache/` chapter cache (SQLite)

## Cloud deployment (frontend + backend)

Frontend and backend can run on different domains; configure them via environment variables instead of localhost defaults.

- Backend (FastAPI):
  - Command: `python -m novel_web.main`
  - Environment: `NOVEL_HOST=0.0.0.0`, `NOVEL_PORT=$PORT` (platform provided), and persistent storage mounted to `/data` with `NOVEL_DATA_DIR=/data`, `NOVEL_OUTPUT_DIR=/data/outputs`, `NOVEL_CACHE_DIR=/data/cache`, `NOVEL_DB_PATH=/data/novel.db`.
  - CORS: set `NOVEL_ALLOWED_ORIGINS=https://your-frontend.example.com` (comma-separated for multiple origins).
- Frontend (Vite React):
  - Set `VITE_API_BASE_URL=https://your-backend.example.com/api` before building (`npm run build`).
  - Deploy `novel-web-ui/dist/` to static hosting (e.g., Vercel/Netlify). If you prefer using `/api` with a proxy, add a rewrite from `/api/*` to your backend.
- Access: open the frontend URL; it will call the backend via the configured API base instead of localhost.

## Backend API

Start the server:

```bash
python3 -m novel_web.main
```

Configuration:

- Copy `config.yaml.example` to `config.yaml` and edit as needed.
- Or set `NOVEL_CONFIG` to a custom YAML path.
- Optional env overrides: `NOVEL_HOST`, `NOVEL_PORT`, `NOVEL_OUTPUT_DIR`, etc.

Core endpoints:

- `POST /api/toc/parse` parse TOC and return chapters.
- `POST /api/jobs` create a download job.
- `GET /api/jobs/{id}` get job status.
- `GET /api/jobs/{id}/events` poll job events.
- `GET /api/jobs/{id}/stream` SSE stream for progress.
- `GET /api/jobs/{id}/file` download EPUB.
- `POST /api/site-rules` upsert a site rule.
- `GET /api/site-rules` list site rules.
- `POST /api/bookmarks` create a bookmark.
- `GET /api/bookmarks` list bookmarks.

## Notes

- Respect the website's terms of service and robots policy.
- Large books can take a long time to download.
- Some sites may show a browser-check page; the script retries with the challenge token when needed.
