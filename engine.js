/* Genially-to-web game engine.
 * Reads game.yaml and runs it. You should not need to edit this file:
 * every text, image, code and rule of the game lives in game.yaml.
 * Docs: README.md
 */
(function () {
  "use strict";

  const app = document.getElementById("app");
  const overlay = document.getElementById("overlay");
  const params = new URLSearchParams(location.search);

  const I18N = {
    he: { check: "בדיקה", wrong: "לא נכון, נסו שוב", correct: "כל הכבוד!", next: "המשך", back: "חזרה",
          locked: "נעול", done: "הושלם", restart: "להתחיל מחדש", close: "סגירה", answer: "תשובה",
          yamlError: "יש שגיאה בקובץ game.yaml" },
    ar: { check: "تحقق", wrong: "خطأ، حاول مرة أخرى", correct: "أحسنت!", next: "متابعة", back: "رجوع",
          locked: "مقفل", done: "تم", restart: "ابدأ من جديد", close: "إغلاق", answer: "الإجابة",
          yamlError: "يوجد خطأ في ملف game.yaml" },
    en: { check: "Check", wrong: "Not quite, try again", correct: "Well done!", next: "Continue", back: "Back",
          locked: "Locked", done: "Done", restart: "Start over", close: "Close", answer: "Answer",
          yamlError: "There is a problem in game.yaml" },
  };
  const RTL = ["he", "ar", "fa", "ur", "yi"];

  let game, t, storeKey;
  let state = {};       // game variables
  let history = [];     // screen ids for "back"
  let current = null;

  // ---------- helpers ----------
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function el(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === "class") n.className = v;
      else if (k === "html") n.innerHTML = v;
      else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? "" : v);
    }
    for (const k of kids.flat()) if (k != null && k !== false) n.append(k.nodeType ? k : String(k));
    return n;
  }

  /** Tiny markdown: paragraphs, line breaks, - lists, 1. lists, **bold**, *italic*, [link](url) */
  function md(text) {
    if (!text) return "";
    const inline = (s) => esc(s)
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/(^|[^*])\*(?!\s)(.+?)\*/g, "$1<em>$2</em>")
      .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
    return String(text).trim().split(/\n\s*\n/).map((block) => {
      const lines = block.split("\n");
      if (lines.every((l) => /^\s*[-•]\s+/.test(l)))
        return "<ul>" + lines.map((l) => "<li>" + inline(l.replace(/^\s*[-•]\s+/, "")) + "</li>").join("") + "</ul>";
      if (lines.every((l) => /^\s*\d+[.)]\s+/.test(l)))
        return "<ol>" + lines.map((l) => "<li>" + inline(l.replace(/^\s*\d+[.)]\s+/, "")) + "</li>").join("") + "</ol>";
      return "<p>" + lines.map(inline).join("<br>") + "</p>";
    }).join("");
  }

  // ---------- state ----------
  function save() {
    try { localStorage.setItem(storeKey, JSON.stringify({ state, history, current })); } catch (e) { /* private mode */ }
  }
  function resetState() {
    state = JSON.parse(JSON.stringify(game.state || {}));
    history = [];
    current = null;
  }
  /** set: {var: value}, add: {var: number} */
  function apply(obj) {
    if (!obj) return;
    for (const [k, v] of Object.entries(obj.set || {})) state[k] = v;
    for (const [k, v] of Object.entries(obj.add || {})) state[k] = (Number(state[k]) || 0) + Number(v);
  }

  /** Conditions like:  award >= 4   |   missile == done   |   telescope != done and space == done */
  function test(cond) {
    if (cond == null || cond === true) return true;
    if (cond === false) return false;
    return String(cond).split(/\s+or\s+|\s*\|\|\s*/i).some((part) =>
      part.split(/\s+and\s+|\s*&&\s*/i).every((c) => {
        const m = c.trim().match(/^(not\s+|!)?\s*([\w֐-׿؀-ۿ]+)\s*(?:(==|!=|>=|<=|>|<|=)\s*(.+))?$/);
        if (!m) { console.warn("Bad condition:", c); return false; }
        const [, neg, name, op, rawVal] = m;
        const cur = state[name];
        let res;
        if (!op) res = Boolean(cur) && cur !== "off" && cur !== 0;
        else {
          const val = rawVal.trim().replace(/^["']|["']$/g, "");
          const num = Number(val), curNum = Number(cur);
          const numeric = val !== "" && !isNaN(num) && cur !== undefined && cur !== "" && !isNaN(curNum);
          switch (op) {
            case "==": case "=": res = numeric ? curNum === num : String(cur) === val; break;
            case "!=": res = numeric ? curNum !== num : String(cur) !== val; break;
            case ">=": res = curNum >= num; break;
            case "<=": res = curNum <= num; break;
            case ">": res = curNum > num; break;
            case "<": res = curNum < num; break;
          }
        }
        return neg ? !res : res;
      }));
  }

  // ---------- navigation ----------
  function go(target, opts = {}) {
    if (!target) return;
    if (target === "back") {
      if (!overlay.hidden) return closePopup();
      const prev = history.pop();
      if (prev) show(prev, { noHistory: true });
      return;
    }
    if (target === "restart") {
      resetState();
      closePopup(true);
      return show(game.start, { noHistory: true });
    }
    if (/^https?:/.test(target)) { window.open(target, "_blank", "noopener"); return; }
    const scr = game.screens[target];
    if (!scr) return fatal(`Screen "${target}" does not exist (check "go:" values).`);
    if (scr.type === "popup") return openPopup(target);
    closePopup(true);
    show(target, opts);
  }

  function show(id, opts = {}) {
    const scr = game.screens[id];
    if (!opts.noHistory && current && current !== id) history.push(current);
    current = id;
    if (!opts.restoring) apply(scr.on_enter);
    save();
    app.replaceChildren(renderScreen(id, scr));
    app.dataset.screen = id;
    window.scrollTo(0, 0);
    const h = app.querySelector("h1,h2"); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
  }

  function openPopup(id) {
    const scr = game.screens[id];
    apply(scr.on_enter);
    save();
    const card = renderScreen(id, scr);
    card.classList.add("popup");
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-modal", "true");
    card.prepend(el("button", { class: "close", "aria-label": t.close, onclick: () => closePopup() }, "✕"));
    overlay.replaceChildren(card);
    overlay.hidden = false;
    overlay.onclick = (e) => { if (e.target === overlay) closePopup(); };
    card.querySelector(".close").focus();
  }
  function closePopup(silent) {
    if (overlay.hidden) return;
    overlay.hidden = true;
    overlay.replaceChildren();
    if (!silent) app.querySelector("button, a")?.focus();
  }
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closePopup(); });

  // ---------- rendering ----------
  function media(scr) {
    const out = [];
    const imgs = [].concat(scr.image || [], scr.images || []);
    if (imgs.length) out.push(el("div", { class: "images" + (imgs.length > 1 ? " multi" : "") + (scr.image_size ? " " + scr.image_size : "") },
      imgs.map((src) => el("img", { src, alt: scr.image_alt || "", loading: "lazy" }))));
    if (scr.video) out.push(video(scr.video));
    return out;
  }
  function video(url) {
    const yt = String(url).match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/);
    if (yt) return el("div", { class: "video" }, el("iframe", {
      src: `https://www.youtube-nocookie.com/embed/${yt[1]}?rel=0`, title: "video", allowfullscreen: true,
      allow: "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture",
    }));
    return el("div", { class: "video" }, el("video", { src: url, controls: true, playsinline: true }));
  }
  function buttons(list) {
    const vis = (list || []).filter((b) => test(b.when));
    if (!vis.length) return null;
    return el("div", { class: "buttons" }, vis.map((b) => el("button", {
      class: "btn" + (b.style ? " " + b.style : ""),
      onclick: () => { apply(b); save(); go(b.go); },
    }, b.label || t.next)));
  }

  function renderScreen(id, scr) {
    const card = el("section", { class: `card type-${scr.type || "page"}`, "data-id": id });
    if (scr.title) card.append(el("h1", {}, scr.title));
    const top = scr.media_position === "bottom";
    if (!top) card.append(...media(scr));
    if (scr.text) card.append(el("div", { class: "text", html: md(scr.text) }));
    if (top) card.append(...media(scr));
    const fn = { hub: renderHub, code: renderCode, quiz: renderQuiz }[scr.type];
    if (fn) card.append(fn(scr));
    if (scr.text_after) card.append(el("div", { class: "text", html: md(scr.text_after) }));
    const b = buttons(scr.buttons); if (b) card.append(b);
    return card;
  }

  function renderHub(scr) {
    const grid = el("div", { class: "hub" + (scr.show_labels === false ? " no-labels" : "") });
    if (scr.columns) grid.style.gridTemplateColumns = `repeat(${scr.columns}, minmax(0, 1fr))`;
    for (const m of scr.missions || []) {
      if (m.when !== undefined && !test(m.when)) continue;
      const done = m.done ? test(m.done) : false;
      const locked = m.locked ? test(m.locked) : false;
      grid.append(el("button", {
        class: "mission" + (done ? " done" : "") + (locked ? " locked" : ""),
        disabled: locked || (done && !scr.replay),
        "aria-label": m.label + (done ? ` (${t.done})` : locked ? ` (${t.locked})` : ""),
        onclick: () => { apply(m); go(m.go); },
      },
      (done && m.done_image) ? el("img", { src: m.done_image, alt: "" }) : m.image ? el("img", { src: m.image, alt: "" }) : null,
      el("span", { class: "label" }, m.label),
      done && !m.done_image ? el("span", { class: "badge", "aria-hidden": "true" }, "✓") : null,
      locked ? el("span", { class: "badge lock", "aria-hidden": "true" }, "🔒") : null));
    }
    const wrap = el("div", {}, grid);
    const f = scr.finish;
    if (f) {
      const open = test(f.when);
      if (open && f.auto) {
        const here = current;
        setTimeout(() => { if (current === here && overlay.hidden) { apply(f); go(f.go); } }, f.delay ?? 1200);
      }
      if (open || f.show_locked !== false) {
        wrap.append(el("button", {
          class: "btn finish" + (open ? "" : " locked"), disabled: !open,
          onclick: () => { apply(f); go(f.go); },
        }, open ? (f.label || t.next) : (f.locked_label || "🔒 " + (f.label || t.locked))));
      }
    }
    return wrap;
  }

  function normalize(s, opts) {
    let v = String(s ?? "").trim().replace(/\s+/g, " ");
    if (opts.ignore_case !== false) v = v.toLocaleLowerCase();
    if (opts.ignore_spaces) v = v.replace(/\s/g, "");
    return v;
  }
  function matches(input, answer, opts) {
    const alts = Array.isArray(answer) ? answer : String(answer).split("|");
    return alts.some((a) => normalize(a, opts) === normalize(input, opts));
  }

  function renderCode(scr) {
    const fields = scr.fields || [{ label: scr.label, answer: scr.answer }];
    const form = el("form", { class: "code", autocomplete: "off" });
    const inputs = fields.map((f, i) => {
      const allNum = [].concat(f.answer).every((a) => /^\d+$/.test(String(a).trim()));
      const inp = el("input", {
        id: `f${i}`, type: "text", inputmode: allNum ? "numeric" : null,
        maxlength: allNum ? String([].concat(f.answer)[0]).length : null,
        "aria-label": f.label || t.answer, class: allNum ? "digits" : "",
        style: allNum ? `width:calc(${String([].concat(f.answer)[0]).length} * 1.25em + 48px)` : null,
        placeholder: f.placeholder || "",
      });
      form.append(el("label", { class: "field", for: `f${i}` },
        f.label ? el("span", {}, f.label) : null, inp, f.after ? el("span", {}, f.after) : null));
      return inp;
    });
    const msg = el("div", { class: "msg", role: "status" });
    const after = el("div", { class: "after" });
    form.append(el("button", { class: "btn", type: "submit" }, scr.check_label || t.check), msg);
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const results = fields.map((f, i) => matches(inputs[i].value, f.answer, scr));
      inputs.forEach((inp, i) => inp.classList.toggle("bad", !results[i] && fields.length > 1 && scr.show_which !== false));
      if (results.every(Boolean)) {
        const c = scr.correct || {};
        apply(c); save();
        form.classList.add("solved");
        inputs.forEach((i) => (i.disabled = true));
        form.querySelector("button[type=submit]").remove();
        msg.className = "msg ok";
        msg.innerHTML = md(c.text || t.correct);
        if (c.image) after.append(el("div", { class: "images" }, el("img", { src: c.image, alt: "" })));
        const target = c.go || scr.success;
        if (target) after.append(el("div", { class: "buttons" },
          el("button", { class: "btn", onclick: () => go(target) }, c.label || t.next)));
        after.querySelector("button")?.focus();
      } else {
        msg.className = "msg bad";
        msg.textContent = scr.wrong || t.wrong;
        form.classList.remove("shake"); void form.offsetWidth; form.classList.add("shake");
      }
    });
    return el("div", {}, form, after);
  }

  function renderQuiz(scr) {
    const box = el("div", { class: "quiz" });
    const msg = el("div", { class: "msg", role: "status" });
    const after = el("div", { class: "after" });
    const opts = (scr.options || []).map((o) => (typeof o === "string" ? { text: o } : o));
    if (scr.question) box.append(el("p", { class: "question" }, scr.question));
    const list = el("div", { class: "options" });
    opts.forEach((o) => list.append(el("button", {
      class: "option",
      onclick: (e) => {
        if (o.correct) {
          list.querySelectorAll("button").forEach((b) => (b.disabled = true));
          e.currentTarget.classList.add("right");
          const c = scr.correct || {};
          apply(o); apply(c); save();
          msg.className = "msg ok"; msg.innerHTML = md(o.feedback || c.text || t.correct);
          const target = o.go || c.go || scr.success;
          if (target) after.replaceChildren(el("div", { class: "buttons" },
            el("button", { class: "btn", onclick: () => go(target) }, c.label || t.next)));
        } else {
          e.currentTarget.classList.add("wrong"); e.currentTarget.disabled = true;
          msg.className = "msg bad"; msg.textContent = o.feedback || scr.wrong || t.wrong;
        }
      },
    }, o.image ? el("img", { src: o.image, alt: "" }) : null, o.text || "")));
    box.append(list, msg, after);
    return box;
  }

  // ---------- startup ----------
  function fatal(message, detail) {
    app.replaceChildren(el("section", { class: "card error" },
      el("h1", {}, (t || I18N.en).yamlError),
      el("p", {}, message),
      detail ? el("pre", {}, detail) : null));
    console.error(message, detail || "");
  }

  function applyTheme(th = {}) {
    const r = document.documentElement.style;
    const map = { accent: "--accent", text_color: "--text", card: "--card", button_text: "--btn-text", background_color: "--bg" };
    for (const [k, v] of Object.entries(map)) if (th[k]) r.setProperty(v, th[k]);
    if (th.background) r.setProperty("--bg-image", `url("${th.background}")`);
    if (th.font) r.setProperty("--font", th.font);
  }

  async function start() {
    let src;
    try {
      const res = await fetch("game.yaml", { cache: "no-cache" });
      if (!res.ok) throw new Error("HTTP " + res.status);
      src = await res.text();
    } catch (e) {
      t = I18N.en;
      return fatal("Could not load game.yaml. If you opened index.html straight from your computer, run a local server " +
        "(python -m http.server) or open the GitHub Pages link instead.", String(e));
    }
    try {
      game = jsyaml.load(src);
    } catch (e) {
      t = { yamlError: I18N.he.yamlError + " · " + I18N.en.yamlError };
      const line = e.mark ? `Line ${e.mark.line + 1}, column ${e.mark.column + 1}` : "";
      return fatal(`${line}: ${e.reason || e.message}`, e.mark && e.mark.snippet);
    }
    const lang = game.lang || "he";
    t = Object.assign({}, I18N[lang] || I18N.en, game.labels || {});
    document.documentElement.lang = lang;
    document.documentElement.dir = RTL.includes(lang) ? "rtl" : "ltr";
    document.title = game.title || "Game";
    applyTheme(game.theme);
    if (!game.screens || !game.screens[game.start])
      return fatal(`"start: ${game.start}" must name one of the screens.`);

    storeKey = "game:" + location.pathname + ":" + (game.id || game.title);
    resetState();
    if (params.has("reset")) localStorage.removeItem(storeKey);
    const saved = !params.has("reset") && game.save_progress !== false && JSON.parse(localStorage.getItem(storeKey) || "null");
    if (saved && game.screens[saved.current]) {
      state = Object.assign(state, saved.state); history = saved.history || [];
      show(saved.current, { noHistory: true, restoring: true });
    } else {
      show(game.start, { noHistory: true });
    }
    if (params.get("screen") && game.screens[params.get("screen")]) go(params.get("screen"));
    if (params.has("debug")) window.game = { state: () => state, go, game };
  }
  start();
})();
