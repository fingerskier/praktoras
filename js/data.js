// Loads the content registry and individual study modules.
// Content lives in /content as JSON so new states are drop-in: add a file
// and register it in content/index.json — no code changes required.

const CONTENT_BASE = new URL("../content/", import.meta.url);

const cache = new Map();

async function fetchJson(name) {
  const url = new URL(name, CONTENT_BASE);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to load ${name} (${res.status})`);
  return res.json();
}

export async function loadRegistry() {
  if (cache.has("__registry__")) return cache.get("__registry__");
  const registry = await fetchJson("index.json");
  cache.set("__registry__", registry);
  return registry;
}

export async function loadModule(id) {
  if (cache.has(id)) return cache.get(id);
  const registry = await loadRegistry();
  const entry = registry.modules.find((m) => m.id === id);
  if (!entry) throw new Error(`Unknown module: ${id}`);
  const mod = await fetchJson(entry.file);
  cache.set(id, mod);
  return mod;
}

// Load several modules at once, preserving registry order.
export async function loadModules(ids) {
  return Promise.all(ids.map(loadModule));
}

// Flatten every question across the given modules, tagging each with its
// source module and topic so results can be reported by section.
export function collectQuestions(modules) {
  const out = [];
  for (const mod of modules) {
    for (const topic of mod.topics) {
      for (const q of topic.questions) {
        out.push({
          ...q,
          moduleId: mod.id,
          moduleName: mod.name,
          topicId: topic.id,
          topicTitle: topic.title,
          category: topic.category,
        });
      }
    }
  }
  return out;
}

export function findTopic(mod, topicId) {
  return mod.topics.find((t) => t.id === topicId);
}
