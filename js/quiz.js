// Pure helpers for assembling a quiz from a pool of questions.

export function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Build a quiz of up to `count` questions. Each question's choices are
// shuffled, and the correct index is remapped to follow the answer text.
export function buildQuiz(pool, count) {
  const picked = shuffle(pool).slice(0, count);
  return picked.map((q) => {
    const order = shuffle(q.choices.map((_, i) => i));
    const choices = order.map((i) => q.choices[i]);
    const answer = order.indexOf(q.answer);
    return { ...q, choices, answer };
  });
}

export function gradeByCategory(questions, answers) {
  const buckets = {};
  questions.forEach((q, i) => {
    const cat = q.category || "Other";
    buckets[cat] = buckets[cat] || { correct: 0, total: 0 };
    buckets[cat].total += 1;
    if (answers[i] === q.answer) buckets[cat].correct += 1;
  });
  return buckets;
}
