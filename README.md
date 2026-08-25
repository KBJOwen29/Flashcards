# Flashcard Study App

A ready-to-run Flask + SQLite flashcard application.

## Features

- Create, edit, and delete decks
- Create, edit, and delete flashcards
- Flip cards to reveal answers
- Shuffle study sessions
- Mark answers correct/incorrect
- Study score and progress tracking
- Study history
- Responsive layout
- Dark/light theme
- SQLite database
- Ready for deployment with Gunicorn
- Includes Render configuration

## Run locally

### Windows

Open PowerShell in this folder:

```powershell
py -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
py app.py
```

Then open:

http://127.0.0.1:5000

If PowerShell blocks activation, you can run:

```powershell
.venv\Scripts\python.exe -m pip install -r requirements.txt
.venv\Scripts\python.exe app.py
```

### macOS/Linux

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python app.py
```

Then open:

http://127.0.0.1:5000

## Deployment

This project is structured for a Python web host such as Render.

1. Put the project in a GitHub repository.
2. Create a new Web Service.
3. Connect the repository.
4. Build command:

```text
pip install -r requirements.txt
```

5. Start command:

```text
gunicorn app:app
```

### Important database note

SQLite is excellent for local development and small deployments, but many cloud hosts use ephemeral filesystems. For a production multi-user application, move the database to PostgreSQL.

The current application deliberately keeps the database layer simple so that migration is straightforward.

## Project structure

```text
flashcard-study-app/
├── app.py
├── requirements.txt
├── Procfile
├── render.yaml
├── README.md
├── .gitignore
├── templates/
│   └── index.html
└── static/
    ├── css/
    │   └── style.css
    └── js/
        └── app.js
```
