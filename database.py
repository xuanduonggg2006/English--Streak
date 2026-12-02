
import sqlite3
from pathlib import Path

# Đường dẫn lưu database
BASE_DIR = Path(__file__).resolve().parent
DATABASE_PATH = BASE_DIR / "instance" / "english_streak.db"


def get_connection():
    """Tạo kết nối đến SQLite."""
    DATABASE_PATH.parent.mkdir(exist_ok=True)

    connection = sqlite3.connect(DATABASE_PATH)
    connection.row_factory = sqlite3.Row

    return connection


def init_database():
    """Tạo bảng dữ liệu nếu chưa tồn tại."""

    with get_connection() as conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS activities (
                activity_date TEXT PRIMARY KEY,
                sentence TEXT NOT NULL,
                recovered INTEGER DEFAULT 0,
                recovery_used_on TEXT,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP
            )
        """)

        conn.commit()
