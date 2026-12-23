(() => {
  const C = window.Cortex;
  // Exercises use the bundled typeface so a stimulus looks the same on every device.
  const font = 'Figtree, "Segoe UI", Aptos, Calibri, sans-serif';
  const colors = () => {
    const style = getComputedStyle(document.documentElement);
    return Object.fromEntries(["task-bg", "task-fg", "task-muted", "task-panel", "task-line", "stim-red", "stim-green", "stim-blue", "stim-yellow",
      "stim-gray", "accent", "accent-fg", "border", "surface", "text", "text-muted"].map(name =>
      [name, style.getPropertyValue(`--cp-${name.startsWith("accent") ? "task-" : ""}${name}`).trim()]));
  };
  C.Draw = {
    palette: null, font,
    init() { this.palette = colors(); },
    // Canvas text does not wait for web fonts by itself, so a round starts only once they had a fair chance to load.
    async fontsReady() {
      if (!document.fonts?.load) return;
      let timer;
      const wait = new Promise(resolve => { timer = setTimeout(resolve, 1500); });
      try { await Promise.race([Promise.all(["600 40px Figtree", "700 40px Figtree"].map(face => document.fonts.load(face))), wait]); }
      catch (error) { console.warn("Exercise font could not be loaded:", error.name); }
      finally { clearTimeout(timer); }
    },
    // A scene is a set of drawing commands in its own coordinates. It is drawn straight onto the
    // high-resolution stage, which keeps text and edges sharp and needs no image memory per trial.
    // Only scenes whose size carries no meaning (letters, digits, prompts, grids) may be enlarged.
    scene(paint, width = 420, height = 240, zoom = false) { return { width, height, paint, zoom }; },
    place(g, scene, x, y, width = scene.width, height = scene.height) {
      const scaleX = width / scene.width, scaleY = height / scene.height;
      g.save(); g.translate(x, y); g.scale(scaleX, scaleY);
      if (scene.layers) for (const layer of scene.layers) this.place(g, layer.scene, layer.x, layer.y, layer.width, layer.height);
      else {
        g.fillStyle = this.palette["task-fg"]; g.strokeStyle = this.palette["task-fg"];
        g.textAlign = "center"; g.textBaseline = "middle"; g.lineWidth = 2;
        scene.paint(g, scene.width, scene.height);
      }
      g.restore();
    },
    box(g, x, y, width, height, radius = 10) {
      g.beginPath();
      if (typeof g.roundRect === "function") g.roundRect(x, y, width, height, radius);
      else g.rect(x, y, width, height);
    },
    panel(g, x, y, width, height, radius = 18) {
      this.box(g, x, y, width, height, radius);
      g.fillStyle = this.palette["task-panel"]; g.fill();
      g.strokeStyle = this.palette["task-line"]; g.lineWidth = 1.5; g.stroke();
    },
    text(value, size = 76, color, zoom = true) {
      return this.scene((g, w, h) => {
        g.font = `600 ${size}px ${font}`;
        g.fillStyle = color || this.palette["task-fg"];
        g.fillText(String(value), w / 2, h / 2, w - 24);
      }, 420, Math.round(size * 1.5), zoom);
    },
    prompt(value, { width = 340, size = 22, lines = 2, color = "task-muted" } = {}) {
      return this.scene((g, w, h) => {
        g.font = `550 ${size}px ${font}`; g.fillStyle = this.palette[color];
        const wrap = limit => {
          const rows = [""];
          for (const word of String(value).split(" ")) {
            const next = [rows.at(-1), word].filter(Boolean).join(" ");
            if (rows.at(-1) && g.measureText(next).width > limit && rows.length < lines) rows.push(word);
            else rows[rows.length - 1] = next;
          }
          return rows;
        };
        // Lines of similar length read better than one full line followed by a single word.
        let rows = wrap(w);
        for (let limit = w - 20; rows.length > 1 && limit > w / 2; limit -= 20) {
          const next = wrap(limit);
          if (next.length > rows.length || next.some(row => g.measureText(row).width > limit)) break;
          rows = next;
        }
        rows.forEach((row, index) => g.fillText(row, w / 2, h / 2 + (index - (rows.length - 1) / 2) * size * 1.35, w));
      }, width, Math.ceil(size * 1.35 * lines), true);
    },
    feedback(correct) {
      const label = C.t(correct ? "runner.correct" : "runner.incorrect");
      return this.scene((g, w) => {
        g.lineCap = g.lineJoin = "round"; g.lineWidth = 7;
        g.strokeStyle = this.palette[correct ? "accent" : "stim-red"];
        g.beginPath(); g.arc(w / 2, 48, 36, 0, Math.PI * 2); g.stroke();
        g.beginPath();
        if (correct) { g.moveTo(w / 2 - 15, 49); g.lineTo(w / 2 - 4, 60); g.lineTo(w / 2 + 16, 37); }
        else {
          g.moveTo(w / 2 - 12, 36); g.lineTo(w / 2 + 12, 60);
          g.moveTo(w / 2 + 12, 36); g.lineTo(w / 2 - 12, 60);
        }
        g.stroke();
        g.font = `600 26px ${font}`; g.fillText(label, w / 2, 118, w - 24);
      }, 420, 140, true);
    },
    countdown(value) {
      return this.scene((g, w, h) => {
        g.lineCap = "round"; g.lineWidth = 6;
        g.strokeStyle = this.palette["task-panel"];
        g.beginPath(); g.arc(w / 2, h / 2, 70, 0, Math.PI * 2); g.stroke();
        g.strokeStyle = this.palette["accent"];
        g.beginPath(); g.arc(w / 2, h / 2, 70, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * value / 3); g.stroke();
        g.font = `650 72px ${font}`; g.fillText(String(value), w / 2, h / 2 + 3);
      }, 420, 170, true);
    },
    series(values) {
      const terms = [...values, "?"].map(String), gap = 10, size = 64;
      const widths = terms.map(term => Math.max(58, term.length * 19 + 22));
      const arrange = limit => {
        const rows = [[]];
        let used = 0;
        terms.forEach((term, index) => {
          if (used && used + widths[index] > limit) { rows.push([]); used = 0; }
          rows.at(-1).push(index); used += widths[index] + gap;
        });
        return rows;
      };
      // As few rows as possible, of similar length.
      let rows = arrange(400);
      for (let limit = 390; limit >= Math.max(...widths); limit -= 10) {
        const next = arrange(limit);
        if (next.length > rows.length) break;
        rows = next;
      }
      return this.scene((g, w) => {
        rows.forEach((row, number) => {
          const span = row.reduce((sum, index) => sum + widths[index] + gap, -gap), y = number * (size + gap) + 2;
          let x = (w - span) / 2;
          for (const index of row) {
            const open = index === terms.length - 1;
            if (open) {
              this.box(g, x, y, widths[index], size, 14);
              g.strokeStyle = this.palette["accent"]; g.lineWidth = 2.5; g.stroke();
            } else this.panel(g, x, y, widths[index], size, 14);
            g.font = `600 32px ${font}`; g.fillStyle = this.palette[open ? "accent" : "task-fg"];
            g.fillText(terms[index], x + widths[index] / 2, y + size / 2 + 2, widths[index] - 10);
            x += widths[index] + gap;
          }
        });
      }, 420, rows.length * (size + gap) - gap + 4, true);
    },
    grid(size, active = [], color) {
      return this.scene((g, w, h) => {
        const gap = 10, cell = (w - gap * (size - 1)) / size;
        for (let index = 0; index < size * size; index++) {
          const x = index % size * (cell + gap), y = Math.floor(index / size) * (cell + gap);
          this.box(g, x, y, cell, cell, cell * .22);
          g.fillStyle = active.includes(index) ? color || this.palette["accent"] : this.palette["task-panel"];
          g.fill();
        }
      }, 260, 260, true);
    },
    mask(width = 420, height = 240) {
      const lines = Array.from({ length: 100 }, () => [C.rand(0, width), C.rand(0, height), C.rand(0, width), C.rand(0, height)]);
      return this.scene(g => {
        g.strokeStyle = this.palette["stim-gray"];
        for (const [x1, y1, x2, y2] of lines) { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); }
      }, width, height);
    },
    vehicle(truck, g, x, y, size = 32) {
      g.fillStyle = this.palette["task-fg"];
      g.fillRect(x - size / 2, y - 5, size, 12);
      if (truck) g.fillRect(x - size / 2, y - 17, size * .6, 15);
      else { g.beginPath(); g.moveTo(x - 11, y - 5); g.lineTo(x - 5, y - 14); g.lineTo(x + 8, y - 14); g.lineTo(x + 14, y - 5); g.fill(); }
      for (const dx of [-size / 3, size / 3]) { g.beginPath(); g.arc(x + dx, y + 9, 5, 0, Math.PI * 2); g.fill(); }
    },
    matrixCell(cell, g, x, y, width, height) {
      g.save(); g.translate(x, y);
      if (cell.bits !== undefined) {
        const unit = Math.min(width, height) / 4;
        for (let i = 0; i < 9; i++) if (cell.bits & (1 << i)) {
          g.fillStyle = this.palette["task-fg"];
          g.fillRect((i % 3 - 1) * unit - unit * .3, (Math.floor(i / 3) - 1) * unit - unit * .3, unit * .6, unit * .6);
        }
      } else {
        const count = cell.count, radius = Math.min(width / (count * 2.4), height / 2.8) * (.5 + cell.size * .2);
        for (let i = 0; i < count; i++) {
          g.save(); g.translate((i - (count - 1) / 2) * width / (count + .2), 0);
          g.rotate(cell.orientation * Math.PI / 2);
          g.beginPath();
          const sides = cell.shape + 3;
          for (let v = 0; v < sides; v++) {
            const angle = v * Math.PI * 2 / sides - Math.PI / 2;
            const px = Math.cos(angle) * radius, py = Math.sin(angle) * radius;
            if (!v) g.moveTo(px, py); else g.lineTo(px, py);
          }
          g.closePath();
          g.fillStyle = cell.shade === 0 ? this.palette["task-bg"] :
            cell.shade === 1 ? this.palette["stim-gray"] : this.palette["task-fg"];
          g.strokeStyle = this.palette["task-fg"]; g.lineWidth = 1.5; g.fill(); g.stroke();
          // A small directional stem disambiguates rotations of symmetric polygons.
          g.beginPath(); g.moveTo(0, -radius); g.lineTo(0, -radius * 1.4); g.stroke();
          g.restore();
        }
      }
      g.restore();
    },
    svgCell(cell, x, y, width, height) {
      let content = "";
      if (cell.bits !== undefined) {
        const unit = Math.min(width, height) / 4;
        for (let i = 0; i < 9; i++) if (cell.bits & (1 << i)) content +=
          `<rect x="${(i % 3 - 1) * unit - unit * .3}" y="${(Math.floor(i / 3) - 1) * unit - unit * .3}"
            width="${unit * .6}" height="${unit * .6}" fill="var(--cp-task-fg)"/>`;
      } else {
        const count = cell.count, radius = Math.min(width / (count * 2.4), height / 2.8) * (.5 + cell.size * .2);
        for (let i = 0; i < count; i++) {
          const sides = cell.shape + 3, points = Array.from({ length: sides }, (_, v) => {
            const angle = v * Math.PI * 2 / sides - Math.PI / 2;
            return `${Math.cos(angle) * radius},${Math.sin(angle) * radius}`;
          }).join(" ");
          const fill = cell.shade === 0 ? "--cp-task-bg" : cell.shade === 1 ? "--cp-stim-gray" : "--cp-task-fg";
          content += `<g transform="translate(${(i - (count - 1) / 2) * width / (count + .2)} 0) rotate(${cell.orientation * 90})">
            <polygon points="${points}" fill="var(${fill})" stroke="var(--cp-task-fg)" stroke-width="1.5"/>
            <path d="M0 ${-radius}v${-radius * .4}" stroke="var(--cp-task-fg)" stroke-width="1.5"/></g>`;
        }
      }
      return `<g transform="translate(${x} ${y})">${content}</g>`;
    },
    options(labels, keys, pictures) {
      return labels.map((label, i) => ({ value: i, label, key: keys?.[i] || String(i + 1), picture: pictures?.[i] }));
    }
  };

  C.Audio = {
    voice: null, pending: null, stimulusSet: null,
    stimuli: {
      en: {
        // Speak letter names, not capital characters that some voices announce as "capital R".
        letters: ["see", "aitch", "kay", "ell", "cue", "are", "ess", "tee"],
        words: ["cat", "dog", "fish", "house", "moon", "book", "sun", "tree"]
      },
      de: {
        letters: ["eff", "ha", "ka", "ell", "em", "er", "ess", "weh"],
        words: ["Ball", "Baum", "Buch", "Fisch", "Haus", "Hund", "Mond", "Stern"]
      }
    },
    async unlock(language, kind, preserveVoice = false) {
      this.stop();
      if (!("speechSynthesis" in window) || !("SpeechSynthesisUtterance" in window)) return false;
      const findVoice = () => speechSynthesis.getVoices().find(v =>
        v.localService && v.lang.toLowerCase().startsWith(language));
      if (!preserveVoice) {
        this.voice = findVoice();
        if (!this.voice) {
          await new Promise(resolve => {
            const finish = () => {
              clearTimeout(timer);
              speechSynthesis.removeEventListener("voiceschanged", changed);
              resolve();
            };
            const changed = () => { if (findVoice()) finish(); };
            const timer = setTimeout(finish, 1500);
            speechSynthesis.addEventListener("voiceschanged", changed);
            changed();
          });
          this.voice = findVoice();
        }
      }
      if (!this.voice || !this.voice.localService || !this.voice.lang.toLowerCase().startsWith(language)) return false;
      this.stimulusSet = `speech-${kind}-${language}`;
      const silent = new SpeechSynthesisUtterance(" ");
      silent.voice = this.voice; silent.volume = 0; silent.lang = this.voice.lang;
      speechSynthesis.speak(silent);
      return true;
    },
    prepare(values, language, kind) {
      if (!this.voice) throw new Error("audio.unavailable");
      return values.map(value => {
        const utterance = new SpeechSynthesisUtterance(this.stimuli[language][kind][value]);
        utterance.voice = this.voice; utterance.lang = this.voice.lang; utterance.rate = 1;
        return { utterance, value };
      });
    },
    async play(sound, trial, maxDurationMs = 3000) {
      if (this.pending) {
        this.stop();
        throw new Error("audio.failed");
      }
      return new Promise((resolve, reject) => {
        const utterance = sound.utterance;
        const finish = error => {
          if (this.pending?.utterance !== utterance) return;
          clearTimeout(timer);
          this.pending = null;
          utterance.onstart = utterance.onend = utterance.onerror = null;
          if (error) reject(error); else resolve();
        };
        const timer = setTimeout(() => {
          finish(new Error("audio.failed"));
          speechSynthesis.cancel();
        }, maxDurationMs);
        this.pending = { utterance, cancel: () => finish(new DOMException("Aborted", "AbortError")) };
        utterance.onstart = () => { trial.audioOnset = C.now(); };
        utterance.onend = () => finish(Number.isFinite(trial.audioOnset) ? null : new Error("audio.failed"));
        utterance.onerror = () => finish(new Error("audio.failed"));
        try { speechSynthesis.speak(utterance); }
        catch (error) { console.error("Speech playback:", error); finish(new Error("audio.failed")); }
      });
    },
    stop() {
      this.pending?.cancel();
      if ("speechSynthesis" in window) speechSynthesis.cancel();
    }
  };
  if ("speechSynthesis" in window) speechSynthesis.getVoices();

  class Runner {
    constructor(task, params, mode, language, input) {
      const parameterError = C.parameterError(task, params);
      if (parameterError) throw new Error(parameterError);
      this.task = task; this.params = params; this.mode = mode; this.language = language; this.input = input;
      this.vibration = C.Storage.getSettings().vibration;
      this.controller = new AbortController(); this.signal = this.controller.signal;
      this.trials = []; this.practiceTrials = []; this.invalid = false; this.reasons = [];
      this.phase = "instructions"; this.current = null; this.pointers = new Set(); this.states = new Map();
      this.svgScenes = [];
      this.startedAt = C.iso(); this.startTime = C.now();
      this.canvas = document.getElementById("stage"); this.g = this.canvas.getContext("2d");
      this.responseStatus = document.getElementById("response-status");
      this.responseStatus.textContent = "";
      this.controls = document.getElementById("response-controls");
      this.controlButtons = [];
      const runnerStyle = getComputedStyle(document.getElementById("runner"));
      this.safeBottom = parseFloat(runnerStyle.paddingBottom) || 0;
      this.safeTop = parseFloat(runnerStyle.paddingTop) || 0;
      this.safeSide = Math.max(parseFloat(runnerStyle.paddingLeft) || 0, parseFloat(runnerStyle.paddingRight) || 0);
      this.palette = C.Draw.palette;
      this.resize();
      this.deviceClass = C.device(); this.refreshHz = C.Timing.refreshHz;
      this.orientation = screen.orientation?.type || (innerWidth > innerHeight ? "landscape" : "portrait");
      this.frameDuration = 0; this.frameCount = 0;
      this.keyHandler = event => {
        if (event.code === "Escape") {
          event.preventDefault(); this.abort();
          if (this.phase === "between") void C.UI.finish(this);
          return;
        }
        if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
        const key = event.key === " " ? "space" : event.key.toLowerCase();
        if (["enter", "space"].includes(key) && event.target?.closest?.("#abort, .response-control")) return;
        if (event.repeat) {
          const option = this.current?.options.find(o => o.key.toLowerCase() === key);
          if (option) {
            event.preventDefault();
            if (this.current.panel?.layout === "matches" && this.current.responseEnabled &&
              !this.current.responses.some(response => response.value === option.value)) {
              this.setResponseStatus("runner.releaseKey", { key: option.key.toUpperCase() });
            }
          }
          return;
        }
        if (this.current) {
          const option = this.current.options.find(o => o.key.toLowerCase() === key ||
            (o.value === "." && [".", ","].includes(key)) ||
            (key === "enter" && o.key === "Enter") || (key === "backspace" && o.key === "Backspace"));
          if (option || this.current.anywhere && (key === "space" || key === "enter")) {
            event.preventDefault(); this.respond(option?.value ?? 0, "keyboard");
          } else if (this.current.panel?.layout === "matches" && key.length === 1) {
            this.setResponseStatus("runner.useMatchKeys", { keys: this.current.options.map(o => o.key.toUpperCase()).join(" / ") });
          }
        } else if (this.task.id === "dual-nback" && ["practice", "block"].includes(this.phase) && ["a", "l"].includes(key)) {
          event.preventDefault();
          this.setResponseStatus("runner.inputWait");
        }
      };
      this.pointerHandler = event => {
        event.preventDefault();
        this.pointers.add(event.pointerId);
        if (!this.current) {
          if (this.task.id === "dual-nback") this.setResponseStatus("runner.inputWait");
          return;
        }
        if (this.pointers.size > 1 && !this.current.multi) return;
        const rect = this.canvas.getBoundingClientRect();
        const x = (event.clientX - rect.left) * this.w / rect.width;
        const y = (event.clientY - rect.top) * this.h / rect.height;
        const buttonIndex = this.controlButtons.indexOf(event.target?.closest?.(".response-control"));
        const zone = buttonIndex >= 0 ? this.current.zones[buttonIndex] :
          this.current.zones.find(o => x >= o.x && x <= o.x + o.w && y >= o.y && y <= o.y + o.h);
        if (zone || this.current.anywhere) this.respond(zone?.value ?? 0, event.pointerType === "touch" ? "touch" : "mouse");
        else if (this.current.panel?.layout === "matches") this.setResponseStatus("runner.useMatchAreas");
      };
      this.releaseHandler = event => this.pointers.delete(event.pointerId);
      this.focusHandler = () => { if (this.phase === "block" || this.phase === "practice") this.abort("runner.focus"); };
      this.visibilityHandler = () => { if (document.hidden) this.focusHandler(); };
      this.orientationHandler = () => {
        const orientation = screen.orientation?.type || (innerWidth > innerHeight ? "landscape" : "portrait");
        const aspectChanged = Math.abs(innerWidth - this.w) > 64 && (innerWidth > innerHeight) !== (this.w > this.h);
        if ((orientation !== this.orientation || aspectChanged) && ["block", "practice"].includes(this.phase)) this.abort("runner.rotation");
        else this.layout();
      };
      addEventListener("keydown", this.keyHandler);
      this.canvas.addEventListener("pointerdown", this.pointerHandler);
      this.controls?.addEventListener("pointerdown", this.pointerHandler);
      addEventListener("pointerup", this.releaseHandler); addEventListener("pointercancel", this.releaseHandler);
      addEventListener("blur", this.focusHandler); addEventListener("visibilitychange", this.visibilityHandler);
      screen.orientation?.addEventListener("change", this.orientationHandler);
      addEventListener("orientationchange", this.orientationHandler);
      addEventListener("resize", this.orientationHandler);
      if (this.refreshHz < 50) this.invalidate("runner.refresh");
      this.blank = C.Draw.text("");
      this.feedbackImages = [C.Draw.feedback(false), C.Draw.feedback(true)];
      this.countdownImages = [1, 2, 3].map(value => C.Draw.countdown(value));
    }
    resize() {
      const rect = document.getElementById("runner").getBoundingClientRect();
      this.w = Math.floor(rect.width || innerWidth);
      this.h = Math.floor(rect.height || innerHeight);
      const dpr = Math.min(2, devicePixelRatio || 1);
      this.canvas.width = Math.round(this.w * dpr); this.canvas.height = Math.round(this.h * dpr);
      this.g.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.stimulusHeight = this.h - this.safeBottom;
      this.stimulusTop = Math.max(72, this.safeTop + 64);
      this.zoom = C.clamp(Math.min(this.w / 640, this.h / 620), 1, 1.6);
      this.viewport = { width: this.w, height: this.h, dpr: devicePixelRatio };
      this.layout();
    }
    layout() {
      const rect = document.getElementById("runner").getBoundingClientRect();
      const width = rect.width || innerWidth, height = rect.height || innerHeight;
      this.layoutScale = Math.min(width / this.w, height / this.h);
      this.layoutX = (width - this.w * this.layoutScale) / 2;
      this.layoutY = (height - this.h * this.layoutScale) / 2;
      Object.assign(this.canvas.style, {
        left: `${this.layoutX}px`, top: `${this.layoutY}px`,
        width: `${this.w * this.layoutScale}px`, height: `${this.h * this.layoutScale}px`
      });
      if (this.controls) Object.assign(this.controls.style, {
        width: `${this.w}px`, height: `${this.h}px`, left: `${this.layoutX}px`, top: `${this.layoutY}px`,
        transform: `scale(${this.layoutScale})`
      });
      for (const svg of this.svgScenes) Object.assign(svg.style, {
        left: `${this.layoutX}px`, top: `${this.layoutY}px`,
        width: `${this.w * this.layoutScale}px`, height: `${this.h * this.layoutScale}px`
      });
      this.layoutControls();
    }
    layoutControls() {
      if (!this.controlPanel) return;
      this.controlButtons.forEach((button, index) => {
        const zone = this.controlPanel.zones[index], minimum = 44 / this.layoutScale;
        const width = Math.max(zone.w, minimum), height = Math.max(zone.h, minimum);
        Object.assign(button.style, {
          left: `${C.clamp(zone.x - (width - zone.w) / 2, 0, this.w - width)}px`,
          top: `${C.clamp(zone.y - (height - zone.h) / 2, 0, this.h - height)}px`, width: `${width}px`, height: `${height}px`
        });
      });
    }
    syncControls(panel) {
      if (!this.controls) return;
      this.controls.hidden = !panel || !panel.zones.length;
      if (!panel) return;
      const base = panel.base || panel;
      if (this.controlPanel !== base) {
        this.controlPanel = base;
        this.controlButtons = base.zones.map(zone => this.createControl(zone, base));
        this.controls.replaceChildren(...this.controlButtons);
        this.layoutControls();
      }
      this.controlButtons.forEach((button, index) => {
        button.disabled = !this.current || this.current.responseEnabled === false || this.current.done && !this.current.multi;
        button.dataset.lit = String(panel.lit === index);
        if (this.current?.multi) button.setAttribute("aria-pressed",
          String(this.current.responses.some(response => response.value === base.zones[index].value)));
        else button.removeAttribute("aria-pressed");
      });
      if (base.layout === "matches") this.updateMatchControls();
    }
    createControl(zone, panel) {
      const button = document.createElement("button"), label = zone.ariaLabel || zone.label;
      const part = (name, content) => {
        const node = document.createElement("span");
        node.className = name; node.textContent = content;
        button.append(node);
        return node;
      };
      button.type = "button"; button.className = "response-control";
      button.dataset.layout = panel.layout;
      button.dataset.action = ["back", "done", "ready", "prev", "next", "skip", "route"].includes(zone.value) ? zone.value : "choice";
      button.setAttribute("aria-label", this.input === "keyboard" ? `${label} (${zone.key.toUpperCase()})` : label);
      const showKey = this.input === "keyboard" && zone.key.length === 1 && zone.label.toLowerCase() !== zone.key.toLowerCase();
      if (showKey) part("control-key", zone.key.toUpperCase());
      const glyph = zone.label.length <= 2, longest = Math.max(...zone.label.split(" ").map(word => word.length));
      const room = zone.w - 20 - (showKey && !["matches", "palace"].includes(panel.layout) ? 34 : 0);
      const size = panel.layout === "pictures" ? 13 : glyph ? Math.min(30, zone.h * .42) : C.clamp(room / (longest * .62), 12, 19);
      part("control-label", zone.label).style.fontSize = `${size}px`;
      if (panel.layout === "matches") button.matchState = part("control-state", "");
      button.addEventListener("click", event => { if (event.detail === 0) this.respond(zone.value, "keyboard"); });
      return button;
    }
    updateMatchControls() {
      const current = this.current;
      if (current?.panel?.layout !== "matches") return;
      this.controlButtons.forEach((button, index) => {
        const recorded = current.responses.some(response => response.value === current.zones[index].value);
        const state = recorded ? "recorded" : current.responseEnabled ? "ready" : "remember";
        if (!button.matchState || button.dataset.state === state) return;
        button.dataset.state = state;
        button.matchState.textContent = C.t({ recorded: "runner.matchRecorded", ready: "runner.matchReady", remember: "runner.rememberOnly" }[state]);
      });
    }
    setResponseStatus(key, vars = {}) {
      const heading = this.current?.responseHeading;
      const message = [heading, C.t(key, vars)].filter(Boolean).join("\n");
      if (this.responseStatus.textContent !== message) this.responseStatus.textContent = message;
    }
    invalidate(reason) {
      this.invalid = true;
      if (this.reasons.includes(reason)) return;
      this.reasons.push(reason);
      const key = this.reasons.find(key => key !== "runner.refresh") || "runner.timingWarning";
      const message = document.getElementById("runner-message"), value = C.t(key);
      if (message.textContent !== value) {
        message.textContent = value;
        message.title = value;
      }
    }
    abort(reason = "runner.aborted") {
      if (this.finished || this.signal.aborted) return;
      this.invalidate(reason);
      this.controller.abort();
      this.current = null;
      // Hidden tabs can suspend rAF indefinitely, so persist cancellation before waiting for another frame.
      if (["practice", "block", "between"].includes(this.phase)) void C.UI.finish(this);
    }
    check() { if (this.signal.aborted) throw new DOMException("Aborted", "AbortError"); }
    prepareOptions(options, layout = "standard") {
      const { w, h, stimulusTop } = this, count = options.length;
      const wide = w >= 480 && w > h, roomy = w >= 600 && h >= 600, short = h < 480;
      const gap = Math.min(w, h) < 360 ? 8 : 10, margin = Math.max(w < 360 ? 12 : 16, this.safeSide + 12);
      const bottom = Math.max(short ? 12 : 18, this.safeBottom + 10);
      const across = w - margin * 2;
      const finish = (zones, extra = {}) => ({ zones, options, layout, top: Math.min(...zones.map(zone => zone.y)), ...extra });
      if (layout === "radial") {
        // The answers sit in the same directions as the peripheral targets, on a matching 3:2 ellipse.
        const size = w < 360 || h < 360 ? 48 : 56, centerY = (stimulusTop + this.stimulusHeight) / 2;
        const radiusX = Math.min(w / 2 - margin - size / 2, ((this.stimulusHeight - stimulusTop) / 2 - size / 2 - 6) * 1.5, 270);
        return finish(options.map((option, index) => {
          const angle = index * Math.PI / 4 - Math.PI / 2;
          return { ...option, x: w / 2 + Math.cos(angle) * radiusX - size / 2,
            y: centerY + Math.sin(angle) * radiusX / 1.5 - size / 2, w: size, h: size };
        }));
      }
      if (["corsi", "grid"].includes(layout)) {
        // Spatial recall boards stay in the middle of the stage, where the locations were shown.
        const corsi = layout === "corsi", columns = corsi ? 5 : 4, spanX = columns, spanY = corsi ? 4.15 : Math.ceil(count / 4);
        const positions = corsi ? [[0,0],[2,.12],[4,0],[1,1],[3,1.15],[0,2.15],[2,2.05],[4,2.15],[3,3.15]] :
          options.map((_, index) => [index % 4, Math.floor(index / 4)]);
        const header = short ? 0 : 136, room = h - bottom - stimulusTop - header;
        const size = C.clamp(Math.floor(Math.min((across - gap * (spanX - 1)) / spanX, (room - gap * (spanY - 1)) / spanY)), 48, corsi ? 88 : 78);
        const pitch = size + gap, boardW = spanX * pitch - gap, boardH = spanY * pitch - gap;
        const left = short ? w - margin - boardW - Math.max(0, (across - boardW - 260) / 2) : (w - boardW) / 2;
        const y = Math.max(64, h - bottom - boardH - Math.max(0, (room - boardH) / 2));
        const zones = options.map((option, index) => ({ ...option, x: left + positions[index][0] * pitch,
          y: y + positions[index][1] * pitch, w: size, h: size }));
        const side = { x: margin, w: Math.max(80, left - margin - 20) };
        return finish(zones, short ? {
          sceneBox: { ...side, y: stimulusTop, h: (h - bottom - stimulusTop) / 2 - 8 },
          entry: { ...side, y: stimulusTop + (h - bottom - stimulusTop) / 2 + 8, h: 48 }
        } : { sceneBox: { x: margin, w: across, y: y - 136, h: 60 }, entry: { x: (w - Math.min(across, 360)) / 2, w: Math.min(across, 360), y: y - 68, h: 52 } });
      }
      const numeric = ["digits", "keypad"].includes(layout), compact = short && wide;
      const slots = layout === "palace" ? 11 : layout === "keypad" ? compact ? 14 : 16 : count;
      const glyphs = options.every(option => option.label.length <= 3);
      const columns = (() => {
        if (layout === "matches") return Math.min(2, count);
        if (layout === "digits") return compact ? 6 : 3;
        if (layout === "keypad") return compact ? 7 : 4;
        if (layout === "pictures") return wide ? 8 : 4;
        if (layout === "palace") return wide ? 6 : 3;
        if (layout === "tower-plan") return wide ? 5 : 3;
        if (layout === "words") return wide ? Math.min(count, Math.max(4, Math.floor((across + gap) / 144))) : count <= 8 ? 2 : 3;
        if (count <= 3) return count;
        if (wide) {
          const fit = Math.max(4, Math.floor((across + gap) / (glyphs ? 58 : 110)));
          return count <= fit ? count : Math.ceil(count / Math.ceil(count / fit));
        }
        if (count === 4) return glyphs ? 4 : 2;
        if (count === 5) return glyphs && (across - gap * 4) / 5 >= 58 ? 5 : 3;
        return count === 6 || count === 9 ? 3 : count === 10 ? 5 : 4;
      })();
      const rows = Math.ceil(slots / columns), few = layout === "standard" && count <= 3;
      const preferred = layout === "matches" ? short ? 72 : 104 : layout === "pictures" ? short ? 84 : 104 :
        few ? short ? 60 : h < 700 ? 72 : 84 : numeric ? short ? 52 : 60 : 60;
      const share = ["words", "palace"].includes(layout) ? .6 : numeric ? .46 : .41;
      const cellH = Math.max(48, Math.min(preferred, (h * share - gap * (rows - 1)) / rows));
      const widest = few ? count === 1 ? 360 : 280 : layout === "matches" ? 280 : numeric ? roomy ? 104 : 140 : layout === "pictures" ? 132 :
        glyphs ? wide ? 84 : 104 : 210;
      const cellW = Math.min(widest, (across - gap * (columns - 1)) / columns);
      const base = roomy ? Math.max(bottom, h * (rows > 2 ? .06 : .13)) : bottom;
      const top = h - base - rows * cellH - gap * (rows - 1), left = (w - columns * cellW - gap * (columns - 1)) / 2;
      const slotOf = (option, index) => {
        if (layout === "palace") return index >= count - 5 ? 6 + index - (count - 5) : index;
        if (layout === "digits") {
          if (compact) return option.value === "back" ? 5 : option.value === "done" ? 11 : option.value === 0 ? 10 : option.value > 5 ? option.value : option.value - 1;
          return option.value === "back" ? 9 : option.value === 0 ? 10 : option.value === "done" ? 11 : option.value - 1;
        }
        if (layout === "keypad") {
          const order = compact ? [1, 2, 3, 4, 5, ".", "back", 6, 7, 8, 9, 0, "-", "done"] :
            [1, 2, 3, "back", 4, 5, 6, "-", 7, 8, 9, ".", 0, null, null, "done"];
          return order.indexOf(option.value);
        }
        return index;
      };
      const placed = options.map(slotOf), used = placed.reduce((map, slot) => {
        const row = Math.floor(slot / columns);
        return map.set(row, (map.get(row) || 0) + 1);
      }, new Map());
      const zones = options.map((option, index) => {
        const slot = placed[index], row = Math.floor(slot / columns);
        const zero = layout === "keypad" && !compact && option.value === 0;
        // A row that is not full is centred, so no answer is stranded at the edge.
        const missing = numeric ? 0 : columns - used.get(row);
        return { ...option, x: left + slot % columns * (cellW + gap) + missing * (cellW + gap) / 2, y: top + row * (cellH + gap),
          w: zero ? cellW * 3 + gap * 2 : cellW, h: cellH };
      });
      const entryW = Math.min(across, roomy ? 446 : 440);
      return finish(zones, numeric ? { entry: { x: (w - entryW) / 2, w: entryW, y: top - (short ? 56 : 76), h: short ? 46 : 60 } } : {});
    }
    withEntry(panel) {
      const short = this.h < 480, width = Math.min(this.w - 32, 440);
      return panel.entry ? panel : { ...panel, entry: { x: (this.w - width) / 2, w: width,
        y: panel.top - (short ? 56 : 76), h: short ? 46 : 60 } };
    }
    prepareMatrix(item, panel) {
      let svg = this.matrixSvg;
      if (!svg) {
        svg = this.matrixSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        svg.setAttribute("aria-hidden", "true");
        Object.assign(svg.style, { position: "absolute", pointerEvents: "none", visibility: "hidden" });
        document.getElementById("runner").append(svg);
        this.svgScenes.push(svg);
        this.layout();
      }
      svg.setAttribute("viewBox", `0 0 ${this.w} ${this.h}`);
      const available = Math.min(this.stimulusHeight - this.stimulusTop - 12, panel.top - this.stimulusTop - 24);
      const size = Math.min(420, available, this.w - 32), gap = size * .024, cell = (size - gap * 2) / 3;
      const left = (this.w - size) / 2, top = this.stimulusTop + (available - size) / 2;
      let markup = "";
      for (let i = 0; i < 9; i++) {
        const x = left + (i % 3) * (cell + gap), y = top + Math.floor(i / 3) * (cell + gap), open = i === 8;
        markup += `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="${cell * .16}" fill="${open ? "none" : "var(--cp-task-panel)"}"
          stroke="var(${open ? "--cp-task-accent" : "--cp-task-line"})" stroke-width="${open ? 2.5 : 1.5}"/>`;
        markup += open ? `<text x="${x + cell / 2}" y="${y + cell * .66}" text-anchor="middle" font-size="${cell * .46}" font-weight="650" fill="var(--cp-task-accent)">?</text>` :
          C.Draw.svgCell(item.cells[i], x + cell / 2, y + cell / 2, cell - 14, cell - 14);
      }
      for (let i = 0; i < panel.zones.length; i++) {
        const zone = panel.zones[i];
        markup += C.Draw.svgCell(item.options[i], zone.x + zone.w / 2, zone.y + (zone.h - 18) / 2, zone.w - 16, zone.h - 30);
      }
      svg.innerHTML = markup;
      return { svg };
    }
    paint(scene, panel, entered = [], counter = null, layoutPanel = panel) {
      const g = this.g, palette = this.palette;
      g.fillStyle = palette["task-bg"]; g.fillRect(0, 0, this.w, this.h);
      if (this.visibleSvg) this.visibleSvg.style.visibility = "hidden";
      this.visibleSvg = scene?.svg || null;
      if (this.visibleSvg) this.visibleSvg.style.visibility = "visible";
      if (scene && !scene.svg) {
        const reserve = layoutPanel ? layoutPanel.statusHeight ?? (layoutPanel.layout === "matches" ? 92 : 36) : 0;
        const areaHeight = !layoutPanel?.zones.length || layoutPanel.layout === "radial" ? this.stimulusHeight :
          Math.min(this.stimulusHeight, layoutPanel.entry ? layoutPanel.entry.y - 8 : layoutPanel.top - reserve);
        const box = layoutPanel?.sceneBox || { x: 12, y: this.stimulusTop, w: this.w - 24, h: areaHeight - this.stimulusTop - 12 };
        const maxH = Math.max(20, box.h);
        const scale = Math.min(scene.zoom ? this.zoom : 1, box.w / scene.width, maxH / scene.height);
        const width = scene.width * scale, height = scene.height * scale;
        C.Draw.place(g, scene, box.x + (box.w - width) / 2, box.y + Math.max(0, (box.h - height) / 2), width, height);
      }
      if (panel?.entry) {
        if (this.current || this.feedbackImages.includes(scene)) this.paintEntry(panel, entered);
      }
      else if (entered.length && panel) {
        g.fillStyle = palette["task-fg"]; g.textAlign = "center"; g.textBaseline = "middle"; g.font = `600 24px ${font}`;
        g.fillText(entered.map(value => typeof value === "number" ? C.number(value) : value).join(" "), this.w / 2, panel.top - 22, this.w - 24);
      }
      if (counter !== null) {
        g.fillStyle = palette["task-fg"]; g.font = `600 ${Math.round(76 * this.zoom)}px ui-monospace, Consolas, monospace`;
        g.textAlign = "center"; g.textBaseline = "middle";
        g.fillText(C.number(Math.floor(counter)), this.w / 2, (this.stimulusTop + this.stimulusHeight) / 2);
      }
      this.syncControls(panel);
      if (panel?.layout === "matches") this.paintMatchTimer();
    }
    paintEntry(panel, entered) {
      const g = this.g, palette = this.palette, { x, y, w, h } = panel.entry;
      if (this.current) this.entered = entered;
      const calculator = panel.options.some(option => option.value === ".");
      const value = (this.entered || []).map(entry => typeof entry === "number" ? C.number(entry) :
        entry === "." ? C.t("response.decimal") : entry).join(calculator ? "" : "  ");
      C.Draw.panel(g, x, y, w, h, Math.min(18, h / 3));
      g.textAlign = "center"; g.textBaseline = "middle"; g.font = `600 ${Math.round(h * .5)}px ${font}`;
      g.fillStyle = palette["task-fg"];
      if (value) g.fillText(value, x + w / 2, y + h / 2 + 1, w - 32);
      if (this.current) {
        const width = value ? Math.min(w - 32, g.measureText(value).width) : 0;
        g.fillStyle = palette["accent"];
        g.fillRect(x + w / 2 + width / 2 + (value ? 6 : -1), y + h * .24, 2.5, h * .52);
      }
    }
    paintMatchTimer() {
      const current = this.current;
      if (current?.panel?.layout !== "matches") return;
      const g = this.g, zones = current.zones, x = zones[0].x, width = zones.at(-1).x + zones.at(-1).w - x, y = current.panel.top - 14;
      const left = C.clamp(1 - (C.now() - current.startedAt) / current.deadline, 0, 1);
      g.fillStyle = this.palette["task-bg"]; g.fillRect(x, y - 2, width, 8);
      g.fillStyle = this.palette["task-panel"]; g.fillRect(x, y, width, 4);
      g.fillStyle = this.palette["accent"]; g.fillRect(x, y, width * left, 4);
    }
    async countdown() {
      for (let i = 2; i >= 0; i--) await C.Timing.wait(1000, this.signal, () => this.paint(this.countdownImages[i]));
    }
    async show(scene, ms, panel, layoutPanel = panel) {
      if (!this.current && panel?.layout !== "matches") this.responseStatus.textContent = "";
      return C.Timing.wait(ms, this.signal, () => this.paint(scene, panel, [], null, layoutPanel));
    }
    respond(value, method) {
      const current = this.current;
      if (!current || current.done && !current.multi) return;
      if (current.responseEnabled === false) { this.setResponseStatus("runner.warmupInput"); return; }
      if (method !== this.input) { this.invalidate("runner.inputChanged"); }
      const time = C.now();
      if (current.falseStartPhase) { current.falseStarts.push(time); return; }
      if (current.deadline !== null && time - current.startedAt >= current.deadline) {
        current.lateResponses.push({ value, time });
        if (current.panel?.layout === "matches") this.setResponseStatus("runner.inputLate");
        return;
      }
      if (current.interact) {
        const update = current.interact(value, time, current, current.trial);
        if (!update || typeof update !== "object") throw new TypeError("Interactive response must return a state update");
        if (update.accepted !== false) current.responses.push({
          value: Object.prototype.hasOwnProperty.call(update, "recordValue") ? update.recordValue : value, time
        });
        if (update.scene) current.scene = update.scene;
        if (update.panel) {
          current.panel = update.panel; current.options = update.panel.options; current.zones = update.panel.zones;
        }
        if (update.done) { current.done = true; current.submittedAt = time; }
        this.paint(current.scene, current.panel, update.entered || []);
      } else if (current.multi) {
        if (!current.responses.some(r => r.value === value)) current.responses.push({ value, time });
        this.syncControls(current.panel);
        this.setResponseStatus("runner.inputRecorded", {
          responses: current.options.filter(option => current.responses.some(r => r.value === option.value)).map(option => option.label).join(" + ")
        });
      } else if (current.sequence) {
        if (value === "back") current.responses.pop();
        else if (value === "done") { current.done = true; current.submittedAt = time; }
        else current.responses.push({ value, time });
        if (current.maxLength && current.responses.length >= current.maxLength) current.done = true;
        this.paint(current.scene, current.panel, current.responses.map(r => current.displayResponse ? current.displayResponse(r.value) : r.value));
      } else {
        current.responses.push({ value, time }); current.done = true;
      }
    }
    async trial(spec) {
      this.check();
      if (spec.selfPaced) {
        if (spec.noRecord !== true || spec.deadline !== undefined || spec.fullDeadline !== undefined ||
          spec.waitFullWindow || spec.multi || spec.timeline?.length || spec.visibleMs !== undefined || spec.counter) {
          throw new RangeError("Self-paced phases must be unrecorded and have no deadline or timed events");
        }
      } else if (!Number.isFinite(spec.deadline) || spec.deadline <= 0) throw new RangeError("Trial deadline must be positive");
      const deadline = spec.selfPaced ? null : spec.deadline;
      if (spec.fullDeadline !== undefined && (!Number.isFinite(spec.fullDeadline) || spec.fullDeadline < spec.deadline)) {
        throw new RangeError("Full deadline must include the response window");
      }
      if ((spec.timeline || []).some((event, index, events) => !Number.isFinite(event.atMs) || event.atMs < 0 ||
        event.atMs >= spec.deadline || index > 0 && event.atMs < events[index - 1].atMs)) {
        throw new RangeError("Trial timeline must be ordered within its response window");
      }
      const trial = { ...spec.meta, stimulusOnset: null, responseTime: null, rtMs: null, correct: false };
      let firstOnset = null, stimulusOnset = null;
      trial.phaseOnsets = [];
      for (const phase of spec.phases || []) {
        // The answers stay in place before they are needed, so nothing jumps when a response is allowed.
        const visible = "panel" in phase || phase.layoutPanel ? phase.panel : spec.panel;
        const onset = await this.show(phase.scene, phase.ms, visible, phase.layoutPanel ?? visible);
        firstOnset ??= onset;
        if (phase.stimulus) stimulusOnset = onset;
        trial.phaseOnsets.push({ onset, requestedMs: phase.ms, actualMs: C.now() - onset });
      }
      const panel = spec.panel;
      const current = { options: panel?.options || [], zones: panel?.zones || [], panel,
        responses: [], done: false, multi: spec.multi, sequence: spec.sequence,
        maxLength: spec.maxLength, anywhere: spec.anywhere, scene: spec.scene, falseStarts: [],
        falseStartPhase: spec.falseStartPhase, lateResponses: [], deadline,
        interact: spec.interact, displayResponse: spec.displayResponse, trial,
        responseEnabled: spec.responseEnabled !== false, responseHeading: spec.responseHeading };
      const start = await C.Timing.frame(); this.check();
      current.startedAt = start;
      this.current = current; this.entered = [];
      C.UI?.updateRunner?.(this);
      if (panel?.layout === "matches") {
        this.responseStatus.style.bottom = `${this.h - panel.top + 26}px`;
        this.setResponseStatus(current.responseEnabled ? "runner.matchPrompt" : "runner.warmupInput");
      } else this.responseStatus.textContent = "";
      trial.stimulusOnset = stimulusOnset ?? start;
      trial.rtReferenceOnset = spec.rtFromFirst ? firstOnset ?? start : start;
      trial.presentationOnset = firstOnset ?? start;
      trial.responseWindowOnset = start;
      if (spec.counter) this.paint(null, null, [], 0);
      else this.paint(spec.scene, panel);
      spec.onset?.(trial);
      const timeline = spec.timeline || [];
      let eventIndex = 0;
      const advanceTimeline = time => {
        while (eventIndex < timeline.length && time - start >= timeline[eventIndex].atMs) {
          const event = timeline[eventIndex++];
          if (time - start >= spec.deadline) { trial.forcedExclusion = true; continue; }
          if (event.scene) current.scene = event.scene;
          if (event.panel) {
            current.panel = event.panel; current.options = event.panel.options; current.zones = event.panel.zones;
          }
          this.paint(current.scene, current.panel);
          event.onset?.(trial, time);
        }
      };
      advanceTimeline(start);
      let frame = start, hidden = false;
      while ((deadline === null || frame - start < deadline) && (!current.done || spec.multi || spec.waitFullWindow)) {
        const previousFrame = frame;
        frame = await C.Timing.frame(); this.check();
        this.frameDuration += frame - previousFrame; this.frameCount++;
        if (this.frameDuration >= 500) {
          const measured = this.frameCount * 1000 / this.frameDuration;
          this.minimumRefreshHz = Math.min(this.minimumRefreshHz ?? this.refreshHz, measured);
          if (measured < 50) this.invalidate("runner.refresh");
          this.frameDuration = 0; this.frameCount = 0;
        }
        if (spec.visibleMs !== undefined && !hidden && frame - start >= spec.visibleMs) {
          current.scene = spec.mask || this.blank;
          this.paint(current.scene, panel); hidden = true;
        }
        advanceTimeline(frame);
        if (panel?.layout === "matches") this.paintMatchTimer();
        if (spec.counter) this.paint(null, null, [], frame - start);
      }
      this.current = null;
      this.syncControls(current.panel);
      if (panel?.layout === "matches") this.setResponseStatus("runner.responseClosed");
      trial.responses = current.responses;
      trial.lateResponses = current.lateResponses;
      trial.responseTime = spec.rtOnSubmit ? current.submittedAt ?? null : current.responses[0]?.time ?? null;
      trial.rtMs = trial.responseTime === null ? null : trial.responseTime - trial.rtReferenceOnset;
      trial.elapsedMs = frame - start;
      trial.response = current.responses.map(r => r.value);
      trial.correct = spec.evaluate ? spec.evaluate(trial.response, trial) : trial.response[0] === spec.answer;
      if (spec.rtOnSubmit && current.submittedAt === undefined) trial.correct = false;
      if (spec.fullDeadline !== undefined && spec.deadline < spec.fullDeadline) {
        trial.truncated = true;
        trial.requestedDeadlineMs = spec.fullDeadline;
        if (trial.responseTime === null) trial.unscored = true;
      }
      if (spec.enrich) spec.enrich(trial);
      const collection = this.phase === "practice" ? this.practiceTrials : this.trials;
      if (!spec.noRecord) collection.push(trial);
      if ((this.mode === "training" || this.phase === "practice") && !spec.noFeedback && !spec.noRecord) {
        await this.show(this.feedbackImages[Number(trial.correct)], 250, current.panel);
        if (this.vibration && navigator.vibrate) navigator.vibrate(15);
      }
      return trial;
    }
    state(variant, type, config) {
      const protocol = this.task.protocolVersion === 2 ? "" : `|protocol-${this.task.protocolVersion}`;
      const key = C.Adaptive.key(this.task.id, this.deviceClass, this.input, this.language,
        `${C.canonical(C.setupParams(this.task, this.params))}|${variant}${protocol}`);
      if (!this.states.has(key)) this.states.set(key, { key, state: this.mode === "assessment" || this.phase === "practice" ?
        C.Adaptive.create(type, config) : C.Adaptive.load(key, type, config) });
      return this.states.get(key);
    }
    adapt(entry, result) {
      if (this.mode === "training" && this.phase !== "practice") entry.state = C.Adaptive.update(entry.state, result);
      return entry.state.value;
    }
    async close() {
      this.current = null; C.Audio.stop();
      this.controls?.replaceChildren();
      if (this.controls) this.controls.hidden = true;
      this.responseStatus.textContent = "";
      this.svgScenes.forEach(svg => svg.remove());
      removeEventListener("keydown", this.keyHandler);
      this.canvas.removeEventListener("pointerdown", this.pointerHandler);
      this.controls?.removeEventListener("pointerdown", this.pointerHandler);
      removeEventListener("pointerup", this.releaseHandler); removeEventListener("pointercancel", this.releaseHandler);
      removeEventListener("blur", this.focusHandler); removeEventListener("visibilitychange", this.visibilityHandler);
      screen.orientation?.removeEventListener("change", this.orientationHandler);
      removeEventListener("orientationchange", this.orientationHandler);
      removeEventListener("resize", this.orientationHandler);
    }
  }
  C.Runner = Runner;
})();
