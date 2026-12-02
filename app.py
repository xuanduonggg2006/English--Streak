
from flask import Flask, render_template, jsonify, request

from database import init_database, get_connection
from streak import get_streak_info, complete_today, get_today

app = Flask(__name__)

# Khởi tạo database
init_database()


@app.route("/")
def home():
    """Hiển thị trang chủ."""
    return render_template("index.html")


@app.route("/api/state")
def get_state():
    """Trả về trạng thái học tập."""

    info = get_streak_info()

    with get_connection() as conn:
        rows = conn.execute(
            "SELECT activity_date, sentence, recovered FROM activities ORDER BY activity_date DESC"
        ).fetchall()

    activities = [
        {
            "activity_date": row["activity_date"],
            "sentence": row["sentence"] or "",
            "recovered": bool(row["recovered"]),
        }
        for row in rows
    ]

    return jsonify({
    "success": True,
    **info,
    "activities": activities
    })


@app.route("/api/complete", methods=["POST"])
def complete():
    """Nhận câu tiếng Anh từ trình duyệt."""

    data = request.get_json(silent=True) or {}
    sentence = data.get("sentence", "")

    if not isinstance(sentence, str):
        return jsonify({
            "success": False,
            "message": "Dữ liệu câu nói không hợp lệ."
        }), 400

    success, message = complete_today(sentence)

    return jsonify({
        "success": success,
        "message": message,
        "state": get_streak_info()
    }), 200 if success else 400


@app.route("/api/history")
def history():
    """Lấy lịch sử học tập."""

    with get_connection() as conn:
        rows = conn.execute("""
            SELECT *
            FROM activities
            ORDER BY activity_date DESC
        """).fetchall()

    return jsonify([
        dict(row) for row in rows
    ])


if __name__ == "__main__":
    app.run(debug=True)
