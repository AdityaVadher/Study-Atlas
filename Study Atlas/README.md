# Study Atlas

Study Atlas is a local-first study workspace for turning textbooks, past papers,
and question banks into revision material.

## What It Does

- Upload textbooks, past papers, and question banks.
- Extract text from PDFs.
- OCR image uploads and scanned PDFs.
- Generate summaries, note clusters, and flashcards.
- Surface repeated paper topics and map them back to the most relevant textbook lines.
- Schedule review through a built-in spaced-repetition queue.

Uploads seed local summaries, notes, and starter flashcards immediately. LLM
notes and LLM flashcards are generated separately on demand so one task does not
spend tokens for the other.

## Stack

- Next.js 16
- React 19
- Tailwind CSS 4
- SQLite via `better-sqlite3`
- PDF extraction via `pdf-parse`
- OCR via `tesseract.js`

## Run It

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Enable LLM Providers

To switch the app from local heuristic generation to LLM-powered summaries,
notes, flashcards, and paper topic extraction, create a local env file:

```bash
cp .env.example .env.local
```

Then set one or more provider keys:

```env
STUDY_ATLAS_LLM_PROVIDERS=gemini,openrouter,groq

GEMINI_API_KEY=your_key_here
GEMINI_MODEL=gemini-2.5-flash

OPENROUTER_API_KEY=your_key_here
OPENROUTER_MODEL=google/gemini-2.5-flash

GROQ_API_KEY=your_key_here
GROQ_MODEL=llama-3.3-70b-versatile
```

`STUDY_ATLAS_LLM_PROVIDERS` controls failover order. If Gemini is overloaded,
the app tries OpenRouter next, then Groq, as long as those keys are configured.
Restart `npm run dev` after changing env vars.

## Cloud File Storage

By default, uploaded files and exported notebooks are written under the local
`data/` folder. To store new uploads and exports on S3-compatible cloud storage,
set:

```env
STUDY_ATLAS_STORAGE_PROVIDER=s3
STUDY_ATLAS_S3_BUCKET=your_bucket
STUDY_ATLAS_S3_REGION=auto
STUDY_ATLAS_S3_ENDPOINT=https://your-account.r2.cloudflarestorage.com
STUDY_ATLAS_S3_ACCESS_KEY_ID=your_access_key
STUDY_ATLAS_S3_SECRET_ACCESS_KEY=your_secret_key
STUDY_ATLAS_S3_PREFIX=study-atlas
STUDY_ATLAS_S3_FORCE_PATH_STYLE=false
STUDY_ATLAS_S3_PUBLIC_BASE_URL=
```

This works with AWS S3, Cloudflare R2, DigitalOcean Spaces, MinIO, and other
S3-compatible object stores. Existing local files are not migrated automatically.

To use Google Drive instead, create OAuth credentials for the Drive API, then set:

```env
STUDY_ATLAS_STORAGE_PROVIDER=google-drive
GOOGLE_DRIVE_FOLDER_ID=1i7zT8kcCLVM65N3b289c9Y5y2vpOKVX7
GOOGLE_CLIENT_ID=your_client_id
GOOGLE_CLIENT_SECRET=your_client_secret
GOOGLE_REFRESH_TOKEN=your_refresh_token
GOOGLE_REDIRECT_URI=http://localhost:3000/api/storage/google/callback
```

The folder ID above is from your Drive URL:
`https://drive.google.com/drive/folders/1i7zT8kcCLVM65N3b289c9Y5y2vpOKVX7`

To generate `GOOGLE_REFRESH_TOKEN`, set `GOOGLE_CLIENT_ID` and
`GOOGLE_CLIENT_SECRET`, add the redirect URI above to the OAuth client in Google
Cloud Console, restart the app, then open:

```text
http://localhost:3000/api/storage/google/setup
```

## Local Data

Uploaded files, extracted text, flashcards, and review history are stored under
the local `data/` folder at runtime. That folder is gitignored so your study
material stays out of version control.

## Useful Commands

```bash
npm run dev
npm run lint
npm run build
```

## Current Scope

The app already supports the full local workflow end to end. The next natural
upgrades would be:

- chapter-aware textbook segmentation
- richer AI generation with an external model provider
- push/email reminders
- document annotation overlays directly on rendered textbook pages
