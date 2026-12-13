// Shared player settings: age group and difficulty level.
(function () {
  const AGES = [
    { id: "3-5", label: "3 to 5 years" },
    { id: "5-7", label: "5 to 7 years" },
    { id: "7-9", label: "7 to 9 years" },
    { id: "9-11", label: "9 to 11 years" },
    { id: "11-14", label: "11 to 14 years" },
    { id: "16-18", label: "16 to 18+ years", older: true },
  ];
  const LEVELS = [
    { id: 1, label: "Beginner" },
    { id: 2, label: "Intermediate" },
    { id: 3, label: "Advanced" },
  ];
  const read = (k, d) => { try { return localStorage.getItem(k) || d; } catch { return d; } };
  const write = (k, v) => { try { localStorage.setItem(k, v); } catch {} };

  function get() {
    let age = read("age", "11-14");
    if (!AGES.some(a => a.id === age)) age = "11-14";
    let level = Number(read("level", "2"));
    if (![1, 2, 3].includes(level)) level = 2;
    const group = age;
    const groupIndex = AGES.findIndex(a => a.id === group);
    // The learning games are tuned up to 11-14, so 16-18+ players get the hardest learning setting there.
    // `group` is the age group the player picked; `age` is the one the learning games scale on.
    if (AGES[groupIndex].older) age = "11-14";
    const ageIndex = AGES.findIndex(a => a.id === age);
    return {
      age, level, ageIndex, group, groupIndex,
      older: !!AGES[groupIndex].older,
      ageLabel: AGES[groupIndex].label,
      levelLabel: LEVELS[level - 1].label,
      // One number from 0 (youngest beginner) to 14 (oldest advanced) for games to scale on.
      skill: ageIndex * 3 + (level - 1),
    };
  }
  function set(age, level) {
    if (age) write("age", age);
    if (level) write("level", String(level));
  }
  // Small badge for game pages: "Age 7 to 9 years · Beginner · change".
  function badge(el, back) {
    if (!el) return;
    const s = get();
    el.textContent = `${s.ageLabel} · ${s.levelLabel} `;
    const a = document.createElement("a");
    a.href = back || "../../index.html#settings";
    a.textContent = "change";
    a.style.color = "inherit";
    el.appendChild(a);
  }
  window.BrainSettings = { AGES, LEVELS, get, set, badge };
})();
