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

## Enable Gemini

To switch the app from local heuristic generation to Gemini-powered summaries,
notes, flashcards, and paper topic extraction, create a local env file:

```bash
cp .env.example .env.local
```

Then set:

```bash
GEMINI_API_KEY=your_key_here
GEMINI_MODEL=gemini-2.5-flash
```

Restart `npm run dev` after changing env vars.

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
