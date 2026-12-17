window.GAMES = window.GAMES || {};
window.GAMES.siege = {
  name: "🛡️ Tower Defense",
  renderVisual(el, state) {
    const mistakes = Math.max(0, state.index - state.correct);
    const shieldHp = Math.max(0, 100 - mistakes * 10);

    el.innerHTML = `
      <div class="vis-header">
        <span>Wave ${state.index + 1} / 10</span>
        <strong id="vis-stat">Shield: ${shieldHp}%</strong>
      </div>
      <div class="td-lane">
        <div class="td-base" id="td-base">🛡️</div>
        <div class="td-beam" id="td-beam"></div>
        <div class="td-enemy" id="td-enemy">👾</div>
      </div>
      <div class="castle-hp">
        <div class="castle-hp-fill" id="shield-fill" style="width:${shieldHp}%; background: var(--accent);"></div>
      </div>
    `;
  },

  updateVisual(isCorrect, state) {
    const beam = document.getElementById("td-beam");
    const enemy = document.getElementById("td-enemy");
    const base = document.getElementById("td-base");
    const fill = document.getElementById("shield-fill");
    const stat = document.getElementById("vis-stat");

    const mistakesAfter = Math.max(0, state.index + 1 - state.correct);
    const shieldHp = Math.max(0, 100 - mistakesAfter * 10);

    if (isCorrect) {
      if (beam) {
        beam.classList.add("fire");
        if (state.streak >= 3) beam.classList.add("mega");
      }
      if (enemy) {
        setTimeout(() => {
          enemy.textContent = "💥";
          enemy.classList.add("dead");
        }, 120);
      }
      return state.streak >= 3
        ? "⚡ MEGA BEAM! Wave obliterated!"
        : "🎯 Direct hit! Enemy wave destroyed!";
    } else {
      if (enemy) enemy.classList.add("charge");
      if (base) {
        setTimeout(() => {
          base.classList.add("shake");
          if (fill) fill.style.width = `${shieldHp}%`;
          if (stat) stat.textContent = `Shield: ${shieldHp}%`;
        }, 180);
      }
      return "💥 Breach! Shield took -10% damage!";
    }
  }
};
