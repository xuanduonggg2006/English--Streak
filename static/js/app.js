const speakButton = document.getElementById("speak-button");

const transcript = document.getElementById("transcript");
const message = document.getElementById("message");

const SpeechRecognition =
    window.SpeechRecognition ||
    window.webkitSpeechRecognition;


// Lấy dữ liệu từ Python Flask
async function loadData() {
    const response = await fetch("/api/state");
    const data = await response.json();

    document.getElementById("streak-count").textContent =
        data.streak;

    document.getElementById("best-streak").textContent =
        data.best_streak;

    document.getElementById("recovery-used").textContent =
        data.recovery_used;

    document.getElementById("recovery-remaining").textContent =
        data.recovery_remaining;

    document.getElementById("streak-message").textContent =
        data.recovery_pending
            ? "Bạn có thể khôi phục ngày hôm qua!"
            : "Hãy tiếp tục hành trình tiếng Anh nhé!";

    if (data.completed_today) {
        speakButton.disabled = true;
        speakButton.textContent = "✓ Đã hoàn thành hôm nay";
    }

    renderCalendar(data.dates);
    renderRewards(data.best_streak);

    loadMonthStats(data.dates);

    renderSentenceHistory(data.activities);
}


// Tính số ngày học trong tháng hiện tại
function loadMonthStats(dates) {
    const now = new Date();

    const currentMonth =
        `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,"0")}`;

    const total = dates.filter(
        day => day.startsWith(currentMonth)
    ).length;

    document.getElementById("month-days").textContent = total;
}


// Hiển thị lịch học
function renderCalendar(dates) {
    const calendar = document.getElementById("calendar");

    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth();

    const totalDays = new Date(year, month + 1, 0).getDate();

    const firstDay =
        (new Date(year, month, 1).getDay() + 6) % 7;

    calendar.innerHTML = "";

    const weekdays = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

    weekdays.forEach(day => {
        const div = document.createElement("div");
        div.textContent = day;
        calendar.appendChild(div);
    });

    for (let i = 0; i < firstDay; i++) {
        const empty = document.createElement("div");
        empty.style.visibility = "hidden";
        calendar.appendChild(empty);
    }

    for (let day = 1; day <= totalDays; day++) {
        const key =
            `${year}-${String(month+1).padStart(2,"0")}-${String(day).padStart(2,"0")}`;

        const div = document.createElement("div");
        div.textContent = day;

        if (dates.includes(key)) {
            div.classList.add("completed");
        }

        calendar.appendChild(div);
    }
}


// Hiển thị phần thưởng
function renderRewards(bestStreak) {
    const rewards = [
        { days: 3, name: "Beginner", icon: "🌱" },
        { days: 10, name: "Consistent", icon: "🥈" },
        { days: 20, name: "Dedicated", icon: "🏆" },
        { days: 30, name: "Master", icon: "💎" }
    ];

    const container = document.getElementById("rewards");

    container.innerHTML = "";

    rewards.forEach(reward => {
        const unlocked = bestStreak >= reward.days;

        const div = document.createElement("div");

        div.className = unlocked
            ? "reward"
            : "reward locked";

        div.innerHTML = `
            <span>${reward.icon}</span>
            <strong>${reward.days} ngày</strong>
            <p>${reward.name}</p>
            <small>${unlocked ? "Đã mở khóa" : "Chưa mở khóa"}</small>
        `;

        container.appendChild(div);
    });
}


// Gửi câu tiếng Anh lên Python
async function completeLearning(sentence) {
    const response = await fetch("/api/complete", {
        method: "POST",

        headers: {
            "Content-Type": "application/json"
        },

        body: JSON.stringify({
            sentence: sentence
        })
    });

    const result = await response.json();

    message.textContent = result.message;

    if (result.success) {
        transcript.textContent = sentence;

        await loadData();
    }

    return result.success;
}


// Bắt đầu nhận diện giọng nói
function startSpeaking() {

    if (!SpeechRecognition) {
        message.textContent =
            "Trình duyệt không hỗ trợ nhận diện giọng nói. Hãy thử Chrome hoặc Edge.";

        return;
    }

    const recognition = new SpeechRecognition();

    recognition.lang = "en-US";
    recognition.continuous = false;
    recognition.interimResults = true;

    let finalText = "";

    speakButton.disabled = true;
    speakButton.textContent = "🎙 Đang lắng nghe...";

    recognition.onresult = event => {
        let interimText = "";

        for (let i = event.resultIndex; i < event.results.length; i++) {
            const text = event.results[i][0].transcript;

            if (event.results[i].isFinal) {
                finalText += text;
            } else {
                interimText += text;
            }
        }

        transcript.textContent =
            finalText + " " + interimText;
    };

    recognition.onerror = event => {
        message.textContent =
            "Không thể nhận diện giọng nói: " + event.error;

        speakButton.disabled = false;
        speakButton.textContent = "🎙 Thử lại";
    };

    recognition.onend = async () => {
        const sentence = finalText.trim();

        if (sentence) {
            await completeLearning(sentence);
        } else {
            message.textContent =
                "Chưa nhận diện được câu nói. Bạn hãy thử lại nhé.";
        }

        speakButton.disabled =
            message.textContent.includes("đã hoàn thành");

        await loadData();

        if (!speakButton.disabled) {
            speakButton.textContent = "🎙 Bắt đầu nói tiếng Anh";
        }
    };

    try {
        recognition.start();
    } catch (error) {
        speakButton.disabled = false;
        message.textContent = "Không thể bật micro. Hãy thử lại.";
    }
}


speakButton.addEventListener("click", startSpeaking);

// ==================================
// ENGLISH STREAK - FOCUS & XP SYSTEM
// ==================================

const STORAGE_KEY = "english_streak_focus_v2";
const MAX_BACKGROUND_GAP_SECONDS = 4 * 60 * 60; // Chặn cộng dồn quá dài nếu máy ngủ đông qua nhiều giờ

const milestones = [
    {
        time: 10 * 60,
        bonus: 5,
        icon: "🌱",
        title: "TUYỆT VỜI!",
        message: "Bạn đã tập trung 10 phút. Một khởi đầu đáng tự hào!"
    },
    {
        time: 30 * 60,
        bonus: 10,
        icon: "🔥",
        title: "QUÁ ĐÁNG NỂ!",
        message: "30 phút tập trung! Bạn đang thực sự nghiêm túc với tiếng Anh!"
    },
    {
        time: 60 * 60,
        bonus: 20,
        icon: "🚀",
        title: "XUẤT SẮC!",
        message: "Một tiếng đồng hồ! Sự kiên trì của bạn thật đáng ngưỡng mộ!"
    },
    {
        time: 120 * 60,
        bonus: 40,
        icon: "🏆",
        title: "HUYỀN THOẠI!",
        message: "Hai tiếng tập trung! Một thành tích tuyệt vời. Hãy nghỉ ngơi một chút nhé!"
    }
];

function getTodayKey() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

function loadFocusData() {
    try {
        const saved = JSON.parse(
            localStorage.getItem(STORAGE_KEY)
        );

        if (saved && saved.date === getTodayKey()) {
            return saved;
        }
    } catch (error) {
        console.error("Không đọc được dữ liệu XP:", error);
    }

    return {
        date: getTodayKey(),
        seconds: 0,
        xp: 0,
        claimed: []
    };
}

let focusData = loadFocusData();
let lastFocusTime = Date.now();

function saveFocusData() {
    localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(focusData)
    );
}

function formatTime(seconds) {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const remainingSeconds = Math.floor(seconds % 60);

    return [
        hours,
        minutes,
        remainingSeconds
    ].map(value => String(value).padStart(2, "0")).join(":");
}

function getLevel(xp) {
    const level = Math.floor(xp / 100) + 1;
    const currentXP = xp % 100;

    return {
        level,
        currentXP,
        nextXP: 100
    };
}

function updateFocusUI() {
    document.getElementById("focus-timer").textContent =
        formatTime(focusData.seconds);

    document.getElementById("xp-total").textContent =
        focusData.xp + " XP";

    const levelInfo = getLevel(focusData.xp);

    document.getElementById("level-name").textContent =
        `Level ${levelInfo.level} - ${
            levelInfo.level === 1 ? "Beginner" :
            levelInfo.level === 2 ? "Learner" :
            levelInfo.level === 3 ? "Explorer" :
            levelInfo.level === 4 ? "Achiever" :
            "Master"
        }`;

    document.getElementById("xp-next").textContent =
        `${levelInfo.currentXP} / 100 XP`;

    document.getElementById("xp-progress-fill").style.width =
        levelInfo.currentXP + "%";

    document.getElementById("focus-status").textContent =
        document.visibilityState === "visible"
            ? "● Đang tập trung"
            : "● Chạy nền (khác tab)";
}

function showFocusReward(milestone) {
    const icon = document.getElementById("time-toast-icon");
    const title = document.getElementById("time-toast-title");
    const message = document.getElementById("time-toast-message");

    if (!icon || !title || !message) return;

    icon.textContent = milestone.icon;
    title.textContent = milestone.title;
    message.textContent =
        milestone.message + ` Bạn nhận được +${milestone.bonus} XP!`;

    document.getElementById("time-toast").classList.add("show");
}

function checkMilestones() {
    milestones.forEach(milestone => {
        if (
            focusData.seconds >= milestone.time &&
            !focusData.claimed.includes(milestone.time)
        ) {
            focusData.claimed.push(milestone.time);
            focusData.xp += milestone.bonus;

            saveFocusData();
            showFocusReward(milestone);
        }
    });
}

function closeTimeToast() {
    document.getElementById("time-toast").classList.remove("show");
}

function updateFocusTimer() {
    const now = Date.now();

    // Reset mốc thời gian nếu sang ngày mới
    if (focusData.date !== getTodayKey()) {
        focusData = {
            date: getTodayKey(),
            seconds: 0,
            xp: 0,
            claimed: []
        };
        lastFocusTime = now;
        updateFocusUI();
        saveFocusData();
        return;
    }

    const elapsed = (now - lastFocusTime) / 1000;

    if (elapsed > 0 && elapsed <= MAX_BACKGROUND_GAP_SECONDS) {
        const oldWholeMinutes = Math.floor(focusData.seconds / 60);

        focusData.seconds += elapsed;

        const newWholeMinutes = Math.floor(focusData.seconds / 60);

        // Mỗi phút tập trung được 1 XP.
        focusData.xp += newWholeMinutes - oldWholeMinutes;
    }

    lastFocusTime = now;

    checkMilestones();
    updateFocusUI();
    saveFocusData();
}

document.addEventListener("visibilitychange", () => {
    updateFocusTimer();
});

setInterval(updateFocusTimer, 1000);

function updateVietnamClock() {
  const el = document.getElementById("vn-datetime");
  if (!el) return;
  const now = new Date();
  const formatted = new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false
  }).format(now);
  el.textContent = "Việt Nam: " + formatted;
}

updateVietnamClock();
setInterval(updateVietnamClock, 1000);

updateFocusUI();

function renderSentenceHistory(activities = []) {
  const listEl = document.getElementById("sentence-history-list");
  if (!listEl) return;

  if (!Array.isArray(activities) || activities.length === 0) {
    listEl.innerHTML = '<li class="history-empty">Chưa có câu nào được lưu.</li>';
    return;
  }

  listEl.innerHTML = activities
    .map((item) => {
      const dateText = item.activity_date || "";
      const sentenceText = item.sentence ? `"${item.sentence}"` : "(Không có nội dung câu)";
      const badgeText = item.recovered ? " · Khôi phục" : "";
      return `
        <li class="history-item">
          <span class="history-date">${dateText}${badgeText}</span>
          <p class="history-sentence">${sentenceText}</p>
        </li>
      `;
    })
    .join("");
}

// Tải dữ liệu khi mở website
loadData();