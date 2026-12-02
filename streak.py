
from datetime import datetime, date, timedelta
from zoneinfo import ZoneInfo

from database import get_connection

VN_TIMEZONE = ZoneInfo("Asia/Ho_Chi_Minh")


def get_today():
    """Lấy ngày hiện tại theo múi giờ Việt Nam."""
    return datetime.now(VN_TIMEZONE).date().isoformat()


def get_dates():
    """Lấy toàn bộ ngày đã hoàn thành."""
    with get_connection() as conn:
        rows = conn.execute(
            "SELECT activity_date FROM activities"
        ).fetchall()

    return {row["activity_date"] for row in rows}


def get_recovery_usage(today):
    """Đếm số lượt khôi phục trong tháng hiện tại."""
    month = today[:7]

    with get_connection() as conn:
        row = conn.execute("""
            SELECT COUNT(*) AS total
            FROM activities
            WHERE recovered = 1
            AND recovery_used_on LIKE ?
        """, (month + "%",)).fetchone()

    return row["total"]


def get_best_streak(dates):
    """Tính chuỗi dài nhất trong lịch sử."""
    sorted_dates = sorted(dates)

    best = 0
    current = 0
    previous = None

    for day in sorted_dates:
        current_date = date.fromisoformat(day)

        if previous is not None and (
            current_date - previous
        ).days == 1:
            current += 1
        else:
            current = 1

        best = max(best, current)
        previous = current_date

    return best


def get_streak_info():
    """Tính chuỗi hiện tại và khả năng khôi phục."""

    today = date.fromisoformat(get_today())
    yesterday = today - timedelta(days=1)
    day_before = today - timedelta(days=2)

    today_key = today.isoformat()
    yesterday_key = yesterday.isoformat()
    before_key = day_before.isoformat()

    dates = get_dates()
    recovery_used = get_recovery_usage(today_key)

    # Đã hoàn thành hôm nay
    if today_key in dates:
        anchor = today

    # Hôm qua đã hoàn thành
    elif yesterday_key in dates:
        anchor = yesterday

    # Hôm qua bị bỏ lỡ nhưng vẫn có thể khôi phục
    elif (
        before_key in dates
        and recovery_used < 4
    ):
        anchor = day_before

    else:
        anchor = None

    streak = 0

    if anchor:
        cursor = anchor

        while cursor.isoformat() in dates:
            streak += 1
            cursor -= timedelta(days=1)

    return {
        "streak": streak,
        "best_streak": get_best_streak(dates),
        "completed_today": today_key in dates,
        "recovery_pending": (
            yesterday_key not in dates
            and before_key in dates
            and today_key not in dates
            and recovery_used < 4
        ),
        "recovery_used": recovery_used,
        "recovery_remaining": max(0, 4 - recovery_used),
        "dates": sorted(dates)
    }


def complete_today(sentence):
    """Hoàn thành nhiệm vụ hôm nay và tự khôi phục nếu đủ điều kiện."""

    today = date.fromisoformat(get_today())
    yesterday = today - timedelta(days=1)
    day_before = today - timedelta(days=2)

    today_key = today.isoformat()
    yesterday_key = yesterday.isoformat()
    before_key = day_before.isoformat()

    sentence = sentence.strip()

    if not sentence:
        return False, "Bạn chưa nói câu tiếng Anh nào."

    if len(sentence) > 300:
        return False, "Câu nói không được dài quá 300 ký tự."

    with get_connection() as conn:

        existing = conn.execute(
            "SELECT activity_date FROM activities WHERE activity_date = ?",
            (today_key,)
        ).fetchone()

        if existing:
            return False, "Bạn đã hoàn thành hôm nay rồi!"

        dates = {
            row["activity_date"]
            for row in conn.execute(
                "SELECT activity_date FROM activities"
            ).fetchall()
        }

        # Khôi phục đúng một ngày bị bỏ lỡ
        if (
            yesterday_key not in dates
            and before_key in dates
        ):
            usage = get_recovery_usage(today_key)

            if usage < 4:
                conn.execute("""
                    INSERT INTO activities (
                        activity_date,
                        sentence,
                        recovered,
                        recovery_used_on
                    )
                    VALUES (?, ?, 1, ?)
                """, (
                    yesterday_key,
                    "[Khôi phục chuỗi]",
                    today_key
                ))

        # Lưu ngày hôm nay
        conn.execute("""
            INSERT INTO activities (
                activity_date,
                sentence,
                recovered
            )
            VALUES (?, ?, 0)
        """, (today_key, sentence))

        conn.commit()

    return True, "Chúc mừng! Bạn đã giữ được chuỗi hôm nay."
