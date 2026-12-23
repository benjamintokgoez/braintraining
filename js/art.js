"use strict";

/* Miniature exercise screens: each drawing shows what its exercise actually looks like. */
(() => {
  const C = window.Cortex;
  const line = (d, extra = "") => `<path class="art-line" d="${d}" ${extra}/>`;
  const box = (x, y, size, name = "art-fill", radius = 5) =>
    `<rect class="${name}" x="${x}" y="${y}" width="${size}" height="${size}" rx="${radius}"/>`;
  const label = (x, y, size, value, name = "art-text") =>
    `<text class="${name}" x="${x}" y="${y}" font-size="${size}">${value}</text>`;
  const grid = (columns, rows, size, gap, name) => {
    const left = (100 - columns * size - (columns - 1) * gap) / 2, top = (100 - rows * size - (rows - 1) * gap) / 2;
    return Array.from({ length: columns * rows }, (_, index) => {
      const value = name(index);
      return value ? box(left + index % columns * (size + gap), top + Math.floor(index / columns) * (size + gap), size, value, size / 4) : "";
    }).join("");
  };
  const cube = (x, y) => `<path class="art-fill" d="M${x} ${y - 14}l12 7-12 7-12-7Z"/>
    <path class="art-mid" d="M${x - 12} ${y - 7}l12 7v14l-12-7Z"/><path class="art-dim" d="M${x + 12} ${y - 7}l-12 7v14l12-7Z"/>`;
  const drawings = {
    "dual-nback": () => grid(3, 3, 20, 6, index => index === 2 ? "art-accent" : index === 6 ? "art-fill" : "art-dim"),
    "symmetry-span": () => `${grid(6, 6, 9, 3, index => {
      const row = Math.floor(index / 6), column = Math.min(index % 6, 5 - index % 6);
      return [[0, 1, 1], [1, 0, 1], [1, 1, 0], [0, 1, 1], [1, 0, 0], [0, 1, 1]][row][column] ? "art-fill" : "art-dim";
    })}<path class="art-accent-line" d="M50 8v84" stroke-dasharray="5 6"/>`,
    corsi: () => `${[[14, 16], [66, 12], [40, 38], [12, 62], [68, 48], [44, 72]].map(([x, y], index) =>
      box(x, y, 18, index === 4 ? "art-accent" : [0, 2].includes(index) ? "art-fill" : "art-dim")).join("")}
      <path class="art-accent-line" d="M23 25 49 47 77 57" stroke-dasharray="1 7"/>`,
    "digit-span": () => `${label(23, 62, 36, 4, "art-text art-faint")}${label(50, 62, 36, 7, "art-text art-half")}${label(77, 62, 36, 2)}
      <path class="art-accent-line" d="M67 76h20"/>`,
    "running-span": () => `${[12, 26, 40].map((x, index) => `<circle class="art-fill" cx="${x}" cy="50" r="4" opacity="${.18 + index * .16}"/>`).join("")}
      ${[56, 70, 84].map(x => `<circle class="art-fill" cx="${x}" cy="50" r="5"/>`).join("")}
      <path class="art-accent-line" d="M54 34h-6v32h6M86 34h6v32h-6"/>`,
    "operation-span": () => `${label(50, 40, 21, "3+4=7", "art-text art-half")}<path class="art-line art-faint" d="M20 51h60"/>
      ${label(50, 83, 32, "K")}`,
    sternberg: () => `${label(22, 42, 22, 3, "art-text art-half")}${label(22, 72, 22, 8, "art-text art-half")}
      <circle class="art-accent-line" cx="58" cy="46" r="22"/><path class="art-accent-line" d="m74 62 14 15"/>${label(58, 55, 26, 5)}`,
    "visual-arrays": () => `${box(18, 20, 17, "art-red")}${box(58, 14, 17, "art-blue")}${box(66, 54, 17, "art-yellow")}
      ${box(24, 62, 17, "art-green")}<rect class="art-line" x="60" y="48" width="29" height="29" rx="8" stroke-dasharray="4 7"/>`,
    "mental-arithmetic": () => `${line("M29 18v22M18 29h22")}${line("m63 21 16 16m0-16L63 37")}${line("M18 71h22")}
      <path class="art-accent-line" d="M60 71h22"/><circle class="art-accent" cx="71" cy="60" r="3.6"/><circle class="art-accent" cx="71" cy="82" r="3.6"/>`,
    "number-series": () => `${[[14, 14], [33, 24], [52, 40]].map(([x, height]) =>
      `<rect class="art-fill" x="${x}" y="${80 - height}" width="13" height="${height}" rx="4"/>`).join("")}
      <rect class="art-accent-line" x="72" y="18" width="14" height="61" rx="5" stroke-dasharray="4 7"/>`,
    "matrix-reasoning": () => `${[0, 1, 2, 3, 4, 5, 6, 7].map(index => {
      const x = 25 + index % 3 * 25, y = 25 + Math.floor(index / 3) * 25, name = ["art-fill", "art-mid", "art-dim"][Math.floor(index / 3)];
      return index % 3 === 0 ? `<circle class="${name}" cx="${x}" cy="${y}" r="7.5"/>` :
        index % 3 === 1 ? `<rect class="${name}" x="${x - 7}" y="${y - 7}" width="14" height="14" rx="2"/>` :
          `<path class="${name}" d="M${x} ${y - 8}l8.5 15h-17Z"/>`;
    }).join("")}<rect class="art-accent-line" x="65" y="65" width="20" height="20" rx="5" stroke-dasharray="3 6"/>`,
    "mental-rotation": () => `${cube(38, 66)}${cube(50, 59)}${cube(50, 45)}${cube(50, 31)}
      <path class="art-accent-line" d="M70 82a40 40 0 0 0 16-24m1 11-1-12-11 5"/>`,
    "tower-london": () => `<path class="art-line" d="M14 80h72M27 78V30M50 78V42M73 78V54"/>
      <circle class="art-red" cx="27" cy="69" r="9"/><circle class="art-blue" cx="27" cy="51" r="9"/><circle class="art-green" cx="50" cy="69" r="9"/>`,
    "flanker-squared": () => [18, 34, 50, 66, 82].map((x, index) => index === 2 ?
      '<path class="art-accent-line" d="m45.5 40 9 10-9 10"/>' :
      `<path class="art-line art-half" d="m${x + 4.5} 40-9 10 9 10"/>`).join(""),
    "simon-squared": () => `<circle class="art-line art-faint" cx="27" cy="50" r="15" stroke-dasharray="3 7"/><circle class="art-red" cx="72" cy="50" r="16"/>
      <path class="art-line art-half" d="M50 20v60" stroke-dasharray="1 8"/>`,
    "stroop-squared": () => label(50, 60, 32, C.escape(C.t("color.0")).toUpperCase(), "art-text art-ink-blue"),
    antisaccade: () => `${line("M50 43v14M43 50h14")}<rect class="art-line art-half" x="12" y="42" width="16" height="16" rx="3" stroke-dasharray="3 6"/>
      ${label(80, 61, 30, "R", "art-text art-ink-accent")}`,
    "stop-signal": () => `<path class="art-line" d="M14 50h40m-13-14 14 14-14 14"/><circle class="art-red-line" cx="72" cy="50" r="15"/><path class="art-red-line" d="m62 40 20 20"/>`,
    "ax-cpt": () => `${label(24, 63, 38, "A", "art-text art-half")}<path class="art-line art-faint" d="M41 50h15m-6-6 6 6-6 6"/>${label(76, 63, 38, "X", "art-text art-ink-accent")}`,
    "task-switching": () => `<path class="art-line" d="M22 42a30 30 0 0 1 54-8m2-14v15H63"/><path class="art-accent-line" d="M78 58a30 30 0 0 1-54 8m-2 14V65h15"/>`,
    ufov: () => `${Array.from({ length: 8 }, (_, index) => {
      const angle = index * Math.PI / 4 - Math.PI / 2, x = 50 + Math.cos(angle) * 34, y = 50 + Math.sin(angle) * 34;
      return index === 1 ? box(x - 6, y - 6, 12, "art-accent", 3) : `<circle class="art-dim" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4"/>`;
    }).join("")}<path class="art-fill" d="M36 48h5l5-8h11l6 8h2v9H36Z"/><circle class="art-fill" cx="43" cy="58" r="4"/><circle class="art-fill" cx="58" cy="58" r="4"/>`,
    "digit-symbol": () => `<rect class="art-line art-faint" x="22" y="14" width="56" height="72" rx="10"/><path class="art-line art-faint" d="M22 51h56"/>
      <path class="art-accent-line" d="M40 23h20v13H49v8"/>${label(50, 78, 25, 4)}`,
    "pvt-b": () => `<circle class="art-line art-faint" cx="50" cy="53" r="31"/><path class="art-accent-line" d="M50 22a31 31 0 0 1 29 42"/>
      ${line("M50 53V38M50 12v2M42 11h16")}<circle class="art-fill" cx="50" cy="53" r="4"/>`,
    "paired-associates": () => `<rect class="art-fill" x="12" y="24" width="30" height="20" rx="6"/><rect class="art-accent" x="58" y="24" width="30" height="20" rx="6"/>
      <path class="art-accent-line" d="M42 34h16"/><rect class="art-dim" x="12" y="57" width="30" height="20" rx="6"/><rect class="art-dim" x="58" y="57" width="30" height="20" rx="6"/>`,
    "method-loci": () => `<path class="art-line" d="M16 40 50 16l34 24ZM16 84h68M27 50v24M73 50v24"/>
      <circle class="art-accent" cx="50" cy="60" r="7"/><path class="art-accent-line" d="M50 68v12"/>`,
    forecasting: () => `<path class="art-line art-faint" d="M16 82V18M16 82h68"/><path class="art-line art-half" d="m18 80 60-58" stroke-dasharray="2 8"/>
      <circle class="art-fill" cx="33" cy="60" r="5"/><circle class="art-fill" cx="50" cy="54" r="6"/><circle class="art-accent" cx="70" cy="28" r="8"/>`
  };
  C.Art = {
    ids: Object.keys(drawings),
    task(id) {
      if (!drawings[id]) throw new RangeError(`No artwork for exercise: ${id}`);
      return `<span class="task-art"><svg viewBox="0 0 100 100" aria-hidden="true">${drawings[id]()}</svg></span>`;
    }
  };
})();
