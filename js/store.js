// Persists study progress and quiz history in localStorage so a learner's
// stats survive page reloads. All data is local to the browser.

const KEY = "praktoras:v1";

function read() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || {};
  } catch {
    return {};
  }
}

function write(state) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* storage may be unavailable (private mode); fail silently */
  }
}

const defaults = () => ({
  selectedModules: ["us"],
  // Per-question stats: { [questionId]: { seen, correct } }
  questionStats: {},
  // Quiz attempt history (most recent first)
  history: [],
  // Topics the learner has marked as reviewed
  studied: {},
});

export function getState() {
  return { ...defaults(), ...read() };
}

export function setSelectedModules(ids) {
  const s = getState();
  s.selectedModules = ids;
  write(s);
}

export function recordAnswer(questionId, wasCorrect) {
  const s = getState();
  const stat = s.questionStats[questionId] || { seen: 0, correct: 0 };
  stat.seen += 1;
  if (wasCorrect) stat.correct += 1;
  s.questionStats[questionId] = stat;
  write(s);
}

export function recordQuizResult(result) {
  const s = getState();
  s.history.unshift({ ...result, date: new Date().toISOString() });
  s.history = s.history.slice(0, 50);
  write(s);
}

export function markStudied(topicId, value = true) {
  const s = getState();
  s.studied[topicId] = value;
  write(s);
}

export function resetProgress() {
  write(defaults());
}

// Aggregate accuracy across all answered questions.
export function overallAccuracy() {
  const s = getState();
  let seen = 0;
  let correct = 0;
  for (const id of Object.keys(s.questionStats)) {
    seen += s.questionStats[id].seen;
    correct += s.questionStats[id].correct;
  }
  return { seen, correct, pct: seen ? Math.round((correct / seen) * 100) : 0 };
}
