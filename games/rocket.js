window.GAMES = window.GAMES || {};
window.GAMES.rocket = {
  name: "💎 Vault Breaker",
  renderVisual(el, state) {
    const loot = state.correct * 1000;
    const locks = Array.from({ length: 10 }, (_, i) => {
      let cls = "lock-node";
      if (i < state.correct) cls += " unlocked";
      else if (i === state.index) cls += " active";
      return `<div class="${cls}" id="lock-${i}">${i < state.correct ? "🔓" : "🔒"}</div>`;
    }).join("");

    el.innerHTML = `
      <div class="vis-header">
        <span>Security Locks Cracked</span>
        <strong id="vis-stat" style="color:var(--green);">💰 $${loot.toLocaleString()}</strong>
      </div>
      <div class="vault-grid" id="vault-grid">${locks}</div>
    `;
  },

  updateVisual(isCorrect, state) {
    const stat = document.getElementById("vis-stat");
    const grid = document.getElementById("vault-grid");
    const node = document.getElementById(`lock-${state.index}`);
    const loot = state.correct * 1000;

    if (stat) stat.textContent = `💰 $${loot.toLocaleString()}`;

    if (isCorrect) {
      if (node) {
        node.classList.remove("active");
        node.classList.add("unlocked");
        node.textContent = "🔓";
      }
      return state.streak >= 3
        ? "💎 MASTER CRACKER! Laser bypassed instantly!"
        : "🟢 Lock bypassed! +$1,000 loot secured";
    } else {
      if (grid) {
        grid.classList.add("alarm-flash");
        setTimeout(() => grid.classList.remove("alarm-flash"), 500);
      }
      if (node) {
        node.classList.add("failed");
        node.textContent = "🚨";
      }
      return "🔴 Alarm triggered! Moving to next lock...";
    }
  }
};
