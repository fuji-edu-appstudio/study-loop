const storageKey = "study-loop-v2";
const ringLength = 590.62;

const defaults = {
  settings: {
    earnBase: 10,
    earnPlay: 5,
    dailyLimit: 60
  },
  bank: 0,
  sessions: [],
  play: [],
  notices: [],
  prompts: []
};

let state = loadState();
let todayKey = getLocalDateKey();
let selectedMinutes = 10;
let selectedSubject = "数学";
let selectedActivity = "ゲーム";
let selectedMastery = "self";
let selectedPosture = "desk";
let selectedQuestionCount = 3;
let selectedQuizMode = "memory";
let timer = createTimer(selectedMinutes);

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => Array.from(document.querySelectorAll(selector));

function createTimer(minutes) {
  return {
    totalSeconds: minutes * 60,
    remainingSeconds: minutes * 60,
    intervalId: null,
    running: false,
    startedAt: null
  };
}

function getLocalDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (!saved) return structuredClone(defaults);
    const merged = {
      ...structuredClone(defaults),
      ...saved,
      settings: { ...defaults.settings, ...saved.settings }
    };
    merged.sessions = Array.isArray(merged.sessions) ? merged.sessions : [];
    merged.play = Array.isArray(merged.play) ? merged.play : [];
    merged.notices = Array.isArray(merged.notices) ? merged.notices : [];
    merged.prompts = Array.isArray(merged.prompts) ? merged.prompts : [];
    return merged;
  } catch {
    return structuredClone(defaults);
  }
}

function saveState() {
  localStorage.setItem(storageKey, JSON.stringify(state));
}

function todaySessions() {
  return state.sessions.filter((session) => session.date === todayKey);
}

function todayPlaySpends() {
  return state.play.filter((entry) => entry.date === todayKey && entry.type === "spend");
}

function todayNotices() {
  return state.notices.filter((notice) => notice.date === todayKey);
}

function todayPrompts() {
  return state.prompts.filter((prompt) => prompt.date === todayKey);
}

function sessionsForDate(dateKey) {
  return state.sessions.filter((session) => session.date === dateKey);
}

function sum(items, field) {
  return items.reduce((total, item) => total + Number(item[field] || 0), 0);
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function addDays(date, amount) {
  const next = new Date(date);
  next.setDate(next.getDate() + amount);
  return next;
}

function streakDays() {
  let streak = 0;
  let cursor = new Date();

  for (;;) {
    const key = getLocalDateKey(cursor);
    if (!sessionsForDate(key).length) break;
    streak += 1;
    cursor = addDays(cursor, -1);
  }

  return streak;
}

function badgeName() {
  const total = state.sessions.length;
  const streak = streakDays();
  const explained = state.sessions.filter((session) => session.mastery === "explain").length;
  if (explained >= 10) return "説明名人";
  if (streak >= 14) return "習慣マスター";
  if (streak >= 7) return "1週間達成";
  if (streak >= 3) return "リズム作り";
  if (total >= 10) return "10回達成";
  if (total >= 3) return "いい感じ";
  return "スタート";
}

const quizTemplates = {
  "数学": [
    (range) => `${range}から、答えを見ずに1問解く。途中式も書く。`,
    (range) => `${range}で間違えやすい問題を1つ選び、なぜ間違えそうか説明する。`,
    (range) => `${range}の問題を数字だけ少し変えたつもりで、解き方を声に出す。`,
    (range) => `${range}の中から、公式やルールを1つ選んで例つきで説明する。`
  ],
  "英語": [
    (range) => `${range}の単語を見ずに5個書く。`,
    (range) => `${range}の英文を1つ選び、日本語から英語に戻す。`,
    (range) => `${range}の文法を使って、自分の例文を1つ作る。`,
    (range) => `${range}で覚えにくい単語を1つ選び、発音しながら3回書く。`
  ],
  "国語": [
    (range) => `${range}を読んだあと、何も見ずに大事なことを3つ言う。`,
    (range) => `${range}の言葉を1つ選び、意味を自分の言葉で説明する。`,
    (range) => `${range}の文章から、筆者が言いたいことを一文でまとめる。`,
    (range) => `${range}でわからなかった言葉を1つ、例文つきで覚える。`
  ],
  "理科": [
    (range) => `${range}の用語を1つ選び、何も見ずに説明する。`,
    (range) => `${range}のしくみを、原因と結果に分けて説明する。`,
    (range) => `${range}から一問一答を3つ作って答える。`,
    (range) => `${range}の図や表を見ずに、ポイントを声に出す。`
  ],
  "社会": [
    (range) => `${range}の人物・地名・用語から3つ選び、説明する。`,
    (range) => `${range}の出来事を、理由と結果に分けて言う。`,
    (range) => `${range}から一問一答を3つ作って答える。`,
    (range) => `${range}の年号や場所を、地図や流れとセットで思い出す。`
  ],
  "その他": [
    (range) => `${range}で覚えたいことを3つ、何も見ずに言う。`,
    (range) => `${range}を自分の言葉で説明する。`,
    (range) => `${range}から小テストを3問作って答える。`,
    (range) => `${range}で怪しいところを1つ選び、もう一回やる。`
  ]
};

function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60).toString().padStart(2, "0");
  const rest = Math.floor(seconds % 60).toString().padStart(2, "0");
  return `${minutes}:${rest}`;
}

function currentElapsedMinutes() {
  const elapsedSeconds = timer.totalSeconds - timer.remainingSeconds;
  return Math.max(0, Math.round(elapsedSeconds / 60));
}

function nextRecommendedMinutes() {
  const maxToday = Math.max(0, ...todaySessions().map((session) => session.minutes));
  if (maxToday >= 15) return 20;
  if (maxToday >= 10) return 15;
  return 10;
}

function switchView(viewName) {
  $$(".nav-button").forEach((button) => {
    button.classList.toggle("is-active", button.dataset.view === viewName);
  });
  $$(".view").forEach((view) => view.classList.remove("is-visible"));
  $(`#${viewName}-view`).classList.add("is-visible");
}

function chooseMinutes(minutes) {
  selectedMinutes = minutes;
  pauseTimer();
  timer = createTimer(minutes);
  $$(".choice-button").forEach((button) => {
    button.classList.toggle("is-selected", Number(button.dataset.minutes) === minutes);
  });
  updateTimerDisplay();
}

function updateTimerDisplay() {
  $("#timerTime").textContent = formatTime(timer.remainingSeconds);
  $("#timerMode").textContent = timer.running ? "やっている" : timer.remainingSeconds === 0 ? "できた" : "まだ始めていない";
  $("#startTimer").textContent = `${selectedMinutes}分スタート`;
  const elapsed = timer.totalSeconds - timer.remainingSeconds;
  const progress = timer.totalSeconds ? elapsed / timer.totalSeconds : 0;
  $("#ringProgress").style.strokeDashoffset = `${ringLength - ringLength * progress}`;
}

function startTimer() {
  if (timer.running) return;
  if (!timer.startedAt) timer.startedAt = new Date().toISOString();

  timer.running = true;
  timer.intervalId = setInterval(() => {
    timer.remainingSeconds = Math.max(0, timer.remainingSeconds - 1);
    updateTimerDisplay();
    if (timer.remainingSeconds === 0) {
      pauseTimer();
      $("#timerMode").textContent = "できた";
    }
  }, 1000);
  updateTimerDisplay();
}

function pauseTimer() {
  timer.running = false;
  clearInterval(timer.intervalId);
  timer.intervalId = null;
  updateTimerDisplay();
}

function resetTimer() {
  pauseTimer();
  timer = createTimer(selectedMinutes);
  updateTimerDisplay();
}

function finishSession() {
  const elapsed = currentElapsedMinutes();
  const minutes = timer.remainingSeconds === 0 ? selectedMinutes : Math.max(1, elapsed || selectedMinutes);
  const earned = Math.floor(minutes / state.settings.earnBase) * state.settings.earnPlay;
  const goal = $("#tinyGoal").value.trim();

  pauseTimer();

  state.sessions.push({
    id: crypto.randomUUID(),
    date: todayKey,
    savedAt: new Date().toISOString(),
    subject: selectedSubject,
    goal: goal || "まず座って始めた",
    minutes,
    mastery: selectedMastery,
    posture: selectedPosture
  });

  if (earned > 0) {
    state.bank += earned;
    state.play.push({
      id: crypto.randomUUID(),
      date: todayKey,
      savedAt: new Date().toISOString(),
      type: "earn",
      minutes: earned,
      note: `${minutes}分勉強`
    });
  }

  $("#tinyGoal").value = "";
  saveState();
  selectedMinutes = nextRecommendedMinutes();
  chooseMinutes(selectedMinutes);
  render();
}

function noticeDistraction() {
  state.notices.push({
    id: crypto.randomUUID(),
    date: todayKey,
    savedAt: new Date().toISOString(),
    minutes: currentElapsedMinutes(),
    note: "気がそれたことに気づいた"
  });
  saveState();
  $("#noticingText").textContent = "記録しました。気づけたので、また戻ればOKです。";
  render();
}

function spendPlay(minutes) {
  const spentToday = sum(todayPlaySpends(), "minutes");
  const remainingLimit = Math.max(0, state.settings.dailyLimit - spentToday);
  const spend = Math.min(minutes, state.bank, remainingLimit);
  if (spend <= 0) return;

  state.bank -= spend;
  state.play.push({
    id: crypto.randomUUID(),
    date: todayKey,
    savedAt: new Date().toISOString(),
    type: "spend",
    minutes: spend,
    note: selectedActivity
  });
  saveState();
  render();
}

function saveSettings() {
  state.settings = {
    earnBase: Number($("#earnBase").value || 10),
    earnPlay: Number($("#earnPlay").value || 5),
    dailyLimit: Number($("#dailyLimit").value || 60)
  };
  saveState();
  render();
}

function renderHome() {
  const sessions = todaySessions();
  const focusMinutes = sum(sessions, "minutes");
  const next = nextRecommendedMinutes();
  const streak = streakDays();
  const selfCount = sessions.filter((session) => session.mastery === "self" || session.mastery === "explain").length;
  const reviewCount = sessions.filter((session) => session.mastery === "review").length;

  $("#todayTitle").textContent = focusMinutes > 0 ? "できた分だけ、次を少し軽く選ぼう" : "まず10分、座って始めよう";
  $("#focusMinutes").textContent = focusMinutes;
  $("#playMinutes").textContent = state.bank;
  $("#streakDays").textContent = streak;
  $("#nextMinutes").textContent = `${next}分`;
  $("#bankMinutes").textContent = state.bank;
  $("#badgeName").textContent = badgeName();
  $("#totalSessions").textContent = `${state.sessions.length}回`;
  $("#achievementTitle").textContent = streak > 0 ? `${streak}日続いています` : "今日の一歩を作ろう";
  $("#achievementMessage").textContent =
    focusMinutes > 0
      ? `今日は${focusMinutes}分、自力OKが${selfCount}件、もう一回が${reviewCount}件。戻る場所が見えたら勉強は強くなります。`
      : "10分座れたら、その日はもう前に進んでいます。範囲を小さく決めるほど始めやすくなります。";

  $$(".level-card").forEach((card) => {
    card.classList.toggle("is-current", Number(card.dataset.level) === next);
  });

  renderWeekGrid();
  renderEffortGrid();
  renderParentSummary();

  const todayLog = $("#todayLog");
  todayLog.innerHTML = "";
  if (!sessions.length) {
    todayLog.innerHTML = '<div class="history-item">まだ記録はありません。範囲を小さく決めて10分だけ始めてみよう。</div>';
  } else {
    [...sessions].reverse().slice(0, 5).forEach((session) => {
      const item = document.createElement("div");
      item.className = "history-item";
      item.innerHTML = `<strong>${escapeHtml(session.subject)} ${session.minutes}分</strong><br><span>${escapeHtml(session.goal)}</span><em>${masteryLabel(session.mastery)}</em><em>${postureLabel(session.posture)}</em>`;
      todayLog.append(item);
    });
  }

  renderReviewLog();

  const noticeLog = $("#noticeLog");
  noticeLog.innerHTML = "";
  const notices = todayNotices();
  if (!notices.length) {
    noticeLog.innerHTML = '<div class="history-item">気がそれたら、ここに「気づいた」記録が残ります。</div>';
  } else {
    [...notices].reverse().slice(0, 5).forEach((notice) => {
      const item = document.createElement("div");
      item.className = "history-item";
      item.innerHTML = `<strong>${notice.minutes}分ごろ</strong><br><span>${escapeHtml(notice.note)}</span>`;
      noticeLog.append(item);
    });
  }
}

function renderEffortGrid() {
  const sessions = todaySessions();
  const prompts = todayPrompts();
  const selfCount = sessions.filter((session) => session.mastery === "self" || session.mastery === "explain").length;
  const explainCount = sessions.filter((session) => session.mastery === "explain").length;
  const reviewCount = sessions.filter((session) => session.mastery === "review").length;
  const postureCount = sessions.filter((session) => session.posture).length;
  const efforts = [
    { label: "座って始めた", active: sessions.length > 0, value: `${sessions.length}回` },
    { label: "寝ながらしなかった", active: postureCount > 0, value: `${postureCount}回` },
    { label: "自力で考えた", active: selfCount > 0, value: `${selfCount}件` },
    { label: "説明できた", active: explainCount > 0, value: `${explainCount}件` },
    { label: "戻る場所を見つけた", active: reviewCount > 0, value: `${reviewCount}件` },
    { label: "問題を作った", active: prompts.length > 0, value: `${prompts.length}回` }
  ];

  const grid = $("#effortGrid");
  grid.innerHTML = "";
  efforts.forEach((effort) => {
    const item = document.createElement("div");
    item.className = `effort-item${effort.active ? " is-active" : ""}`;
    item.innerHTML = `<strong>${escapeHtml(effort.label)}</strong><span>${effort.active ? effort.value : "まだ"}</span>`;
    grid.append(item);
  });
}

function parentSummaryText() {
  const sessions = todaySessions();
  const prompts = todayPrompts();
  const minutes = sum(sessions, "minutes");
  const selfCount = sessions.filter((session) => session.mastery === "self" || session.mastery === "explain").length;
  const reviewItems = sessions.filter((session) => session.mastery === "review").map((session) => session.goal);
  const ranges = sessions.map((session) => session.goal).filter(Boolean).slice(-3);

  if (!sessions.length && !prompts.length) {
    return "今日はまだ記録がありません。10分だけ始めたら、ここにまとめが出ます。";
  }

  return [
    `今日のStudy Loop`,
    `勉強: ${minutes}分`,
    `自力OK: ${selfCount}件`,
    `問題づくり: ${prompts.length}回`,
    ranges.length ? `やった範囲: ${ranges.join(" / ")}` : "",
    reviewItems.length ? `もう一回: ${reviewItems.slice(-3).join(" / ")}` : "もう一回: なし"
  ].filter(Boolean).join("\n");
}

function renderParentSummary() {
  $("#parentSummary").value = parentSummaryText();
}

async function copySummary() {
  renderParentSummary();
  const summary = $("#parentSummary").value;
  try {
    await navigator.clipboard.writeText(summary);
    $("#copySummary").textContent = "コピー済み";
    setTimeout(() => {
      $("#copySummary").textContent = "コピー";
    }, 1400);
  } catch {
    $("#parentSummary").focus();
    $("#parentSummary").select();
  }
}

function masteryLabel(mastery) {
  if (mastery === "explain") return "説明できる";
  if (mastery === "review") return "もう一回";
  return "自力OK";
}

function postureLabel(posture) {
  if (posture === "stand") return "立って音読";
  if (posture === "move") return "歩いて暗記";
  return "机で座る";
}

function renderReviewLog() {
  const reviewLog = $("#reviewLog");
  const reviews = [...state.sessions]
    .filter((session) => session.mastery === "review")
    .reverse()
    .slice(0, 5);

  reviewLog.innerHTML = "";
  if (!reviews.length) {
    reviewLog.innerHTML = '<div class="history-item">「もう一回」を選ぶと、ここに次回戻る場所が残ります。</div>';
    return;
  }

  reviews.forEach((session) => {
    const item = document.createElement("div");
    item.className = "history-item review-item";
    item.innerHTML = `<strong>${escapeHtml(session.subject)}</strong><br><span>${escapeHtml(session.goal)}</span>`;
    reviewLog.append(item);
  });
}

function renderWeekGrid() {
  const grid = $("#weekGrid");
  const dayLabels = ["日", "月", "火", "水", "木", "金", "土"];
  grid.innerHTML = "";

  for (let offset = 6; offset >= 0; offset -= 1) {
    const date = addDays(new Date(), -offset);
    const key = getLocalDateKey(date);
    const minutes = sum(sessionsForDate(key), "minutes");
    const cell = document.createElement("div");
    cell.className = `day-cell${minutes > 0 ? " is-done" : ""}`;
    cell.innerHTML = `<strong>${dayLabels[date.getDay()]}</strong><span>${minutes > 0 ? minutes : "-"}</span>`;
    grid.append(cell);
  }
}

function renderPlay() {
  $("#playRuleText").textContent = `勉強${state.settings.earnBase}分で遊び${state.settings.earnPlay}分。1日の使用上限は${state.settings.dailyLimit}分。`;
  $("#earnBase").value = state.settings.earnBase;
  $("#earnPlay").value = state.settings.earnPlay;
  $("#dailyLimit").value = state.settings.dailyLimit;

  const history = $("#playHistory");
  history.innerHTML = "";
  const entries = [...state.play].reverse().slice(0, 10);
  if (!entries.length) {
    history.innerHTML = '<div class="history-item">まだ履歴はありません。</div>';
    return;
  }

  entries.forEach((entry) => {
    const item = document.createElement("div");
    item.className = "history-item";
    const sign = entry.type === "earn" ? "+" : "-";
    item.innerHTML = `<strong>${sign}${entry.minutes}分</strong><br><span>${escapeHtml(entry.note)}</span>`;
    history.append(item);
  });
}

function updateQuizSubjectLabel() {
  $("#quizSubjectLabel").textContent = selectedSubject;
}

function quizRange() {
  return $("#quizRange").value.trim() || $("#tinyGoal").value.trim() || "今日の範囲";
}

function pickQuestions(subject, range) {
  const templates = quizTemplates[subject] || quizTemplates["その他"];
  const shuffled = templates.map((template) => template(range)).sort(() => Math.random() - 0.5);
  return Array.from({ length: selectedQuestionCount }, (_, index) => {
    const base = shuffled[index % shuffled.length];
    return index < shuffled.length ? base : `${base} もう一度、別の例で考える。`;
  });
}

function generateQuiz() {
  const range = quizRange();
  const questions = pickQuestions(selectedSubject, range);
  const list = $("#quizList");
  list.innerHTML = "";

  questions.forEach((question, index) => {
    const item = document.createElement("div");
    item.className = "quiz-card";
    item.innerHTML = `<strong>問題 ${index + 1}</strong><p>${escapeHtml(question)}</p><span>答えを見る前に30秒考える</span>`;
    list.append(item);
  });

  makeAiPrompt();
}

function makeAiPrompt() {
  const range = quizRange();
  const modeText = {
    memory: "暗記問題",
    similar: "類題",
    mixed: "暗記問題と類題を半分ずつ"
  }[selectedQuizMode];

  $("#aiPrompt").value = `あなたは中学1年生の自学を助ける先生です。
このあと添付する教科書・ワーク・ノートのスクショ画像を読み取ってください。

科目: ${selectedSubject}
範囲: ${range}
作る問題数: ${selectedQuestionCount}問
問題の種類: ${modeText}

スクショの内容だけを使って、ただ読むだけで終わらない確認問題を作ってください。
条件:
- 最初に「問題」だけを出す
- そのあとに「答え」と「短い解説」をまとめる
- 暗記問題の場合は、重要語句・意味・理由・流れを確認する
- 類題の場合は、スクショ内の例題と同じ考え方で解ける問題にする
- 中1が自力で解ける難しさにする
- 画像から読み取れない部分は推測せず「読み取れない」と書く
- 1問は「自分の言葉で説明する」問題にする
- 1問は「間違えやすいポイント」を確認する問題にする
- 最後に「もう一回やるべき問題」を1つ選んでください`;
}

async function copyAiPrompt() {
  makeAiPrompt();
  const prompt = $("#aiPrompt").value;
  try {
    await navigator.clipboard.writeText(prompt);
    $("#copyAiPrompt").textContent = "コピー済み";
    setTimeout(() => {
      $("#copyAiPrompt").textContent = "コピー";
    }, 1400);
  } catch {
    $("#aiPrompt").focus();
    $("#aiPrompt").select();
  }
}

function savePrompt() {
  makeAiPrompt();
  state.prompts.push({
    id: crypto.randomUUID(),
    date: todayKey,
    savedAt: new Date().toISOString(),
    subject: selectedSubject,
    range: quizRange(),
    count: selectedQuestionCount,
    mode: selectedQuizMode,
    prompt: $("#aiPrompt").value
  });
  saveState();
  renderPromptHistory();
  $("#savePrompt").textContent = "記録済み";
  setTimeout(() => {
    $("#savePrompt").textContent = "記録";
  }, 1400);
}

function quizModeLabel(mode) {
  if (mode === "similar") return "類題";
  if (mode === "mixed") return "両方";
  return "暗記問題";
}

function renderPromptHistory() {
  const target = $("#promptHistory");
  target.innerHTML = "";
  const prompts = [...state.prompts].reverse().slice(0, 5);

  if (!prompts.length) {
    target.innerHTML = '<div class="history-item">作ったプロンプトを記録すると、ここに残ります。</div>';
    return;
  }

  prompts.forEach((entry) => {
    const item = document.createElement("div");
    item.className = "history-item";
    item.innerHTML = `<strong>${escapeHtml(entry.subject)} ${entry.count}問 ${quizModeLabel(entry.mode)}</strong><br><span>${escapeHtml(entry.range)}</span>`;
    target.append(item);
  });
}

function render() {
  todayKey = getLocalDateKey();
  renderHome();
  renderPlay();
  renderPromptHistory();
  updateQuizSubjectLabel();
  updateTimerDisplay();
}

function exportData() {
  $("#dataOutput").value = JSON.stringify(state, null, 2);
}

function clearData() {
  const ok = confirm("すべての記録をリセットしますか？");
  if (!ok) return;
  state = structuredClone(defaults);
  saveState();
  resetTimer();
  render();
}

$$(".nav-button").forEach((button) => {
  button.addEventListener("click", () => switchView(button.dataset.view));
});

$$("[data-view-jump]").forEach((button) => {
  button.addEventListener("click", () => switchView(button.dataset.viewJump));
});

$$("[data-focus-goal]").forEach((button) => {
  button.addEventListener("click", () => {
    $("#tinyGoal").focus();
    $("#tinyGoal").scrollIntoView({ behavior: "smooth", block: "center" });
  });
});

$$(".choice-button").forEach((button) => {
  button.addEventListener("click", () => chooseMinutes(Number(button.dataset.minutes)));
});

$$(".subject-pills .pill").forEach((button) => {
  button.addEventListener("click", () => {
    selectedSubject = button.dataset.subject;
    $$(".subject-pills .pill").forEach((pill) => pill.classList.remove("is-selected"));
    button.classList.add("is-selected");
    updateQuizSubjectLabel();
    makeAiPrompt();
  });
});

$$(".activity-pills .pill").forEach((button) => {
  button.addEventListener("click", () => {
    selectedActivity = button.dataset.activity;
    $$(".activity-pills .pill").forEach((pill) => pill.classList.remove("is-selected"));
    button.classList.add("is-selected");
  });
});

$$(".mastery-pills .pill").forEach((button) => {
  button.addEventListener("click", () => {
    selectedMastery = button.dataset.mastery;
    $$(".mastery-pills .pill").forEach((pill) => pill.classList.remove("is-selected"));
    button.classList.add("is-selected");
  });
});

$$(".posture-pills .pill").forEach((button) => {
  button.addEventListener("click", () => {
    selectedPosture = button.dataset.posture;
    $$(".posture-pills .pill").forEach((pill) => pill.classList.remove("is-selected"));
    button.classList.add("is-selected");
  });
});

$$(".count-pills .pill").forEach((button) => {
  button.addEventListener("click", () => {
    selectedQuestionCount = Number(button.dataset.count);
    $$(".count-pills .pill").forEach((pill) => pill.classList.remove("is-selected"));
    button.classList.add("is-selected");
    makeAiPrompt();
  });
});

$$(".quiz-mode-pills .pill").forEach((button) => {
  button.addEventListener("click", () => {
    selectedQuizMode = button.dataset.quizMode;
    $$(".quiz-mode-pills .pill").forEach((pill) => pill.classList.remove("is-selected"));
    button.classList.add("is-selected");
    makeAiPrompt();
  });
});

$$("[data-spend]").forEach((button) => {
  button.addEventListener("click", () => spendPlay(Number(button.dataset.spend)));
});

$("#startTimer").addEventListener("click", startTimer);
$("#pauseTimer").addEventListener("click", pauseTimer);
$("#resetTimer").addEventListener("click", resetTimer);
$("#finishSession").addEventListener("click", finishSession);
$("#noticedButton").addEventListener("click", noticeDistraction);
$("#saveSettings").addEventListener("click", saveSettings);
$("#exportData").addEventListener("click", exportData);
$("#clearData").addEventListener("click", clearData);
$("#generateQuiz").addEventListener("click", generateQuiz);
$("#makeAiPrompt").addEventListener("click", makeAiPrompt);
$("#copyAiPrompt").addEventListener("click", copyAiPrompt);
$("#savePrompt").addEventListener("click", savePrompt);
$("#copySummary").addEventListener("click", copySummary);

chooseMinutes(nextRecommendedMinutes());
makeAiPrompt();
render();

if ("serviceWorker" in navigator && location.protocol !== "file:") {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}
