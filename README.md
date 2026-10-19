# BeatSync DBMS

A collaborative music queue and database concurrency project built with **Flask, MySQL, React, TypeScript, and Vite**. Users can join rooms, add tracks, vote on the queue, and inspect history. A separate simulations screen demonstrates how concurrent database operations behave with and without row locking.

## Features

- Rooms organized by zone, with participant and capacity rules.
- Track queue, one vote per user and queue item, queue history, and room chat.
- User profiles and reputation updates.
- Side-by-side database demonstrations for concurrent votes and room joins.

## Architecture

| Part | Location | Responsibility |
| --- | --- | --- |
| Database | [`sql/`](sql/) | Tables, keys, indexes, triggers, and sample records. |
| API | [`backend/`](backend/) | Flask routes and MySQL transactions. |
| UI | [`frontend/`](frontend/) | React pages for rooms, tracks, history, map, and simulations. |

The Vite development server forwards `/api` requests to Flask on port 5000. Flask reads database settings from `backend/.env`. The simulations are educational demonstrations; they are not load tests or proof that every transaction path is race free.

## Run locally

You need MySQL, Python, Node.js, and npm. Run these commands from the repository root.

1. Create the database and load sample data in order:

   ```bash
   mysql -u root -p < sql/01_schema.sql
   mysql -u root -p < sql/02_indexes.sql
   mysql -u root -p < sql/03_triggers.sql
   mysql -u root -p < sql/04_sample_data.sql
   ```

   **The sample data script truncates existing project tables.** Use a disposable local database.

2. Copy `backend/.env.example` to `backend/.env` and set `DB_HOST`, `DB_USER`, `DB_PASSWORD`, and `DB_NAME` for your MySQL installation. The local `.env` file is ignored by Git.
3. Install and start the API:

   ```bash
   python -m venv .venv
   python -m pip install -r backend/requirements.txt
   python backend/app.py
   ```

4. In a second terminal, install and start the UI:

   ```bash
   cd frontend
   npm ci
   npm run dev
   ```

Open `http://localhost:3000`. The Vite proxy expects Flask at `http://127.0.0.1:5000`. On Windows, activate `.venv` if you want the shell to use it; alternatively run `.venv/Scripts/python.exe` for the Python commands.

## Database concepts demonstrated

[`01_schema.sql`](sql/01_schema.sql) defines relationships such as rooms, participants, queue items, and votes. [`02_indexes.sql`](sql/02_indexes.sql) adds lookup indexes, and [`03_triggers.sql`](sql/03_triggers.sql) contains database-side rules. The API also uses transactions and row locking for selected concurrent operations; see the routes in [`backend/app.py`](backend/app.py) named `simulate_concurrent_votes` and `simulate_concurrent_votes_locked`.

The project is intended as a local demonstration. The seed users and development server are not a production authentication or deployment setup.
