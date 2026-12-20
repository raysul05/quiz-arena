const roomRef = db.ref("room");
const playersRef = db.ref("room/players");
const resultsRef = db.ref("room/results");
const statusRef = db.ref("room/status");

const SFX = {
  ctx: null,
  muted: false,
  init() {
    if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)();
  },
  vibrate(pattern) {
    if (!this.muted && navigator.vibrate) {
      navigator.vibrate(pattern);
    }
  },
  play(type) {
    if (this.muted) return;
    this.init();
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.connect(gain);
    gain.connect(this.ctx.destination);

    const now = this.ctx.currentTime;
    if (type === "correct") {
      this.vibrate(40);
      osc.type = "triangle";
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.exponentialRampToValueAtTime(783.99, now + 0.12);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.start(now);
      osc.stop(now + 0.22);
    } else if (type === "wrong") {
      this.vibrate([50, 40, 50]);
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.linearRampToValueAtTime(160, now + 0.2);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.start(now);
      osc.stop(now + 0.28);
    } else if (type === "finish") {
      this.vibrate([60, 40, 120]);
      osc.type = "sine";
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.setValueAtTime(659.25, now + 0.1);
      osc.frequency.setValueAtTime(783.99, now + 0.2);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      osc.start(now);
      osc.stop(now + 0.45);
    }
  }
};


const CORE = {
  playerId: null,
  playerName: "",
  currentMode: null,
  startTime: 0,
  timerInterval: null,
  state: { index: 0, correct: 0, streak: 0, bestStreak: 0 },
  hasStarted: false,
  isFinished: false,
  latestResults: [],
  shuffledQuestions: [],
  answerHistory: [],

  showScreen(id) {
    document.querySelectorAll(".screen").forEach(s => s.classList.remove("active"));
    document.getElementById(id).classList.add("active");
  },

    vibrate(pattern) {
    if (!this.muted && navigator.vibrate) {
      navigator.vibrate(pattern);
    }
  },
  shuffle(arr) {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  },

  rankBadge(index) {
    if (index === 0) return "🥇 1";
    if (index === 1) return "🥈 2";
    if (index === 2) return "🥉 3";
    return index + 1;
  },

  rankClass(index) {
    if (index === 0) return "rank-1";
    if (index === 1) return "rank-2";
    if (index === 2) return "rank-3";
    return "";
  },

  saveSession() {
    if (!this.playerId) return;
    sessionStorage.setItem(
      "quiz_arena_session",
      JSON.stringify({
        playerId: this.playerId,
        playerName: this.playerName,
        currentMode: this.currentMode,
        state: this.state,
        startTime: this.startTime,
        hasStarted: this.hasStarted,
        isFinished: this.isFinished,
        shuffledQuestions: this.shuffledQuestions,
        answerHistory: this.answerHistory
      })
    );
  },

  async tryRestoreSession() {
    const raw = sessionStorage.getItem("quiz_arena_session");
    if (!raw) return;
    try {
      const saved = JSON.parse(raw);
      const statusSnap = await statusRef.once("value");
      const status = statusSnap.val();
      if (!status || status === "waiting") {
        sessionStorage.removeItem("quiz_arena_session");
        return;
      }

      this.playerId = saved.playerId;
      this.playerName = saved.playerName;
      this.currentMode = saved.currentMode;
      this.state = saved.state || { index: 0, correct: 0, streak: 0, bestStreak: 0 };
      this.startTime = saved.startTime || performance.now();
      this.hasStarted = saved.hasStarted;
      this.isFinished = saved.isFinished;
      this.shuffledQuestions = saved.shuffledQuestions || [];
      this.answerHistory = saved.answerHistory || [];

      this.attachStatusListener();

      if (this.isFinished || status === "ended") {
        this.finishGame(status === "ended");
      } else if (this.currentMode && this.shuffledQuestions.length) {
        document.getElementById("hud-mode").textContent = window.GAMES[this.currentMode].name;
        this.showScreen("screen-game");
        this.startTimer();
        this.renderQuestion();
      } else if (status === "started") {
        this.showScreen("screen-select");
      }
    } catch {
      sessionStorage.removeItem("quiz_arena_session");
    }
  },

  init() {
    document.getElementById("btn-join").addEventListener("click", () => this.joinLobby());

    document.getElementById("btn-mute").addEventListener("click", e => {
      SFX.muted = !SFX.muted;
      e.target.textContent = SFX.muted ? "🔇" : "🔊";
    });

    document.getElementById("btn-toggle-review").addEventListener("click", () => {
      const box = document.getElementById("answer-review");
      box.style.display = box.style.display === "none" ? "block" : "none";
    });

  //back to login
        document.getElementById("btn-back-login").addEventListener("click", () => {
      clearInterval(this.timerInterval);
      statusRef.off("value");
      playersRef.off("value");
      resultsRef.off("value");

      sessionStorage.removeItem("quiz_arena_session");

      this.playerId = null;
      this.playerName = "";
      this.currentMode = null;
      this.hasStarted = false;
      this.isFinished = false;
      this.shuffledQuestions = [];
      this.answerHistory = [];
      this.state = { index: 0, correct: 0, streak: 0, bestStreak: 0 };

      document.getElementById("player-name").value = "";
      document.getElementById("login-error").textContent = "";
      document.getElementById("answer-review").style.display = "none";

      this.showScreen("screen-login");
    });

        // Collapsible QR Toggle
    document.getElementById("btn-toggle-qr").addEventListener("click", () => {
      const body = document.getElementById("qr-collapse-body");
      const arrow = document.getElementById("qr-arrow");
      const isHidden = body.style.display === "none";
      body.style.display = isHidden ? "block" : "none";
      arrow.textContent = isHidden ? "▴" : "▾";
    });

    // Click QR to Zoom / Click modal to Close
    document.getElementById("admin-qr-img").addEventListener("click", () => {
      document.getElementById("qr-modal").classList.add("active");
    });

    document.getElementById("qr-modal").addEventListener("click", () => {
      document.getElementById("qr-modal").classList.remove("active");
    });


    // Admin Controls
    document.getElementById("btn-open-admin").addEventListener("click", () => {
      const pin = prompt("Enter Game Master PIN:");
      if (pin === ADMIN_PIN) {
        this.showScreen("screen-admin");
        this.renderAdminQR();
        this.listenAdminDashboard();
      } else if (pin !== null) {
        alert("Incorrect PIN.");
      }
    });

    document.getElementById("btn-admin-start").addEventListener("click", () => {
      statusRef.set("started");
      document.getElementById("admin-status-text").textContent =
        "Game STARTED & locked! New late joins are blocked.";
    });

    document.getElementById("btn-admin-end").addEventListener("click", () => {
      if (!confirm("Force-end the round now and send all playing students to the leaderboard?")) return;
      statusRef.set("ended");
      document.getElementById("admin-status-text").textContent =
        "Round ENDED by Game Master. Showing final leaderboard.";
    });

    document.getElementById("btn-admin-export").addEventListener("click", () => this.exportCSV());

    document.getElementById("btn-admin-reset").addEventListener("click", async () => {
      if (!confirm("Clear all players and leaderboard scores for a new round?")) return;
      try {
        await Promise.all([
          statusRef.set("waiting"),
          playersRef.remove(),
          resultsRef.remove()
        ]);
        document.getElementById("admin-status-text").textContent = "Room reset. Waiting for students...";
      } catch (err) {
        alert("Reset failed: " + err.message);
      }
    });

    document.getElementById("btn-admin-back").addEventListener("click", () => {
      this.showScreen("screen-login");
    });

    document.querySelectorAll(".game-card").forEach(card => {
      card.addEventListener("click", () => this.selectGame(card.dataset.mode));
    });

    this.tryRestoreSession();
  },

   renderAdminQR() {
    const url = window.location.href.split("?")[0];
    const urlEl = document.getElementById("admin-join-url");
    const imgEl = document.getElementById("admin-qr-img");
    const modalImg = document.getElementById("qr-modal-img");
    const modalUrl = document.getElementById("qr-modal-url");

    if (urlEl) urlEl.textContent = url;
    if (modalUrl) modalUrl.textContent = url;
    if (imgEl) {
      imgEl.src = `https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(url)}`;
    }
    if (modalImg) {
      modalImg.src = `https://api.qrserver.com/v1/create-qr-code/?size=400x400&data=${encodeURIComponent(url)}`;
    }
  },


  attachStatusListener() {
    statusRef.off("value");
    statusRef.on("value", snap => {
      const status = snap.val();
      if (status === "started" && !this.hasStarted) {
        this.hasStarted = true;
        this.saveSession();
        this.showScreen("screen-select");
      } else if (status === "ended" && !this.isFinished && this.hasStarted) {
        this.finishGame(true);
      }
    });
  },

  async joinLobby() {
    const errEl = document.getElementById("login-error");
    errEl.textContent = "";

    const input = document.getElementById("player-name").value.trim();
    if (!input) {
      errEl.textContent = "Please enter your name or Matric ID.";
      return;
    }

    const statusSnap = await statusRef.once("value");
    const status = statusSnap.val();
    if (status === "started" || status === "ended") {
      errEl.textContent = "This round is locked. Wait for the Game Master to reset.";
      return;
    }

    const playersSnap = await playersRef.once("value");
    const existing = Object.values(playersSnap.val() || {});
    if (existing.some(p => p.name.toLowerCase() === input.toLowerCase())) {
      errEl.textContent = "That name or Matric ID is already in the lobby.";
      return;
    }

    this.playerName = input;
    const newRef = playersRef.push();
    this.playerId = newRef.key;
    newRef.set({ name: this.playerName, state: "lobby", progress: 0, joinedAt: Date.now() });

    this.saveSession();
    this.showScreen("screen-lobby");
    this.listenStudentLobby();
    this.attachStatusListener();
  },

  listenStudentLobby() {
    playersRef.on("value", snap => {
      const entries = Object.entries(snap.val() || {});
      document.getElementById("player-count").textContent = `${entries.length} / 50`;
      document.getElementById("lobby-list").innerHTML = entries
        .map(([id, p]) => `<span class="pill ${id === this.playerId ? "me" : ""}">${p.name}</span>`)
        .join("");
    });
  },

  listenAdminDashboard() {
    playersRef.on("value", snap => {
      const entries = Object.entries(snap.val() || {});
      let lobby = 0, playing = 0, finished = 0;

      document.getElementById("admin-player-count").textContent = `${entries.length} / 50`;
      document.getElementById("admin-lobby-list").innerHTML = entries
        .map(([, p]) => {
          const st = p.state || "lobby";
          if (st === "lobby") lobby++;
          else if (st === "playing") playing++;
          else if (st === "finished") finished++;
          const prog = st === "playing" && p.progress ? ` (Q${p.progress}/${QUESTIONS.length})` : "";
          const label = st === "finished" ? "✓" : st === "playing" ? "▶" : "•";
          return `<span class="pill ${st}">${label} ${p.name}${prog}</span>`;
        })
        .join("");

      document.getElementById("stat-lobby").textContent = lobby;
      document.getElementById("stat-playing").textContent = playing;
      document.getElementById("stat-finished").textContent = finished;
    });

    resultsRef.on("value", snap => {
      const data = snap.val() || {};
      this.latestResults = Object.values(data).sort((a, b) => {
        if (b.correct !== a.correct) return b.correct - a.correct;
        return a.time - b.time;
      });

      const countEl = document.getElementById("admin-leaderboard-count");
      const tbody = document.getElementById("admin-leaderboard-body");

      if (countEl) countEl.textContent = `${this.latestResults.length} finished`;
      if (!tbody) return;

      if (this.latestResults.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" style="color:var(--muted); text-align:center;">No results yet.</td></tr>`;
        return;
      }

      tbody.innerHTML = this.latestResults
        .map(
          (row, i) => `
          <tr class="${this.rankClass(i)}">
            <td>${this.rankBadge(i)}</td>
            <td>${row.name}</td>
            <td>${row.mode}</td>
            <td>${row.correct} / ${QUESTIONS.length}</td>
            <td>${row.bestStreak >= 2 ? `🔥 ${row.bestStreak}x` : row.bestStreak || 0}</td>
            <td>${row.time.toFixed(1)}s</td>
          </tr>
        `
        )
        .join("");
            // Mode Popularity & Average Score
      const stats = {
        "Drag Race": { count: 0, totalScore: 0, countEl: "mode-sprint-count", avgEl: "mode-sprint-avg" },
        "Vault Breaker": { count: 0, totalScore: 0, countEl: "mode-rocket-count", avgEl: "mode-rocket-avg" },
        "Tower Defense": { count: 0, totalScore: 0, countEl: "mode-siege-count", avgEl: "mode-siege-avg" }
      };

      this.latestResults.forEach(r => {
        if (stats[r.mode]) {
          stats[r.mode].count++;
          stats[r.mode].totalScore += r.correct;
        }
      });

      const modeTotalEl = document.getElementById("admin-mode-total");
      if (modeTotalEl) modeTotalEl.textContent = `${this.latestResults.length} finished`;

      Object.values(stats).forEach(s => {
        const cEl = document.getElementById(s.countEl);
        const aEl = document.getElementById(s.avgEl);
        if (cEl) cEl.textContent = `${s.count} ${s.count === 1 ? "player" : "players"}`;
        if (aEl) aEl.textContent = s.count > 0 ? `Avg: ${(s.totalScore / s.count).toFixed(1)}/${QUESTIONS.length}` : "Avg: -";
      });
    });
  },

  exportCSV() {
    if (!this.latestResults.length) {
      alert("No finished results to export yet.");
      return;
    }
    const header = "Rank,Student,Mode,Correct,Total,BestStreak,Time(s)\n";
    const rows = this.latestResults
      .map((r, i) => `${i + 1},"${r.name.replace(/"/g, '""')}","${r.mode}",${r.correct},${QUESTIONS.length},${r.bestStreak || 0},${r.time.toFixed(2)}`)
      .join("\n");

    const blob = new Blob([header + rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `quiz-arena-leaderboard-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  },

  startTimer() {
    clearInterval(this.timerInterval);
    this.timerInterval = setInterval(() => {
      const elapsed = ((performance.now() - this.startTime) / 1000).toFixed(1);
      document.getElementById("hud-timer").textContent = `${elapsed}s`;
    }, 100);
  },

  selectGame(modeKey) {
    this.currentMode = modeKey;
    this.state = { index: 0, correct: 0, streak: 0, bestStreak: 0 };
    this.shuffledQuestions = this.shuffle(QUESTIONS);
    this.answerHistory = [];

    const streakEl = document.getElementById("hud-streak");
    if (streakEl) streakEl.style.display = "none";

    document.getElementById("hud-mode").textContent = window.GAMES[modeKey].name;
    this.showScreen("screen-game");

    if (this.playerId) {
      playersRef.child(this.playerId).update({ state: "playing", progress: 1 });
    }

    this.startTime = performance.now();
    this.saveSession();
    this.startTimer();
    this.renderQuestion();
  },

  renderQuestion() {
    const stage = document.getElementById("game-stage");
    const qObj = this.shuffledQuestions[this.state.index];
    document.getElementById("hud-progress").textContent = `Q ${this.state.index + 1} / ${this.shuffledQuestions.length}`;

    if (this.playerId) {
      playersRef.child(this.playerId).update({ progress: this.state.index + 1 });
    }

    stage.innerHTML = `
      <div class="visual-stage" id="visual-stage"></div>
      <div class="question-text">${qObj.q}</div>
      <div class="options-grid">
        ${qObj.options
          .map((opt, idx) => `<button class="opt-btn" onclick="CORE.submitAnswer(${idx}, this)">${opt}</button>`)
          .join("")}
      </div>
      <div class="feedback-bar" id="feedback-bar"></div>
    `;

    window.GAMES[this.currentMode].renderVisual(document.getElementById("visual-stage"), this.state);
  },

  submitAnswer(selectedIdx, btnEl) {
    const qObj = this.shuffledQuestions[this.state.index];
    const allBtns = document.querySelectorAll(".opt-btn");
    allBtns.forEach(b => (b.disabled = true));

    const isCorrect = selectedIdx === qObj.answer;
    this.answerHistory.push({
      q: qObj.q,
      chosen: qObj.options[selectedIdx],
      correctAns: qObj.options[qObj.answer],
      isCorrect
    });

    const feedback = document.getElementById("feedback-bar");
    const streakEl = document.getElementById("hud-streak");

    if (isCorrect) {
      this.state.correct++;
      this.state.streak++;
      if (this.state.streak > this.state.bestStreak) this.state.bestStreak = this.state.streak;
      if (streakEl) {
        if (this.state.streak >= 2) {
          streakEl.textContent = `🔥 ${this.state.streak}x`;
          streakEl.style.display = "inline-block";
        } else {
          streakEl.style.display = "none";
        }
      }

      btnEl.classList.add("correct");
      SFX.play("correct");
      const msg = window.GAMES[this.currentMode].updateVisual(true, this.state);
      feedback.style.color = "var(--green)";
      feedback.textContent = msg;
      this.saveSession();
      setTimeout(() => this.nextStep(), 350);
    } else {
      this.state.streak = 0;
      if (streakEl) streakEl.style.display = "none";

      btnEl.classList.add("wrong");
      allBtns[qObj.answer].classList.add("correct");
      SFX.play("wrong");
      const msg = window.GAMES[this.currentMode].updateVisual(false, this.state);
      feedback.style.color = "var(--red)";
      feedback.textContent = `${msg} (+1.0s penalty delay)`;
      this.saveSession();
      setTimeout(() => this.nextStep(), 1000);
    }
  },

  nextStep() {
    if (this.isFinished) return;
    this.state.index++;
    if (this.state.index < this.shuffledQuestions.length) {
      this.saveSession();
      this.renderQuestion();
    } else {
      this.finishGame(false);
    }
  },

  renderAnswerReview() {
    const box = document.getElementById("answer-review");
    if (!box) return;
    if (!this.answerHistory.length) {
      box.innerHTML = `<p style="margin:0; font-size:13px;">No answers recorded.</p>`;
      return;
    }
    box.innerHTML = this.answerHistory
      .map(
        (item, i) => `
        <div class="review-item">
          <div><strong>Q${i + 1}:</strong> ${item.q}</div>
          <div class="${item.isCorrect ? "review-ok" : "review-bad"}">
            ${item.isCorrect ? "✓" : "✗"} Your answer: ${item.chosen}
            ${!item.isCorrect ? ` • Correct: ${item.correctAns}` : ""}
          </div>
        </div>
      `
      )
      .join("");
  },

  finishGame(forced = false) {
    if (this.isFinished) return;
    this.isFinished = true;
    clearInterval(this.timerInterval);
    SFX.play("finish");

    const totalTime = parseFloat(Math.max(0.1, (performance.now() - this.startTime) / 1000).toFixed(2));
    const modeLabel = this.currentMode ? window.GAMES[this.currentMode].name.replace(/^[^\s]+\s/, "") : "Lobby";

    document.getElementById("result-summary").textContent = forced
      ? `Round ended by Game Master! You scored ${this.state.correct}/${QUESTIONS.length} in ${totalTime}s.`
      : `You finished ${modeLabel} with ${this.state.correct}/${QUESTIONS.length} correct in ${totalTime}s!`;

    if (this.playerId) {
      playersRef.child(this.playerId).update({ state: "finished", progress: QUESTIONS.length });
      resultsRef.child(this.playerId).set({
        name: this.playerName,
        mode: modeLabel,
        correct: this.state.correct,
        bestStreak: this.state.bestStreak || 0,
        time: totalTime
      });
    }

    this.saveSession();
    this.renderAnswerReview();
    this.showScreen("screen-leaderboard");

    resultsRef.on("value", snap => {
      const data = snap.val() || {};
      const board = Object.entries(data).map(([id, row]) => ({
        id,
        ...row,
        isMe: id === this.playerId
      }));

      board.sort((a, b) => {
        if (b.correct !== a.correct) return b.correct - a.correct;
        return a.time - b.time;
      });

      document.getElementById("leaderboard-body").innerHTML = board
        .map(
          (row, i) => `
          <tr class="${this.rankClass(i)} ${row.isMe ? "highlight" : ""}">
            <td>${this.rankBadge(i)}</td>
            <td>${row.name}${row.isMe ? " (You)" : ""}</td>
            <td>${row.mode}</td>
            <td>${row.correct} / ${QUESTIONS.length}</td>
            <td>${row.bestStreak >= 2 ? `🔥 ${row.bestStreak}x` : row.bestStreak || 0}</td>
            <td>${row.time.toFixed(1)}s</td>
          </tr>
        `
        )
        .join("");
    });
  }
};

CORE.init();
