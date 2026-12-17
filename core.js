const roomRef = db.ref("room");
const playersRef = db.ref("room/players");
const resultsRef = db.ref("room/results");
const statusRef = db.ref("room/status");

/* Lightweight Sound Engine (No MP3 files needed) */
const SFX = {
  ctx: null,
  muted: false,
  init() {
    if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)();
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
      osc.type = "triangle";
      osc.frequency.setValueAtTime(523.25, now); // C5
      osc.frequency.exponentialRampToValueAtTime(783.99, now + 0.12); // G5
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.start(now);
      osc.stop(now + 0.22);
    } else if (type === "wrong") {
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.linearRampToValueAtTime(160, now + 0.2);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.start(now);
      osc.stop(now + 0.28);
    } else if (type === "finish") {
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
  state: { index: 0, correct: 0 },
  hasStarted: false,
  latestResults: [],
  shuffledQuestions: [],


  showScreen(id) {
    document.querySelectorAll(".screen").forEach(s => s.classList.remove("active"));
    document.getElementById(id).classList.add("active");
  },

  shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
  },


  init() {
    document.getElementById("btn-join").addEventListener("click", () => this.joinLobby());

    document.getElementById("btn-mute").addEventListener("click", e => {
      SFX.muted = !SFX.muted;
      e.target.textContent = SFX.muted ? "🔇" : "🔊";
    });

    // Admin Controls
    document.getElementById("btn-open-admin").addEventListener("click", () => {
      const pin = prompt("Enter Game Master PIN:");
      if (pin === ADMIN_PIN) {
        this.showScreen("screen-admin");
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

    // Game ion Cards
    document.querySelectorAll(".game-card").forEach(card => {
      card.addEventListener("click", () => this.selectGame(card.dataset.mode));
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

    // Late-join lock check
    const statusSnap = await statusRef.once("value");
    if (statusSnap.val() === "started") {
      errEl.textContent = "This round has already started. Wait for the Game Master to reset.";
      return;
    }

    // Duplicate-name check (case-insensitive)
    const playersSnap = await playersRef.once("value");
    const existing = Object.values(playersSnap.val() || {});
    if (existing.some(p => p.name.toLowerCase() === input.toLowerCase())) {
      errEl.textContent = "That name or Matric ID is already in the lobby.";
      return;
    }

    this.playerName = input;
    const newRef = playersRef.push();
    this.playerId = newRef.key;
    newRef.set({ name: this.playerName, state: "lobby", joinedAt: Date.now() });

    newRef.onDisconnect().remove();

    this.showScreen("screen-lobby");
    this.listenStudentLobby();

    statusRef.on("value", snap => {
      if (snap.val() === "started" && !this.hasStarted) {
        this.hasStarted = true;
        this.showScreen("screen-select");
      }
    });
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
    // Track player states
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
          const label = st === "finished" ? "✓" : st === "playing" ? "▶" : "•";
          return `<span class="pill ${st}">${label} ${p.name}</span>`;
        })
        .join("");

      document.getElementById("stat-lobby").textContent = lobby;
      document.getElementById("stat-playing").textContent = playing;
      document.getElementById("stat-finished").textContent = finished;
    });

    // Keep latest results synced for Admin Leaderboard & CSV export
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
          <tr>
            <td>${i + 1}</td>
            <td>${row.name}</td>
            <td>${row.mode}</td>
            <td>${row.correct} / ${QUESTIONS.length}</td>
            <td>${row.bestStreak >= 2 ? `🔥 ${row.bestStreak}x` : row.bestStreak || 0}</td>
            <td>${row.time.toFixed(1)}s</td>
          </tr>
        `
        )
        .join("");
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

  selectGame(modeKey) {
    this.currentMode = modeKey;
    this.state = { index: 0, correct: 0 };
    this.shuffledQuestions = this.shuffle(QUESTIONS);
    document.getElementById("hud-mode").textContent = window.GAMES[modeKey].name;
    this.showScreen("screen-game");
    //streak
    this.state = { index: 0, correct: 0, streak: 0, bestStreak: 0 };
    const streakEl = document.getElementById("hud-streak");
    if (streakEl) streakEl.style.display = "none";


    if (this.playerId) {
      playersRef.child(this.playerId).update({ state: "playing" });
    }

    this.startTime = performance.now();
    clearInterval(this.timerInterval);
    this.timerInterval = setInterval(() => {
      const elapsed = ((performance.now() - this.startTime) / 1000).toFixed(1);
      document.getElementById("hud-timer").textContent = `${elapsed}s`;
    }, 100);

    this.renderQuestion();
  },

  renderQuestion() {
    const stage = document.getElementById("game-stage");
    const qObj = this.shuffledQUESTIONS[this.state.index];
    document.getElementById("hud-progress").textContent = `Q ${this.state.index + 1} / ${this.shuffledQUESTIONS.length}`;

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
    const qObj = QUESTIONS[this.state.index];
    const allBtns = document.querySelectorAll(".opt-btn");
    allBtns.forEach(b => (b.disabled = true));

    const isCorrect = selectedIdx === qObj.answer;
    const feedback = document.getElementById("feedback-bar");

    if (isCorrect) {
      this.state.correct++;
      //streak
      this.state.streak++;
      if (this.state.streak > this.state.bestStreak) {
        this.state.bestStreak = this.state.streak;
      }
      const streakEl = document.getElementById("hud-streak");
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
      setTimeout(() => this.nextStep(), 350);
    } else {
      this.state.streak = 0;
      const streakEl = document.getElementById("hud-streak");
      if (streakEl) streakEl.style.display = "none";
      
      btnEl.classList.add("wrong");
      allBtns[qObj.answer].classList.add("correct");
      SFX.play("wrong");
      const msg = window.GAMES[this.currentMode].updateVisual(false, this.state);
      feedback.style.color = "var(--red)";
      feedback.textContent = `${msg} (+1.0s penalty delay)`;
      setTimeout(() => this.nextStep(), 1000);
    }
  },

  nextStep() {
    this.state.index++;
    if (this.state.index < QUESTIONS.length) {
      this.renderQuestion();
    } else {
      this.finishGame();
    }
  },

  finishGame() {
    resultsRef.child(this.playerId).set({
        name: this.playerName,
        mode: modeLabel,
        correct: this.state.correct,
        bestStreak: this.state.bestStreak,
        time: totalTime
    });

    clearInterval(this.timerInterval);
    SFX.play("finish");
    const totalTime = parseFloat(((performance.now() - this.startTime) / 1000).toFixed(2));
    const modeLabel = window.GAMES[this.currentMode].name.replace(/^[^\s]+\s/, "");

    document.getElementById("result-summary").textContent =
      `You finished ${modeLabel} with ${this.state.correct}/${QUESTIONS.length} correct in ${totalTime}s!`;

    if (this.playerId) {
      playersRef.child(this.playerId).update({ state: "finished" });
      resultsRef.child(this.playerId).set({
        name: this.playerName,
        mode: modeLabel,
        correct: this.state.correct,
        time: totalTime
      });
    }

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
          <tr class="${row.isMe ? "highlight" : ""}">
            <td>${i + 1}</td>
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
