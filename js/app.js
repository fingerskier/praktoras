import { loadRegistry, loadModule, loadModules, collectQuestions, findTopic } from "./data.js";
import * as store from "./store.js";
import { buildQuiz, gradeByCategory } from "./quiz.js";

const app = document.getElementById("app");

// ---- small helpers ---------------------------------------------------------

const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function parseHash() {
  const raw = location.hash.replace(/^#\/?/, "");
  return raw.split("/").filter(Boolean);
}

function go(path) {
  location.hash = path;
}

function letter(i) {
  return String.fromCharCode(65 + i);
}

// In-memory state for an active quiz session.
let activeQuiz = null;

// ---- router ----------------------------------------------------------------

async function render() {
  const parts = parseHash();
  const [section, a, b] = parts;
  app.classList.remove("ready");
  try {
    switch (section) {
      case undefined:
      case "":
      case "home":
        await renderHome();
        break;
      case "study":
        if (a) await renderTopicList(a);
        else await renderStudyHome();
        break;
      case "topic":
        await renderTopic(a, b);
        break;
      case "quiz":
        if (a === "run") renderQuizRun();
        else if (a === "results") renderQuizResults();
        else await renderQuizSetup();
        break;
      case "progress":
        await renderProgress();
        break;
      default:
        await renderHome();
    }
  } catch (err) {
    app.innerHTML = `<div class="card error"><h2>Something went wrong</h2><p>${esc(err.message)}</p>
      <p><a href="#/">Back to start</a></p></div>`;
  }
  app.classList.add("ready");
  window.scrollTo(0, 0);
}

// ---- views -----------------------------------------------------------------

async function renderHome() {
  const registry = await loadRegistry();
  const acc = store.overallAccuracy();
  const selected = new Set(store.getState().selectedModules);

  const moduleCards = registry.modules
    .map((m) => {
      const checked = selected.has(m.id) ? "checked" : "";
      const tag = m.kind === "core" ? "Core" : "State";
      return `<label class="pick ${checked ? "on" : ""}">
        <input type="checkbox" data-module="${esc(m.id)}" ${checked} />
        <span class="pick-abbr">${esc(m.abbr)}</span>
        <span class="pick-body">
          <span class="pick-name">${esc(m.name)} <em class="badge">${tag}</em></span>
          <span class="pick-desc">${esc(m.description)}</span>
        </span>
      </label>`;
    })
    .join("");

  app.innerHTML = `
    <section class="hero">
      <h1>Praktoras</h1>
      <p class="tagline">Study companion for the insurance producer licensing exam.</p>
    </section>

    <section class="card">
      <h2>1. Choose your content</h2>
      <p class="muted">Study the <strong>Core</strong> material (fundamentals + federal law) plus the state(s) you are licensing in.</p>
      <div class="picks">${moduleCards}</div>
    </section>

    <section class="grid-2">
      <div class="card action">
        <h2>2. Study</h2>
        <p class="muted">Read concise notes and flip flashcards by topic.</p>
        <a class="btn" href="#/study">Open study mode</a>
      </div>
      <div class="card action">
        <h2>3. Test yourself</h2>
        <p class="muted">Take a randomized practice quiz from your selected content.</p>
        <a class="btn primary" href="#/quiz">Start a quiz</a>
      </div>
    </section>

    <section class="card stat-card">
      <h2>Your progress</h2>
      <div class="stats">
        <div class="stat"><span class="stat-num">${acc.pct}%</span><span class="stat-label">overall accuracy</span></div>
        <div class="stat"><span class="stat-num">${acc.correct}</span><span class="stat-label">correct answers</span></div>
        <div class="stat"><span class="stat-num">${acc.seen}</span><span class="stat-label">questions attempted</span></div>
      </div>
      <a class="link" href="#/progress">View detailed progress &rarr;</a>
    </section>

    <p class="disclaimer">Educational study aid only. Verify current statutes, CE hours, and figures with your state regulator before testing.</p>
  `;

  app.querySelectorAll("input[data-module]").forEach((box) => {
    box.addEventListener("change", () => {
      const ids = [...app.querySelectorAll("input[data-module]:checked")].map((b) => b.dataset.module);
      store.setSelectedModules(ids.length ? ids : ["us"]);
      box.closest(".pick").classList.toggle("on", box.checked);
    });
  });
}

async function renderStudyHome() {
  const registry = await loadRegistry();
  const cards = registry.modules
    .map(
      (m) => `<a class="card link-card" href="#/study/${esc(m.id)}">
        <span class="pick-abbr">${esc(m.abbr)}</span>
        <span><strong>${esc(m.name)}</strong><br><span class="muted">${esc(m.description)}</span></span>
      </a>`
    )
    .join("");
  app.innerHTML = `
    ${crumbs([["#/", "Home"], [null, "Study"]])}
    <h1 class="page-title">Study mode</h1>
    <p class="muted">Pick a content area to review its topics.</p>
    <div class="stack">${cards}</div>`;
}

async function renderTopicList(moduleId) {
  const mod = await loadModule(moduleId);
  const studied = store.getState().studied;
  const items = mod.topics
    .map((t) => {
      const done = studied[t.id] ? "✓" : "";
      return `<a class="card link-card" href="#/topic/${esc(mod.id)}/${esc(t.id)}">
        <span class="topic-mark ${studied[t.id] ? "done" : ""}">${done}</span>
        <span>
          <strong>${esc(t.title)}</strong> <em class="badge">${esc(t.category)}</em><br>
          <span class="muted">${esc(t.summary)}</span>
          <span class="counts">${t.flashcards.length} cards · ${t.questions.length} questions</span>
        </span>
      </a>`;
    })
    .join("");
  app.innerHTML = `
    ${crumbs([["#/", "Home"], ["#/study", "Study"], [null, mod.name]])}
    <h1 class="page-title">${esc(mod.name)}</h1>
    <p class="muted">${esc(mod.description)}</p>
    <div class="stack">${items}</div>`;
}

async function renderTopic(moduleId, topicId) {
  const mod = await loadModule(moduleId);
  const topic = findTopic(mod, topicId);
  if (!topic) throw new Error("Topic not found");
  const studied = store.getState().studied[topic.id];

  const notes = topic.notes.map((n) => `<li>${esc(n)}</li>`).join("");
  const cards = topic.flashcards
    .map(
      (c) => `<button class="flashcard" type="button">
        <span class="fc-inner">
          <span class="fc-face fc-front">${esc(c.term)}</span>
          <span class="fc-face fc-back">${esc(c.definition)}</span>
        </span>
      </button>`
    )
    .join("");

  app.innerHTML = `
    ${crumbs([["#/", "Home"], ["#/study", "Study"], [`#/study/${esc(mod.id)}`, mod.name], [null, topic.title]])}
    <h1 class="page-title">${esc(topic.title)} <em class="badge">${esc(topic.category)}</em></h1>

    <section class="card">
      <h2>Key points</h2>
      <ul class="notes">${notes}</ul>
    </section>

    <section class="card">
      <h2>Flashcards <span class="muted">— tap to flip</span></h2>
      <div class="flashcards">${cards}</div>
    </section>

    <div class="row gap">
      <button class="btn ${studied ? "" : "primary"}" id="mark">${studied ? "Marked as reviewed ✓ (undo)" : "Mark topic reviewed"}</button>
      <a class="btn" href="#/quiz">Quiz myself</a>
    </div>`;

  app.querySelectorAll(".flashcard").forEach((fc) =>
    fc.addEventListener("click", () => fc.classList.toggle("flipped"))
  );
  app.querySelector("#mark").addEventListener("click", () => {
    store.markStudied(topic.id, !studied);
    render();
  });
}

async function renderQuizSetup() {
  const registry = await loadRegistry();
  const selected = new Set(store.getState().selectedModules);

  // Count available questions in current selection.
  const ids = registry.modules.filter((m) => selected.has(m.id)).map((m) => m.id);
  const mods = await loadModules(ids.length ? ids : ["us"]);
  const pool = collectQuestions(mods);

  const modChecks = registry.modules
    .map((m) => {
      const checked = selected.has(m.id) ? "checked" : "";
      return `<label class="chip ${checked ? "on" : ""}">
        <input type="checkbox" data-module="${esc(m.id)}" ${checked}/> ${esc(m.name)}
      </label>`;
    })
    .join("");

  const sizes = [5, 10, 20, 30].filter((n) => n <= pool.length);
  if (!sizes.includes(pool.length)) sizes.push(pool.length);
  const sizeBtns = sizes
    .map((n, i) => `<label class="chip ${i === 0 ? "on" : ""}">
      <input type="radio" name="size" value="${n}" ${i === 0 ? "checked" : ""}/> ${n === pool.length ? `All (${n})` : n}
    </label>`)
    .join("");

  app.innerHTML = `
    ${crumbs([["#/", "Home"], [null, "Quiz"]])}
    <h1 class="page-title">Practice quiz</h1>

    <section class="card">
      <h2>Content</h2>
      <div class="chips" id="mods">${modChecks}</div>
      <h2>Number of questions</h2>
      <div class="chips" id="sizes">${sizeBtns}</div>
      <h2>Feedback</h2>
      <div class="chips" id="modes">
        <label class="chip on"><input type="radio" name="mode" value="immediate" checked/> Show answer after each</label>
        <label class="chip"><input type="radio" name="mode" value="end"/> Show results at the end</label>
      </div>
      <p class="muted" id="pool-note">${pool.length} questions available in this selection.</p>
      <button class="btn primary big" id="start" ${pool.length ? "" : "disabled"}>Start quiz</button>
    </section>`;

  const refreshChip = (e) => {
    const label = e.target.closest(".chip");
    if (e.target.type === "radio") {
      label.parentElement.querySelectorAll(".chip").forEach((c) => c.classList.remove("on"));
    }
    label.classList.toggle("on", e.target.checked);
  };

  app.querySelectorAll("#sizes, #modes").forEach((g) => g.addEventListener("change", refreshChip));

  app.querySelector("#mods").addEventListener("change", async (e) => {
    refreshChip(e);
    const picked = [...app.querySelectorAll("#mods input:checked")].map((b) => b.dataset.module);
    store.setSelectedModules(picked.length ? picked : ["us"]);
    await renderQuizSetup();
  });

  app.querySelector("#start").addEventListener("click", () => {
    const size = Number(app.querySelector("input[name=size]:checked").value);
    const mode = app.querySelector("input[name=mode]:checked").value;
    activeQuiz = {
      questions: buildQuiz(pool, size),
      answers: [],
      index: 0,
      mode,
      revealed: false,
    };
    go("/quiz/run");
  });
}

function renderQuizRun() {
  if (!activeQuiz) return go("/quiz");
  const q = activeQuiz.questions[activeQuiz.index];
  const total = activeQuiz.questions.length;
  const n = activeQuiz.index + 1;
  const chosen = activeQuiz.answers[activeQuiz.index];

  const choices = q.choices
    .map((c, i) => {
      let cls = "choice";
      if (activeQuiz.revealed) {
        if (i === q.answer) cls += " correct";
        else if (i === chosen) cls += " wrong";
      } else if (i === chosen) cls += " selected";
      return `<button class="${cls}" data-choice="${i}" ${activeQuiz.revealed ? "disabled" : ""}>
        <span class="choice-letter">${letter(i)}</span><span>${esc(c)}</span></button>`;
    })
    .join("");

  const feedback =
    activeQuiz.revealed
      ? `<div class="feedback ${chosen === q.answer ? "ok" : "no"}">
          <strong>${chosen === q.answer ? "Correct" : "Not quite"}</strong> — ${esc(q.explanation)}
        </div>`
      : "";

  const nextLabel = n === total ? "Finish" : "Next";
  const showNext = activeQuiz.mode === "immediate" ? activeQuiz.revealed : chosen != null;

  app.innerHTML = `
    <div class="quiz-top">
      <div class="progress-bar"><span style="width:${(n / total) * 100}%"></span></div>
      <div class="quiz-meta"><span>Question ${n} of ${total}</span>
        <span class="muted">${esc(q.moduleName)} · ${esc(q.category)}</span></div>
    </div>
    <section class="card question">
      <h2 class="prompt">${esc(q.prompt)}</h2>
      <div class="choices">${choices}</div>
      ${feedback}
    </section>
    <div class="row between">
      <button class="btn ghost" id="quit">Quit</button>
      <button class="btn primary" id="next" ${showNext ? "" : "disabled"}>${nextLabel}</button>
    </div>`;

  app.querySelectorAll(".choice").forEach((btn) =>
    btn.addEventListener("click", () => {
      if (activeQuiz.revealed) return;
      const i = Number(btn.dataset.choice);
      activeQuiz.answers[activeQuiz.index] = i;
      if (activeQuiz.mode === "immediate") {
        activeQuiz.revealed = true;
        store.recordAnswer(q.id, i === q.answer);
      }
      renderQuizRun();
    })
  );

  app.querySelector("#quit").addEventListener("click", () => {
    if (confirm("Quit this quiz? Progress on it will be lost.")) {
      activeQuiz = null;
      go("/quiz");
    }
  });

  app.querySelector("#next").addEventListener("click", () => {
    // In "end" mode we record the answer as we advance.
    if (activeQuiz.mode === "end" && activeQuiz.answers[activeQuiz.index] != null) {
      store.recordAnswer(q.id, activeQuiz.answers[activeQuiz.index] === q.answer);
    }
    if (n === total) {
      finishQuiz();
    } else {
      activeQuiz.index += 1;
      activeQuiz.revealed = false;
      renderQuizRun();
    }
  });
}

function finishQuiz() {
  const { questions, answers } = activeQuiz;
  const correct = questions.reduce((acc, q, i) => acc + (answers[i] === q.answer ? 1 : 0), 0);
  const byCat = gradeByCategory(questions, answers);
  store.recordQuizResult({
    total: questions.length,
    correct,
    pct: Math.round((correct / questions.length) * 100),
    byCat,
  });
  activeQuiz.result = { correct, total: questions.length, byCat };
  go("/quiz/results");
}

function renderQuizResults() {
  if (!activeQuiz || !activeQuiz.result) return go("/quiz");
  const { correct, total, byCat } = activeQuiz.result;
  const pct = Math.round((correct / total) * 100);
  const pass = pct >= 70;

  const review = activeQuiz.questions
    .map((q, i) => {
      const chosen = activeQuiz.answers[i];
      const ok = chosen === q.answer;
      const choices = q.choices
        .map((c, ci) => {
          let cls = "review-choice";
          if (ci === q.answer) cls += " correct";
          else if (ci === chosen) cls += " wrong";
          return `<li class="${cls}">${letter(ci)}. ${esc(c)}</li>`;
        })
        .join("");
      return `<details class="card review ${ok ? "ok" : "no"}">
        <summary><span class="rmark">${ok ? "✓" : "✗"}</span> ${esc(q.prompt)}</summary>
        <ul class="review-choices">${choices}</ul>
        <p class="muted"><strong>Why:</strong> ${esc(q.explanation)}</p>
      </details>`;
    })
    .join("");

  const cats = Object.entries(byCat)
    .map(([cat, b]) => {
      const p = Math.round((b.correct / b.total) * 100);
      return `<div class="catbar">
        <div class="catbar-label"><span>${esc(cat)}</span><span>${b.correct}/${b.total}</span></div>
        <div class="progress-bar"><span style="width:${p}%"></span></div>
      </div>`;
    })
    .join("");

  app.innerHTML = `
    <section class="card result-hero ${pass ? "pass" : "fail"}">
      <div class="score-ring" style="--p:${pct}"><span>${pct}%</span></div>
      <div>
        <h1>${pass ? "Nice work!" : "Keep studying"}</h1>
        <p>You answered <strong>${correct}</strong> of <strong>${total}</strong> correctly.
        ${pass ? "That's above a typical 70% pass mark." : "Most exams require about 70% to pass."}</p>
      </div>
    </section>

    <section class="card">
      <h2>By category</h2>
      ${cats}
    </section>

    <div class="row gap">
      <a class="btn primary" href="#/quiz">New quiz</a>
      <a class="btn" href="#/">Home</a>
    </div>

    <h2 class="page-title">Review answers</h2>
    ${review}`;
}

async function renderProgress() {
  const s = store.getState();
  const acc = store.overallAccuracy();
  const registry = await loadRegistry();

  // Per-module breakdown.
  const mods = await loadModules(registry.modules.map((m) => m.id));
  const moduleRows = mods
    .map((mod) => {
      let seen = 0;
      let correct = 0;
      let totalQ = 0;
      for (const t of mod.topics)
        for (const q of t.questions) {
          totalQ += 1;
          const st = s.questionStats[q.id];
          if (st) {
            seen += st.seen;
            correct += st.correct;
          }
        }
      const pct = seen ? Math.round((correct / seen) * 100) : 0;
      return `<div class="catbar">
        <div class="catbar-label"><span>${esc(mod.name)}</span><span>${pct}% · ${seen} attempts</span></div>
        <div class="progress-bar"><span style="width:${pct}%"></span></div>
      </div>`;
    })
    .join("");

  const history = s.history.length
    ? s.history
        .slice(0, 10)
        .map((h) => {
          const d = new Date(h.date);
          return `<tr><td>${d.toLocaleDateString()} ${d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</td>
            <td>${h.correct}/${h.total}</td><td>${h.pct}%</td></tr>`;
        })
        .join("")
    : `<tr><td colspan="3" class="muted">No quizzes taken yet.</td></tr>`;

  app.innerHTML = `
    ${crumbs([["#/", "Home"], [null, "Progress"]])}
    <h1 class="page-title">Your progress</h1>

    <section class="card stat-card">
      <div class="stats">
        <div class="stat"><span class="stat-num">${acc.pct}%</span><span class="stat-label">accuracy</span></div>
        <div class="stat"><span class="stat-num">${acc.correct}</span><span class="stat-label">correct</span></div>
        <div class="stat"><span class="stat-num">${acc.seen}</span><span class="stat-label">attempted</span></div>
        <div class="stat"><span class="stat-num">${s.history.length}</span><span class="stat-label">quizzes</span></div>
      </div>
    </section>

    <section class="card">
      <h2>Accuracy by content area</h2>
      ${moduleRows}
    </section>

    <section class="card">
      <h2>Recent quizzes</h2>
      <table class="history"><thead><tr><th>When</th><th>Score</th><th>%</th></tr></thead>
      <tbody>${history}</tbody></table>
    </section>

    <button class="btn ghost danger" id="reset">Reset all progress</button>`;

  app.querySelector("#reset").addEventListener("click", () => {
    if (confirm("Erase all saved progress and quiz history?")) {
      store.resetProgress();
      render();
    }
  });
}

// ---- shared bits -----------------------------------------------------------

function crumbs(items) {
  return `<nav class="crumbs">${items
    .map(([href, label], i) => {
      const sep = i ? '<span class="sep">/</span>' : "";
      return sep + (href ? `<a href="${href}">${esc(label)}</a>` : `<span>${esc(label)}</span>`);
    })
    .join("")}</nav>`;
}

window.addEventListener("hashchange", render);
window.addEventListener("DOMContentLoaded", render);
render();
