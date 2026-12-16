# Study Atlas design review · 16 December 2026

**Start with the task a student came to do.** On an empty account that means creating a card, adding a subject or starting a timer. On a returning account it means resuming the right page or review session. Keep a single bar, a readable canvas and a visible way out.

## Changes in this pass

- Use an ivory workspace, paper-white surfaces and warm charcoal dark mode. Reserve green for active choices, progress and the main timer action. Leave PDF and writing paper colours alone to preserve ink contrast.
- Use consistent headings, shorter rows and quieter borders. Show counts and charts where there is activity. Keep feedback about saving, permissions, data sharing and errors.
- Replace Settings placeholders with theme, spacing, idle timer and handwriting controls. Keep navigation order under one disclosure. Separate account targets from device preferences. Leave storage connection and exam setup accessible.
- Remove Past Year Mapping and its redirect. Keep source PDFs, flashcard links and question-level completion data. Offline work and dataset preparation remain on hold.

## Layout decisions

- **Notes** opens with folders, an optional Continue link and a grid or list of files. Opening a document enters the editor. Back to notes returns to its folder. Search spans folders. The folder pane stays available during writing.
- **Home** leads with today’s tasks, the review queue, focus progress and Notes. **Calendar** pairs the daily plan and goals with the month. **Analysis** shows recall comparisons, deck progress and study activity across weeks and months.
- **Flashcards** opens directly to a scheduled question if one is available. Manage uses rows with a question, topic, rank and editing actions. The answer opens in a preview. The creation form stays above the collection.
- **Course Track** puts subject rows first and keeps chapter details, the heatmap and difficulty breakdown expandable. **Library** uses grouped rows with optional previews. **Focus** keeps presets visible and custom duration in a disclosure.

## Recommended order

1. **Resume work.** Extend the single Continue link with pinned notes and recent documents. Test the time to reopen yesterday’s PDF on a tablet.
2. **From task to timer.** Put a play button on each Calendar task. Start Focus with the task filled in. At the end, offer another block or completion. Never complete a task solely because time elapsed.
3. **Make difficult cards easier to find.** Add a short practice queue for starred cards or recent misses. Preserve the due schedule and show whether the session affects it.
4. **Make daily planning realistic.** Add optional duration estimates and compare the total with available focus time. Offer yesterday’s unfinished tasks without silently rescheduling them.
5. **Reduce friction in Settings.** Add a device-specific default paper and preferred timer preset after the first tablet test. Keep a single source of truth with Notes and Focus.

## Patterns from 17 products

Official product pages and help articles informed the ideas below. This is a selected comparison, not a market ranking or an assertion that every app was tested hands-on. The proposals are future work unless listed above.

### Notes and reading

| Reference | Useful pattern | Study Atlas proposal |
|---|---|---|
| [Notion](https://www.notion.com/help/customize-and-style-your-content) | Page width and typography choices | Keep reading text narrow and let tables, calendars and PDF canvases use the available width. |
| [Goodnotes](https://support.goodnotes.com/hc/en-us/articles/7353727934095-Use-Favorites-and-bookmarks-in-Goodnotes) | Favourite documents and folders alongside bookmarked pages | Surface existing bookmarks across files in the folder pane. Separate pinned items from recent ones. |
| [Samsung Notes](https://www.samsung.com/us/support/answer/ANS10004548/) | Page templates and PDF annotation | Remember a default paper style for new notes. Show the four paper samples next to the choice. |
| [Apple Notes](https://support.apple.com/en-gb/guide/ipad/ipadf688557f/26/ipados/26) | Tag filters and Smart Folders | Add saved views such as “Needs revision” across folders without duplicating files. |
| [Obsidian](https://obsidian.md/help/plugins/backlinks) | Contextual backlinks | Let a source page show its linked cards and return directly to the page after review. Coordinate with Phase 9. |

### Focus and Pomodoro

| Reference | Useful pattern | Study Atlas proposal |
|---|---|---|
| [Pomofocus](https://pomofocus.io/) | Estimated blocks per task | Show planned vs completed blocks next to the study task and calculate a finish time including breaks. |
| [Focus To-Do](https://www.focustodo.cn/) | Task timers and history | Start a session from a task and show actual minutes on that task when it ends. |
| [Forest](https://www.forestapp.cc/) | Visible progress while concentrating | Offer a quiet strip of completed blocks for the day. Keep rewards optional and avoid penalising interruptions. |
| [TickTick](https://ticktick.com/features) | Tasks, calendar and focus statistics together | Compare planned work and time spent on the selected day using the same task names throughout. |

### Flashcards

| Reference | Useful pattern | Study Atlas proposal |
|---|---|---|
| [Anki](https://docs.ankiweb.net/studying.html) | Recall first, reveal and grade, then inspect previous cards | Keep the four familiar grades. Add an optional next-review date on each and a way to correct an accidental grade. |
| [Quizlet](https://help.quizlet.com/hc/en-us/articles/360030988091-Studying-with-Flashcards) | Star, shuffle and choose the first side | Offer a starred practice set and optional reverse practice for definitions. Keep grading separate. |
| [RemNote](https://help.remnote.com/en/articles/8892109-how-does-remnote-decide-what-flashcards-are-part-of-a-document) | Document-specific queues | Start a short review from the open source and return to the same page and zoom. |
| [Brainscape](https://api.brainscape.com/academy/how-is-brainscape-different-flashcard-app/) | Confidence-based review | Use existing Again and Hard history to suggest a weak-topic queue. Avoid introducing a second rating scale. |

### Tasks and planning

| Reference | Useful pattern | Study Atlas proposal |
|---|---|---|
| [Todoist](https://www.todoist.com/help/todoist/features/use-task-quick-add-in-todoist-va4Lhpzz) | Dates in quick entry | Recognise “tomorrow” and a time in the task field. Let the user remove the parsed date before saving. |
| [Things](https://culturedcode.com/things/support/articles/4001304/) | Today, Upcoming, Anytime and Someday | Keep today’s commitments in front. Offer later tasks through a small filter in Calendar. |
| [Microsoft To Do](https://support.microsoft.com/en-us/todo/my-day-and-suggestions) | Suggestions from unfinished work | Give carried tasks a quick “Today”, “Later” or “Done” decision while keeping the original date visible. |
| [Sunsama](https://help.sunsama.com/docs/getting-started/basics/daily-planning-the-basics/) | Guided daily planning | Add an optional evening plan for tomorrow with duration estimates, capacity and a clear finish action. |

## Verification boundaries

Use isolated study data for visual and interaction tests. Screenshots show hierarchy and spacing. They cannot certify accessibility, physical pen behaviour or a live Google Drive connection. Validate handwriting on a Galaxy Tab S9 FE+ before release. The browser tests use a sample review queue.
