# StudyDate

An interactive, browser-based study web app that turns your lecture notes (PDF, DOCX, or TXT) into multiple-choice and true-or-false quizzes—no backend or build step required.

**Live Demo:** https://kevin-john-afk.github.io/StudyDate/

## Features

- **Lecture to Quiz:** Upload PDF, Word (`.docx`), or `.txt` files to automatically generate multiple-choice and true-or-false quizzes with subject auto-categorization and search.
- **Daily Practice:** Includes Daily Trivia, True or False, Vocabulary Quiz, and a Merriam-Webster–style Word of the Day.
- **Saved Words & Notes:** Bookmark words from Word of the Day and attach personal notes to them.
- **Study Stats & Streaks:** Tracks current/best streaks, quizzes completed, average/highest score, and total study time.
- **Customization & Accessibility:** Multiple accent colors, gradients, background swatches, dark mode, a 20-second per-question timer, and voice read-aloud (`speechSynthesis`).
- **Offline-Ready Storage:** Saves your profile, lectures, stats, and saved words directly in the browser via `localStorage`.
- **Optional AI Mode:** Works completely free offline using built-in quiz generation, with an optional Anthropic API key setting in your profile for AI-generated questions.

## How to Run Locally

1. Download or clone this repository.
2. Open `index.html` directly in your browser—or right-click `index.html` in VS Code and select **Open with Live Server** for auto-refresh while editing.

## Tech Stack

- HTML5
- CSS3
- Vanilla JavaScript
- [PDF.js](https://mozilla.github.io/pdf.js/) & [Mammoth.js](https://github.com/mwilliamson/mammoth.js) (for reading PDF and DOCX files in the browser)
