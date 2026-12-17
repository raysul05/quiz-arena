const roomRef = db.ref("room");
const playersRef = db.ref("room/players");
const resultsRef = db.ref("room/results");
const statusRef = db.ref("room/status");

const CORE = {
  playerId: null,
  playerName: "",
  currentMode: null,
  startTime: 0,
  timerInterval: null,
  state: { index: 0, correct: 0 },
  hasStarted: false,

  showScreen(id) {
    document.querySelectorAll(".screen").forEach(s => s.classList.remove("active"));
    document.getElementById(id).classList.add("active");
  },

  init() {
    // Student Join
    document.getElementById("btn-join").addEventListener("click", () => this.joinLobby());

    // Admin Controls
    document.getElementById("btn-open-admin").addEventListener("click", () => {
      const pin = prompt("Enter Game Master PIN:");
      if (pin === ADMIN_PIN) {
        this.showScreen("screen-admin");
        this.listenLobby("admin-lobby-list", "admin-player-count");
      } else if (pin !== null) {
        alert("Incorrect PIN.");
      }
    });

    document.getElementById("btn-admin-start").addEventListener("click", () => {
      statusRef.set("started");
      document.getElementById("admin-status-text").textContent = "Game STARTED! Students are playing now.";
    });

    document.getElementById("btn-admin-reset").addEventListener("click", () => {
      if (confirm("Clear all players and leaderboard scores for a new round?")) {
        roomRef.set({ status: "waiting", players: null, results: null });
        document.getElementById("admin-status-text").textContent = "Room reset. Waiting for students...";
      }
    });

    document.getElementById("btn-admin-back").addEventListener("click", () => {
      this.showScreen("screen-login");
    });

    // Game Selection Cards
    document.querySelectorAll(".game-card").forEach(card => {
      card.addEventListener("click", () => this.selectGame(card.dataset.mode));
    });
  },

  joinLobby() {
    const input = document.getElementById("player-name").value.trim();
    if (!input) return alert("Please enter your name or Matric ID.");

    this.playerName = input;
    const newRef = playersRef.push();
    this.playerId = newRef.key;
    newRef.set({ name: this.playerName, joinedAt: Date.now() });

    // Auto-remove if tab closes before game starts
    newRef.onDisconnect().remove();

    this.showScreen("screen-lobby");
    this.listenLobby("lobby-list", "player-count");

    // Listen for Admin clicking "Start"
    statusRef.on("value", snap => {
      const status = snap.val();
      if (status === "started" && !this.hasStarted) {
        this.hasStarted = true;
        this.showScreen("screen-select");
      }
    });
  },

  listenLobby(listId, countId) {
    playersRef.on("value", snap => {
      const data = snap.val() || {};
      const entries = Object.entries(data);
      document.getElementById(countId).textContent = `${entries.length} / 50`;
      document.getElementById(listId).innerHTML = entries
        .map(([id, p]) => `<span class="pill ${id === this.playerId ? "me" : ""}">${p.name}</span>`)
        .join("");
    });
  },

  selectGame(modeKey) {
    this.currentMode = modeKey;
    this.state = { index: 0, correct: 0 };
    document.getElementById("hud-mode").textContent = window.GAMES[modeKey].name;
    this.showScreen("screen-game");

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
    const qObj = QUESTIONS[this.state.index];
    document.getElementById("hud-progress").textContent = `Q ${this.state.index + 1} / ${QUESTIONS.length}`;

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
      btnEl.classList.add("correct");
      const msg = window.GAMES[this.currentMode].updateVisual(true, this.state);
      feedback.style.color = "var(--green)";
      feedback.textContent = msg;
      setTimeout(() => this.nextStep(), 350);
    } else {
      btnEl.classList.add("wrong");
      allBtns[qObj.answer].classList.add("correct");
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
    clearInterval(this.timerInterval);
    const totalTime = parseFloat(((performance.now() - this.startTime) / 1000).toFixed(2));
    const modeLabel = window.GAMES[this.currentMode].name.replace(/^[^\s]+\s/, "");

    document.getElementById("result-summary").textContent =
      `You finished ${modeLabel} with ${this.state.correct}/${QUESTIONS.length} correct in ${totalTime}s!`;

    // Push score to live Firebase database
    resultsRef.child(this.playerId).set({
      name: this.playerName,
      mode: modeLabel,
      correct: this.state.correct,
      time: totalTime
    });

    this.showScreen("screen-leaderboard");

    // Real-time live leaderboard listener
    resultsRef.on("value", snap => {
      const data = snap.val() || {};
      const board = Object.entries(data).map(([id, row]) => ({
        id,
        ...row,
        isMe: id === this.playerId
      }));

      // Rank by most correct answers first, then fastest time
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
            <td>${row.time.toFixed(1)}s</td>
          </tr>
        `
        )
        .join("");
    });
  }
};

CORE.init();
