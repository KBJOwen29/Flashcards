from flask import Flask, render_template, request, jsonify
from pathlib import Path

# Imports
import sqlite3
import os
import secrets

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "flashcards.db"

app = Flask(__name__)
app.config["JSON_SORT_KEYS"] = False

# Functions
def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn

def init_db():
    conn = get_db()
    conn.executescript("""
        CREATE TABLE IF NOT EXISTS decks (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            description TEXT DEFAULT '',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS cards (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            deck_id INTEGER NOT NULL,
            question TEXT NOT NULL,
            answer TEXT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (deck_id) REFERENCES decks(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS study_results (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            deck_id INTEGER NOT NULL,
            score INTEGER NOT NULL,
            total INTEGER NOT NULL,
            studied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (deck_id) REFERENCES decks(id) ON DELETE CASCADE
        );
    """)
    count = conn.execute("SELECT COUNT(*) FROM decks").fetchone()[0]
    if count == 0:
        deck_id = conn.execute(
            "INSERT INTO decks (name, description) VALUES (?, ?)",
            ("Python Basics", "A starter deck for learning Python.")
        ).lastrowid
        starter = [
            ("What keyword defines a function in Python?", "def"),
            ("What data type stores True or False?", "bool"),
            ("What symbol starts a comment in Python?", "#"),
            ("Which function displays text in Python?", "print()"),
            ("What collection stores key-value pairs?", "dictionary (dict)"),
        ]
        conn.executemany(
            "INSERT INTO cards (deck_id, question, answer) VALUES (?, ?, ?)",
            [(deck_id, q, a) for q, a in starter]
        )
    conn.commit()
    conn.close()

@app.route("/")
def index():
    return render_template("index.html")

@app.route("/api/decks", methods=["GET"])
def get_decks():
    conn = get_db()
    decks = conn.execute("""
        SELECT d.id, d.name, d.description,
               COUNT(c.id) AS card_count
        FROM decks d
        LEFT JOIN cards c ON c.deck_id = d.id
        GROUP BY d.id
        ORDER BY d.created_at DESC, d.id DESC
    """).fetchall()
    result = [dict(d) for d in decks]
    conn.close()
    return jsonify(result)

@app.route("/api/decks", methods=["POST"])
def create_deck():
    data = request.get_json(silent=True) or {}
    name = str(data.get("name", "")).strip()
    description = str(data.get("description", "")).strip()
    if not name:
        return jsonify({"error": "Deck name is required."}), 400
    conn = get_db()
    cur = conn.execute(
        "INSERT INTO decks (name, description) VALUES (?, ?)",
        (name, description)
    )
    conn.commit()
    deck_id = cur.lastrowid
    conn.close()
    return jsonify({"id": deck_id, "name": name, "description": description, "card_count": 0}), 201

@app.route("/api/decks/<int:deck_id>", methods=["GET"])
def get_deck(deck_id):
    conn = get_db()
    deck = conn.execute(
        "SELECT id, name, description FROM decks WHERE id = ?", (deck_id,)
    ).fetchone()
    if not deck:
        conn.close()
        return jsonify({"error": "Deck not found."}), 404
    cards = conn.execute(
        "SELECT id, question, answer FROM cards WHERE deck_id = ? ORDER BY id",
        (deck_id,)
    ).fetchall()
    history = conn.execute("""
        SELECT score, total, studied_at
        FROM study_results
        WHERE deck_id = ?
        ORDER BY studied_at DESC
        LIMIT 10
    """, (deck_id,)).fetchall()
    result = dict(deck)
    result["cards"] = [dict(c) for c in cards]
    result["history"] = [dict(h) for h in history]
    conn.close()
    return jsonify(result)

@app.route("/api/decks/<int:deck_id>", methods=["PUT"])
def update_deck(deck_id):
    data = request.get_json(silent=True) or {}
    name = str(data.get("name", "")).strip()
    description = str(data.get("description", "")).strip()
    if not name:
        return jsonify({"error": "Deck name is required."}), 400
    conn = get_db()
    cur = conn.execute(
        "UPDATE decks SET name = ?, description = ? WHERE id = ?",
        (name, description, deck_id)
    )
    conn.commit()
    conn.close()
    if cur.rowcount == 0:
        return jsonify({"error": "Deck not found."}), 404
    return jsonify({"ok": True})

@app.route("/api/decks/<int:deck_id>", methods=["DELETE"])
def delete_deck(deck_id):
    conn = get_db()
    cur = conn.execute("DELETE FROM decks WHERE id = ?", (deck_id,))
    conn.commit()
    conn.close()
    if cur.rowcount == 0:
        return jsonify({"error": "Deck not found."}), 404
    return jsonify({"ok": True})

@app.route("/api/decks/<int:deck_id>/cards", methods=["POST"])
def create_card(deck_id):
    data = request.get_json(silent=True) or {}
    question = str(data.get("question", "")).strip()
    answer = str(data.get("answer", "")).strip()
    if not question or not answer:
        return jsonify({"error": "Question and answer are required."}), 400
    conn = get_db()
    exists = conn.execute("SELECT 1 FROM decks WHERE id = ?", (deck_id,)).fetchone()
    if not exists:
        conn.close()
        return jsonify({"error": "Deck not found."}), 404
    cur = conn.execute(
        "INSERT INTO cards (deck_id, question, answer) VALUES (?, ?, ?)",
        (deck_id, question, answer)
    )
    conn.commit()
    card_id = cur.lastrowid
    conn.close()
    return jsonify({"id": card_id, "question": question, "answer": answer}), 201

@app.route("/api/cards/<int:card_id>", methods=["PUT"])
def update_card(card_id):
    data = request.get_json(silent=True) or {}
    question = str(data.get("question", "")).strip()
    answer = str(data.get("answer", "")).strip()
    if not question or not answer:
        return jsonify({"error": "Question and answer are required."}), 400
    conn = get_db()
    cur = conn.execute(
        "UPDATE cards SET question = ?, answer = ? WHERE id = ?",
        (question, answer, card_id)
    )
    conn.commit()
    conn.close()
    if cur.rowcount == 0:
        return jsonify({"error": "Card not found."}), 404
    return jsonify({"ok": True})

@app.route("/api/cards/<int:card_id>", methods=["DELETE"])
def delete_card(card_id):
    conn = get_db()
    cur = conn.execute("DELETE FROM cards WHERE id = ?", (card_id,))
    conn.commit()
    conn.close()
    if cur.rowcount == 0:
        return jsonify({"error": "Card not found."}), 404
    return jsonify({"ok": True})

@app.route("/api/decks/<int:deck_id>/results", methods=["POST"])
def save_result(deck_id):
    data = request.get_json(silent=True) or {}
    try:
        score = int(data.get("score", 0))
        total = int(data.get("total", 0))
    except (TypeError, ValueError):
        return jsonify({"error": "Invalid score."}), 400
    if total <= 0 or score < 0 or score > total:
        return jsonify({"error": "Invalid score."}), 400
    conn = get_db()
    exists = conn.execute("SELECT 1 FROM decks WHERE id = ?", (deck_id,)).fetchone()
    if not exists:
        conn.close()
        return jsonify({"error": "Deck not found."}), 404
    conn.execute(
        "INSERT INTO study_results (deck_id, score, total) VALUES (?, ?, ?)",
        (deck_id, score, total)
    )
    conn.commit()
    conn.close()
    return jsonify({"ok": True})

@app.route("/health")
def health():
    return jsonify({"status": "ok"})

if __name__ == "__main__":
    init_db()
    port = int(os.environ.get("PORT", 5000))
    app.run(host="0.0.0.0", port=port, debug=True)
