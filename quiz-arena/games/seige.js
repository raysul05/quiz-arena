window.GAMES = window.GAMES || {};
window.GAMES.siege = {
  name: "🏰 Castle Siege",
  renderVisual(el, state) {
    const hp = Math.max(0, 100 - state.correct * 10);
    el.innerHTML = `
      <div style="font-size:13px; color:var(--muted); margin-bottom:8px;">
        Fortress HP: <strong id="vis-stat">${hp}%</strong>
      </div>
      <div class="siege-wrap">
        <span>💣</span>
        <span style="font-size:20px; color:var(--muted);">━━━━━━━━►</span>
        <span id="castle-icon">${hp === 0 ? "💥" : "🏰"}</span>
      </div>
      <div class="castle-hp">
        <div class="castle-hp-fill" id="castle-hp-fill" style="width:${hp}%"></div>
      </div>
    `;
  },
  updateVisual(isCorrect, state) {
    const hp = Math.max(0, 100 - state.correct * 10);
    const fill = document.getElementById("castle-hp-fill");
    const icon = document.getElementById("castle-icon");
    const stat = document.getElementById("vis-stat");
    if (fill) fill.style.width = `${hp}%`;
    if (stat) stat.textContent = `${hp}%`;
    if (icon) {
      icon.textContent = hp === 0 ? "💥" : "🏰";
      if (isCorrect) {
        icon.classList.remove("shake");
        void icon.offsetWidth;
        icon.classList.add("shake");
      }
    }
    return isCorrect ? "🎯 Direct hit! -10% Castle HP" : "💦 Missed into the moat! Reloading...";
  }
};
