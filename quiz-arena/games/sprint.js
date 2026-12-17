window.GAMES = window.GAMES || {};
window.GAMES.sprint = {
  name: "🏎️ Sprint Race",
  renderVisual(el, state) {
    el.innerHTML = `
      <div style="font-size:13px; color:var(--muted); margin-bottom:8px;">
        Checkpoints cleared: <strong id="vis-stat">${state.correct} / 10</strong>
      </div>
      <div class="race-track">
        <div class="race-car" id="race-car" style="left:${state.correct * 8.5}%">🏎️</div>
        <div class="finish-line">🏁</div>
      </div>
    `;
  },
  updateVisual(isCorrect, state) {
    const car = document.getElementById("race-car");
    const stat = document.getElementById("vis-stat");
    if (car) car.style.left = `${state.correct * 8.5}%`;
    if (stat) stat.textContent = `${state.correct} / 10`;
    return isCorrect ? "💨 Turbo Boost! +1 checkpoint" : "⛽ No boost — coasting to next question...";
  }
};
