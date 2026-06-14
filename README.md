# 📘 Praktoras

A free, open-source study companion for the **insurance producer (agent) licensing exam**.

It pairs nationwide fundamentals and federal law with state-specific content, starting with **Colorado** and **Texas**. The content layer is structured so additional states are drop-in additions — no code changes required.

## Features

- **Study mode** — concise key-point notes and tap-to-flip flashcards, organized by topic.
- **Practice quizzes** — randomized multiple-choice questions with shuffled answers, immediate or end-of-quiz feedback, and full answer review with explanations.
- **Progress tracking** — accuracy by content area, per-question history, and recent quiz scores, saved locally in your browser.
- **Mix and match content** — study the core material plus any combination of states.
- **Zero build, zero dependencies** — plain HTML/CSS/ES modules, deployed straight to GitHub Pages. Works offline once loaded.

## Running locally

Because the app loads content with `fetch`, open it through a local web server (not `file://`):

```bash
# from the repository root
python3 -m http.server 8000
# then visit http://localhost:8000
```

Any static server works (`npx serve`, etc.).

## Deployment

Pushing to `main` triggers `.github/workflows/deploy.yml`, which publishes the site to GitHub Pages. Enable Pages once under **Settings → Pages → Source: GitHub Actions**.

## Project structure

```
index.html            App shell
css/styles.css        Styling (light + dark)
js/
  app.js              Views + hash router
  data.js             Loads the content registry and modules
  store.js            localStorage progress/history
  quiz.js             Quiz assembly + grading helpers
content/
  index.json          Registry of available modules (states/core)
  us.json             Core: fundamentals + federal law
  co.json             Colorado state content
  tx.json             Texas state content
```

## Adding a new state

1. Copy an existing state file (e.g. `content/tx.json`) to `content/<abbr>.json` and edit the topics.
2. Register it in `content/index.json` under `modules`:

   ```json
   { "id": "ca", "name": "California", "abbr": "CA", "kind": "state",
     "file": "ca.json", "description": "California-specific rules…" }
   ```

That's it — the new state appears in the picker, study mode, and quizzes automatically.

### Content schema

Each module file contains `topics`, and each topic has `notes` (strings), `flashcards` (`{term, definition}`), and `questions`:

```json
{
  "id": "unique-id",
  "prompt": "Question text?",
  "choices": ["A", "B", "C", "D"],
  "answer": 0,
  "explanation": "Why the correct answer is correct."
}
```

`answer` is the zero-based index of the correct choice (answers are shuffled at runtime).

## Disclaimer

Praktoras is an educational study aid. It is **not** affiliated with any state insurance regulator and is **not** legal advice. Insurance statutes, continuing-education hours, and other figures change — always confirm current requirements with your state's department/division of insurance before testing.

## License

Apache License 2.0 — see [LICENSE](LICENSE).
