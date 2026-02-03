import os
from pathlib import Path

import mysql.connector
from mysql.connector import Error


def _load_env_file():
    """Load key=value pairs from backend/.env into process env (if present)."""
    env_path = Path(__file__).resolve().parent / ".env"
    if not env_path.exists():
        return

    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        # Local backend/.env should be authoritative for this project.
        os.environ[key] = value


_load_env_file()


def get_db():
    host = os.getenv("DB_HOST", "localhost")
    user = os.getenv("DB_USER", "root")
    password = os.getenv("DB_PASSWORD", "")
    database = os.getenv("DB_NAME", "music_system")
    try:
        return mysql.connector.connect(
            host=host,
            user=user,
            password=password,
            database=database,
        )
    except Error as exc:
        raise Error(
            f"Database connection failed: {exc}. "
            "Set DB_HOST/DB_USER/DB_PASSWORD/DB_NAME in backend/.env "
            "(see backend/.env.example)."
        ) from exc
