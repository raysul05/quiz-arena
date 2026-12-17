window.GAMES = window.GAMES || {};
window.GAMES.rocket = {
  name: "🚀 Rocket Climb",
  renderVisual(el, state) {
    const km = state.correct * 10;
    el.innerHTML = `
      <div style="font-size:13px; color:var(--muted); margin-bottom:8px;">
        Altitude: <strong id="vis-stat">${km} km / 100 km</strong>
      </div>
      <div class="rocket-wrap">
        <div class="altitude-bar">
          <div class="altitude-fill" id="alt-fill" style="width:${km}%"></div>
        </div>
        <div class="rocket-emoji" id="rocket-emoji">🚀</div>
      </div>
    `;
  },
  updateVisual(isCorrect, state) {
    const km = state.correct * 10;
    const fill = document.getElementById("alt-fill");
    const rocket = document.getElementById("rocket-emoji");
    const stat = document.getElementById("vis-stat");
    if (fill) fill.style.width = `${km}%`;
    if (stat) stat.textContent = `${km} km / 100 km`;
    if (rocket && isCorrect) {
      rocket.style.transform = "scale(1.25) rotate(-10deg)";
      setTimeout(() => (rocket.style.transform = "scale(1)"), 250);
    }
    return isCorrect ? "🔥 Thrusters fired! +10 km altitude" : "⚪ Stage detached quietly — altitude held";
  }
};
