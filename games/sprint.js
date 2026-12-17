window.GAMES = window.GAMES || {};
window.GAMES.sprint = {
  name: "🏎️ Drag Race",
  paceTimer: null,
  pacePos: 0,

  renderVisual(el, state) {
    // Reset pace car only on Question 1
    if (state.index === 0) {
      this.pacePos = 0;
      clearInterval(this.paceTimer);
      this.paceTimer = setInterval(() => {
        const paceCar = document.getElementById("pace-car");
        if (!paceCar) {
          clearInterval(this.paceTimer);
          return;
        }
        // Reaches finish (~85%) in about 42 seconds
        this.pacePos = Math.min(85, this.pacePos + 0.4);
        paceCar.style.left = `${this.pacePos}%`;
      }, 200);
    }

    const playerPos = Math.min(85, state.correct * 8.5);
    const overdrive = state.streak >= 3 ? "overdrive" : "";

    el.innerHTML = `
      <div class="vis-header">
        <span>You vs. Pace Car</span>
        <strong id="vis-stat">${state.correct} / 10${state.streak >= 3 ? " • OVERDRIVE 🔥" : ""}</strong>
      </div>
      <div class="drag-track">
        <div class="lane lane-top">
          <span class="lane-tag">YOU</span>
          <div class="car-sprite ${overdrive}" id="player-car" style="left:${playerPos}%">🏎️</div>
          <div class="finish-flag">🏁</div>
        </div>
        <div class="lane lane-bot">
          <span class="lane-tag">PACE</span>
          <div class="car-sprite pace" id="pace-car" style="left:${this.pacePos}%">🚙</div>
          <div class="finish-flag">🏁</div>
        </div>
      </div>
    `;
  },

  updateVisual(isCorrect, state) {
    const car = document.getElementById("player-car");
    const stat = document.getElementById("vis-stat");
    const playerPos = Math.min(85, state.correct * 8.5);

    if (car) {
      car.style.left = `${playerPos}%`;
      car.classList.toggle("overdrive", state.streak >= 3);
      if (!isCorrect) {
        car.classList.add("wobble");
        setTimeout(() => car.classList.remove("wobble"), 350);
      }
    }
    if (stat) {
      stat.textContent = `${state.correct} / 10${state.streak >= 3 ? " • OVERDRIVE 🔥" : ""}`;
    }

    if (state.index === 9) clearInterval(this.paceTimer);

    if (isCorrect) {
      return state.streak >= 3
        ? "⚡ OVERDRIVE! Leaving the pace car in the dust!"
        : "💨 Nitro boost! Pulling ahead!";
    }
    return "🛞 Tire slip! Pace car is gaining ground...";
  }
};
