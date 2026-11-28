/**
 * Файл спецификации задачи: разбор критериев AC, кейсов TC, записей решения DR, фактов F и узлов
 * каркаса N, проверка связи «у критерия есть кейс», «узел опирается на факт реестра» и полноты
 * записи, трассировка «кейс -> тест» и факт-чек документа, правка frontmatter при заморозке тестов
 * после red. Без ФС: на вход и на выход - текст, файлы читает переданная функция. Формат -
 * skills/volna-flow/references/spec-red.md, trace.md, decisions.md и doc-flow.md.
 */
import { parseFrontmatter, frozenEntries } from "../hooks/lib/volna-state.mjs";

export const PRIORITIES = ["must", "should"];
export const LEVELS = ["unit", "integration", "stand"];
// Темы проверки постановки (references/spec-red.md, раздел «Файл спецификации»)
export const TOPICS = ["отказ зависимости", "повтор", "пустой вход", "объём", "конкурентность",
  "перезапуск", "старые данные", "откат", "потребители"];

const SEP = /\s+[·|]\s+/;

/** Раздел по заголовку второго уровня: критерии, кейсы, проверка постановки, разморозка. */
function sectionKind(title) {
  const t = title.trim().toLowerCase();
  if (t.startsWith("критерии")) return "criteria";
  if (t.startsWith("кейсы")) return "cases";
  if (t.startsWith("проверка постановки")) return "topics";
  if (t.startsWith("разморозка")) return "thaw";
  if (t.startsWith("решения")) return "decisions";
  if (t.startsWith("факты")) return "facts";
  if (t.startsWith("каркас")) return "skeleton";
  return "other";
}

// Ключи записи решения и поле результата (references/decisions.md)
export const DECISION_KEYS = { context: "context", options: "options", decision: "decision",
  consequences: "consequences", "not-again": "notAgain" };

/** ё и е - одна тема: «объём» пишут и так, и так. */
function normTopic(s) {
  return String(s).trim().toLowerCase().replace(/ё/g, "е").replace(/\s+/g, " ");
}

/** Значение без обрамления: `обратные кавычки`, «ёлочки» или "кавычки" вокруг всего значения. */
function unwrap(s) {
  const t = String(s).trim();
  const m = /^`(.*)`$/.exec(t) || /^«(.*)»$/.exec(t) || /^"(.*)"$/.exec(t);
  return (m ? m[1] : t).trim();
}

/** Разбор текста спецификации; строки, похожие на критерий или кейс, но не разобранные, - в malformed. */
export function parseSpec(text) {
  const src = String(text || "").replace(/\r\n/g, "\n");
  const fm = parseFrontmatter(src);
  const body = src.replace(/^---\n[\s\S]*?\n---\n?/, "");
  const criteria = [];
  const cases = [];
  const topics = new Map();
  const malformed = [];
  const decisions = [];
  const settled = [];
  const facts = [];
  const nodes = [];
  let kind = "other";
  let current = null;
  let sawTopics = false;
  let sawFacts = false;
  let sawSkeleton = false;
  for (const line of body.split("\n")) {
    const h = /^##[ \t]+(.+)$/.exec(line);
    if (h) {
      kind = sectionKind(h[1]);
      // Факты и каркас разбираются только у задачи-документа: у прочих такой заголовок - свободный текст
      if ((kind === "facts" || kind === "skeleton") && !String(fm.doc || "").trim()) kind = "other";
      if (kind === "topics") sawTopics = true;
      if (kind === "facts") sawFacts = true;
      if (kind === "skeleton") sawSkeleton = true;
      current = null;
      continue;
    }
    if (kind === "facts") {
      const m = /^-\s+(F-\S+)\s+[·|]\s+(.+)$/.exec(line);
      if (m) { current = { id: m[1], text: m[2].trim(), source: null }; facts.push(current); continue; }
      const src = /^\s+(?:-\s+)?source\s*:\s*(.*)$/i.exec(line);
      if (src && current) {
        const raw = src[1].trim().replace(/\s+[·|]\s*$/, "");
        const m2 = /^(.*?)\s+[·|]\s+(.*)$/.exec(raw);
        current.source = { place: unwrap(m2 ? m2[1] : raw), quote: m2 ? unwrap(m2[2]) : "" };
        continue;
      }
      if (/^-\s+\S/.test(line)) { malformed.push(line.trim()); current = null; }
      continue;
    }
    if (kind === "skeleton") {
      const m = /^-\s+(N-\S+)\s+[·|]\s+(.+)$/.exec(line);
      if (m) { current = { id: m[1], title: m[2].trim(), thesis: "", facts: null }; nodes.push(current); continue; }
      const th = /^\s+(?:-\s+)?thesis\s*:\s*(.*)$/i.exec(line);
      if (th && current) { current.thesis = th[1].trim(); continue; }
      const fl = /^\s+(?:-\s+)?facts\s*:\s*(.*)$/i.exec(line);
      if (fl && current) {
        const v = fl[1].trim();
        current.facts = /^нет$/i.test(v) ? [] : v.split(/\s*,\s*/).filter(Boolean);
        if (!v) current.facts = null;
        continue;
      }
      if (/^-\s+\S/.test(line)) { malformed.push(line.trim()); current = null; }
      continue;
    }
    if (kind === "criteria") {
      const m = /^-\s+(AC-\S+)\s+[·|]\s+(.+)$/.exec(line);
      if (m) criteria.push({ id: m[1], text: m[2].trim() });
      else if (/^-\s+\S/.test(line)) malformed.push(line.trim());
    } else if (kind === "cases") {
      const m = /^-\s+(TC-\S+)\s+[·|]\s+(.+)$/.exec(line);
      if (m) {
        const parts = m[2].split(SEP).map((p) => p.trim());
        const from = /^from\s+(.+)$/i.exec(parts[0] || "");
        current = {
          id: m[1],
          from: from ? from[1].split(/\s*,\s*/).filter(Boolean) : [],
          priority: (parts[1] || "").toLowerCase(),
          level: (parts[2] || "").toLowerCase(),
          given: "", when: "", then: "",
          tests: [], afterCode: null,
        };
        cases.push(current);
        continue;
      }
      const step = /^\s+(?:-\s+)?(given|when|then)\s*:\s*(.*)$/i.exec(line);
      if (step && current) { current[step[1].toLowerCase()] = step[2].trim(); continue; }
      const link = /^\s+(?:-\s+)?test\s*:\s*(.*)$/i.exec(line);
      if (link && current) {
        const m2 = /^(.*?)\s+[·|]\s+(.*)$/.exec(link[1].trim());
        const path = (m2 ? m2[1] : link[1]).trim().replace(/\\/g, "/").replace(/^\.\//, "");
        current.tests.push({ path, name: m2 ? m2[2].trim() : "" });
        continue;
      }
      const after = /^\s+(?:-\s+)?after-code\s*:\s*(\S*)\s*(.*)$/i.exec(line);
      if (after && current) { current.afterCode = { kind: after[1].toLowerCase(), text: after[2].trim() }; continue; }
      if (/^-\s+\S/.test(line)) { malformed.push(line.trim()); current = null; }
    } else if (kind === "decisions") {
      const m = /^-\s+(DR-\S+)\s+[·|]\s+(.+)$/.exec(line);
      if (m) {
        current = { id: m[1], title: m[2].trim(), context: "", options: "", decision: "", consequences: "", notAgain: "" };
        decisions.push(current);
        continue;
      }
      const s = /^-\s+settled\s*:\s*(.*)$/i.exec(line);
      if (s) { settled.push({ text: s[1].trim(), line: line.trim() }); current = null; continue; }
      const field = /^\s+(?:-\s+)?(context|options|decision|consequences|not-again)\s*:\s*(.*)$/i.exec(line);
      if (field && current) { current[DECISION_KEYS[field[1].toLowerCase()]] = field[2].trim(); continue; }
      if (/^-\s+\S/.test(line)) { malformed.push(line.trim()); current = null; }
    } else if (kind === "topics") {
      const row = /^\|([^|]+)\|([^|]*)\|/.exec(line);
      if (!row || /^[-\s:]+$/.test(row[1]) || normTopic(row[1]) === "тема") continue;
      if (row[2].trim()) topics.set(normTopic(row[1]), row[2].trim());
    }
  }
  return { fm, criteria, cases, topics, sawTopics, malformed, decisions, settled, facts, nodes, sawFacts, sawSkeleton };
}

/** Номер в id «AC-<задача>.k»: задача и k; не разобралось - null. */
function splitId(id) {
  const m = /^(AC|TC|DR|F|N)-(.+)\.(\d+)$/.exec(id);
  return m ? { kind: m[1], task: m[2], k: Number(m[3]) } : null;
}

/**
 * Находки проверки: {level: "error"|"warn", code, msg}. Ошибки - нарушение связи и структуры,
 * предупреждение - неразобранная тема постановки.
 */
export function checkSpec(spec, taskId) {
  const out = [];
  const error = (code, msg) => out.push({ level: "error", code, msg });
  const task = String(taskId || spec.fm.task || "").trim();

  if (!spec.criteria.length) error("S006", "в спецификации нет критериев (раздел «Критерии», строки «- AC-<задача>.k · текст»)");
  for (const line of spec.malformed) error("S005", `строка не разобрана: ${line}`);

  const seen = new Set();
  const decisions = spec.decisions || [];
  const facts = spec.facts || [];
  const nodes = spec.nodes || [];
  for (const item of [...spec.criteria, ...spec.cases, ...decisions, ...facts, ...nodes]) {
    const parsed = splitId(item.id);
    if (!parsed) error("S005", `id ${item.id}: ожидается ${item.id.split("-")[0]}-${task}.<номер>`);
    else if (parsed.task !== task) error("S005", `id ${item.id}: чужая задача, ожидается ${parsed.kind}-${task}.${parsed.k}`);
    if (seen.has(item.id)) error("S004", `id ${item.id} повторяется`);
    seen.add(item.id);
  }

  const acIds = new Set(spec.criteria.map((c) => c.id));
  const covered = new Set();
  for (const tc of spec.cases) {
    if (!tc.from.length) error("S005", `кейс ${tc.id}: нет from - на какой критерий он`);
    for (const ac of tc.from) {
      if (acIds.has(ac)) covered.add(ac);
      else error("S002", `кейс ${tc.id}: from ${ac} - такого критерия нет`);
    }
    if (!PRIORITIES.includes(tc.priority)) error("S005", `кейс ${tc.id}: приоритет «${tc.priority}», ожидается ${PRIORITIES.join("|")}`);
    if (!LEVELS.includes(tc.level)) error("S005", `кейс ${tc.id}: уровень «${tc.level}», ожидается ${LEVELS.join("|")}`);
    const missing = ["given", "when", "then"].filter((k) => !tc[k]);
    if (missing.length) error("S003", `кейс ${tc.id}: нет ${missing.join(", ")}`);
  }
  for (const ac of spec.criteria) {
    if (!covered.has(ac.id)) error("S001", `у критерия ${ac.id} нет кейса`);
  }
  for (const dr of decisions) {
    const missing = Object.keys(DECISION_KEYS).filter((k) => !dr[DECISION_KEYS[k]]);
    if (missing.length) error("S007", `запись решения ${dr.id}: нет ${missing.join(", ")}`);
  }
  for (const s of spec.settled || []) {
    if (!s.text) error("S005", `строка settled без текста: ${s.line || "- settled:"} - ожидается «- settled: <решение> · <почему>»`);
  }

  // Реестр фактов и каркас задачи-документа (references/doc-flow.md)
  if (String(spec.fm.doc || "").trim()) {
    if (!spec.sawFacts) error("S011", `doc: задан, а раздела «Факты» нет - реестр фактов до прозы`);
    if (!spec.sawSkeleton) error("S011", `doc: задан, а раздела «Каркас» нет - узлы с тезисами до прозы`);
    else if (!nodes.length) error("S011", `doc: задан, а в «Каркасе» нет ни одного узла - факт-чеку нечего сверять`);
  }
  for (const f of facts) {
    if (!f.source || !f.source.place) error("S008", `факт ${f.id}: нет строки «source: <место> · <цитата>»`);
    else if (!f.source.quote) error("S008", `факт ${f.id}: в source нет цитаты - «source: ${f.source.place} · <дословная цитата>»`);
  }
  const factIds = new Set(facts.map((f) => f.id));
  const used = new Set();
  for (const n of nodes) {
    const missing = [!n.thesis ? "thesis" : null, n.facts == null ? "facts" : null].filter(Boolean);
    if (missing.length) error("S009", `узел ${n.id}: нет ${missing.join(", ")}${n.facts == null ? " (узел без фактов - «facts: нет»)" : ""}`);
    for (const id of n.facts || []) {
      if (factIds.has(id)) used.add(id);
      else error("S010", `узел ${n.id}: факт ${id} - такого в реестре нет`);
    }
  }
  if (spec.sawSkeleton) {
    for (const f of facts) {
      if (!used.has(f.id)) out.push({ level: "warn", code: "S102", msg: `факт ${f.id} не нужен ни одному узлу каркаса` });
    }
  }

  // Урезанная спецификация уровня tests-first таблицы тем не держит (references/strictness.md)
  const lean = String(spec.fm.strictness || "").trim().toLowerCase() === "tests-first";
  for (const topic of lean ? [] : TOPICS) {
    if (!spec.topics.has(normTopic(topic))) {
      out.push({ level: "warn", code: "S101", msg: `тема постановки «${topic}» не разобрана: id кейса или «не применимо: причина»` });
    }
  }
  return out;
}

// Виды подтверждения теста, написанного после кода (references/trace.md)
export const AFTER_CODE = ["mutation", "reason"];
// Уровни, у must-кейса которых обязателен тест; stand закрывает visual
const TRACED_LEVELS = ["unit", "integration"];

/**
 * Находки трассировки «кейс -> тест»: находки check плюс T-коды. frozen - [{path}] из спецификации,
 * readFile(путь от корня) - текст файла или null.
 */
export function traceSpec(spec, taskId, { frozen = [], readFile = () => null } = {}) {
  const out = checkSpec(spec, taskId);
  const error = (code, msg) => out.push({ level: "error", code, msg });
  const frozenSet = new Set(frozen.map((e) => String(e.path).toLowerCase()));
  const cache = new Map();
  const read = (p) => {
    if (!cache.has(p)) {
      let text = null;
      try { text = readFile(p); } catch { text = null; }
      cache.set(p, text == null ? null : String(text));
    }
    return cache.get(p);
  };
  for (const tc of spec.cases) {
    const tests = tc.tests || [];
    if (!tests.length) {
      if (tc.priority === "must" && TRACED_LEVELS.includes(tc.level)) {
        error("T001", `кейс ${tc.id}: нет теста - строка «test: <путь> · <имя проверки>»`);
      } else if (tc.priority === "should" && TRACED_LEVELS.includes(tc.level)) {
        out.push({ level: "warn", code: "T101", msg: `кейс ${tc.id} (should): теста нет` });
      }
      continue;
    }
    for (const t of tests) {
      const text = t.path ? read(t.path) : null;
      if (text == null) { error("T002", `кейс ${tc.id}: файла ${t.path || "(путь пуст)"} нет`); continue; }
      if (!t.name) error("T003", `кейс ${tc.id}: в строке test: ${t.path} нет имени проверки`);
      else if (!text.includes(t.name)) error("T003", `кейс ${tc.id}: в ${t.path} нет проверки «${t.name}»`);
    }
    if (tc.afterCode) {
      if (!AFTER_CODE.includes(tc.afterCode.kind) || !tc.afterCode.text) {
        error("T005", `кейс ${tc.id}: after-code ожидается «mutation <что сломано> -> red» или «reason <почему>»`);
      }
    } else if (tc.priority === "must" && TRACED_LEVELS.includes(tc.level) && !tests.some((t) => frozenSet.has(t.path.toLowerCase()))) {
      error("T004", `кейс ${tc.id}: тест после кода (файл не заморожен на red) - нужна строка after-code: mutation или reason`);
    }
  }
  factCheck(spec, taskId, read, out);
  return out;
}

/** Абсолютный путь: диск Windows или корень POSIX. */
export function isAbsolutePlace(p) {
  return /^[A-Za-z]:[\\/]/.test(p) || /^[\\/]/.test(p);
}

const squash = (s) => String(s).replace(/\s+/g, " ").trim();
const escapeRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Факт-чек задачи-документа: источники фактов и документ против каркаса (references/doc-flow.md). */
function factCheck(spec, taskId, read, out) {
  const error = (code, msg) => out.push({ level: "error", code, msg });
  const warn = (code, msg) => out.push({ level: "warn", code, msg });
  const task = String(taskId || spec.fm.task || "").trim();
  for (const f of spec.facts || []) {
    if (!f.source || !f.source.place || !f.source.quote) continue;
    const place = f.source.place;
    if (/^[a-z][a-z0-9+.-]+:\/\//i.test(place)) { warn("T102", `факт ${f.id}: источник не сверен - ссылка ${place}`); continue; }
    const path = place.replace(/#.*$/, "").replace(/:\d+(?:-\d+)?$/, "").replace(/\\/g, "/").replace(/^\.\//, "");
    // Сетевой путь не читается: чтение в гейте может повиснуть до таймаута hook
    if (path.startsWith("//")) { warn("T102", `факт ${f.id}: источник не сверен - сетевой путь ${path}`); continue; }
    const text = read(path);
    if (text == null) {
      if (isAbsolutePlace(path)) warn("T102", `факт ${f.id}: источник не сверен - ${path} не читается`);
      else error("T010", `факт ${f.id}: файла источника ${path} нет`);
      continue;
    }
    if (!squash(text).includes(squash(f.source.quote))) error("T010", `факт ${f.id}: цитаты нет в ${path}`);
  }

  const docPath = String(spec.fm.doc || "").trim().replace(/\\/g, "/").replace(/^\.\//, "");
  if (!docPath) return;
  const doc = read(docPath);
  if (doc == null) { error("T006", `документа ${docPath} нет`); return; }
  const known = new Set([...(spec.facts || []), ...(spec.nodes || [])].map((x) => x.id));
  const marks = [];
  for (const m of doc.matchAll(new RegExp(`\\b([FN])-${escapeRe(task)}\\.(\\d+)(?!\\d)`, "g"))) {
    marks.push({ id: m[0], kind: m[1], at: m.index });
  }
  const unknown = [...new Set(marks.filter((m) => !known.has(m.id)).map((m) => m.id))];
  for (const id of unknown) error("T008", `документ называет ${id} - в спецификации такого нет`);
  const nodeMarks = marks.filter((m) => m.kind === "N" && known.has(m.id));
  for (const n of spec.nodes || []) {
    const start = nodeMarks.find((m) => m.id === n.id);
    if (!start) { error("T007", `узла ${n.id} нет в документе - метка <!-- ${n.id} --> в начале раздела`); continue; }
    const next = nodeMarks.find((m) => m.at > start.at && m.id !== n.id);
    const section = doc.slice(start.at, next ? next.at : doc.length);
    for (const id of n.facts || []) {
      if (!new RegExp(`\\b${escapeRe(id)}(?!\\d)`).test(section)) error("T009", `узел ${n.id}: факт ${id} не назван в разделе узла (раздел - от id узла до id другого узла; ссылка на узел по id его режет)`);
    }
  }
}

/** Заготовка спецификации задачи (`volna-spec init`); testsFirst - урезанная, без тем и решений. */
export function specSkeleton(taskId, { doc = "", testsFirst = false } = {}) {
  if (testsFirst) {
    return `---
task: ${taskId}
strictness: tests-first
red:
frozen:
---

# ${taskId} - спецификация

## Критерии

- AC-${taskId}.1 · проверяемое утверждение о поведении

## Кейсы

- TC-${taskId}.1 · from AC-${taskId}.1 · must · unit
  given: исходное состояние
  when: действие
  then: наблюдаемый результат

## Разморозка
`;
  }
  const rows = TOPICS.map((t) => `| ${t} | |`).join("\n");
  const docLine = doc ? `doc: ${doc}\n` : "";
  // Реестр фактов и каркас задачи-документа (references/doc-flow.md)
  const docSections = doc ? `## Факты

- F-${taskId}.1 · утверждение одной строкой
  source: путь#заголовок · дословная цитата из источника

## Каркас

- N-${taskId}.1 · заголовок узла
  thesis: что узел утверждает - одной фразой
  facts: F-${taskId}.1

` : "";
  return `---
task: ${taskId}
${docLine}red:
frozen:
---

# ${taskId} - спецификация

## Критерии

- AC-${taskId}.1 · проверяемое утверждение о поведении

## Кейсы

- TC-${taskId}.1 · from AC-${taskId}.1 · must · unit
  given: исходное состояние
  when: действие
  then: наблюдаемый результат

## Проверка постановки

| тема | кейс или причина |
|---|---|
${rows}

## Решения

- DR-${taskId}.1 · что решается
  context: что известно и чем ограничено
  options: А - ...; Б - ...
  decision: выбранный вариант и почему
  consequences: что из выбора следует
  not-again: какие замечания ревью не должно сообщать снова
- settled: мелкое решение · почему

${docSections}## Разморозка
`;
}

/** Замороженные файлы из текста спецификации: [{path, sha}]. */
export function specFrozen(text) {
  return frozenEntries(parseFrontmatter(String(text || "")).frozen);
}

/**
 * Текст с новыми red и frozen во frontmatter; остальные ключи и тело не трогаются.
 * Метка red ставится один раз: повторная заморозка её не сдвигает.
 */
export function withFrozen(text, entries, stamp) {
  const src = String(text || "").replace(/\r\n/g, "\n");
  const m = /^---\n([\s\S]*?)\n---/.exec(src);
  const items = entries.map((e) => `  - "${e.path} ${e.sha}"`);
  if (!m) return `---\nred: ${stamp}\nfrozen:\n${items.join("\n")}\n---\n\n${src}`;
  const red = String(parseFrontmatter(src).red || "").trim() || stamp;
  const lines = m[1].split("\n");
  const out = [];
  let skipping = false;
  let hasRed = false;
  let hasFrozen = false;
  for (const line of lines) {
    if (skipping) {
      if (/^\s*-\s/.test(line)) continue;
      skipping = false;
    }
    if (/^red:/.test(line)) { out.push(`red: ${red}`); hasRed = true; continue; }
    if (/^frozen:/.test(line)) { out.push("frozen:", ...items); hasFrozen = true; skipping = true; continue; }
    out.push(line);
  }
  if (!hasRed) out.push(`red: ${red}`);
  if (!hasFrozen) out.push("frozen:", ...items);
  return `---\n${out.join("\n")}\n---${src.slice(m[0].length)}`;
}

/** Строка в раздел «Разморозка»: в его конец, раздела нет - он заводится в конце файла. */
export function withThawLine(text, line) {
  const src = String(text || "").replace(/\r\n/g, "\n");
  const h = /^##[ \t]+Разморозка[^\n]*$/m.exec(src);
  if (!h) return `${src.replace(/\n*$/, "")}\n\n## Разморозка\n\n${line}\n`;
  const start = h.index + h[0].length;
  const rest = src.slice(start);
  const next = rest.search(/^##[ \t]/m);
  const end = next < 0 ? src.length : start + next;
  const section = src.slice(start, end).replace(/\n*$/, "");
  const tail = src.slice(end);
  return `${src.slice(0, start)}${section}\n${line}\n${tail ? `\n${tail}` : ""}`;
}
