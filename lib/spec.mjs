/**
 * Файл спецификации задачи: разбор критериев AC, кейсов TC и записей решения DR, проверка связи
 * «у критерия есть кейс» и полноты записи, трассировка «кейс -> тест», правка frontmatter при
 * заморозке тестов после red. Без ФС: на вход и на выход - текст, файлы тестов читает переданная
 * функция. Формат - skills/volna-flow/references/spec-red.md, trace.md и decisions.md.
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
  return "other";
}

// Ключи записи решения и поле результата (references/decisions.md)
export const DECISION_KEYS = { context: "context", options: "options", decision: "decision",
  consequences: "consequences", "not-again": "notAgain" };

/** ё и е - одна тема: «объём» пишут и так, и так. */
function normTopic(s) {
  return String(s).trim().toLowerCase().replace(/ё/g, "е").replace(/\s+/g, " ");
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
  let kind = "other";
  let current = null;
  let sawTopics = false;
  for (const line of body.split("\n")) {
    const h = /^##[ \t]+(.+)$/.exec(line);
    if (h) {
      kind = sectionKind(h[1]);
      if (kind === "topics") sawTopics = true;
      current = null;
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
  return { fm, criteria, cases, topics, sawTopics, malformed, decisions, settled };
}

/** Номер в id «AC-<задача>.k»: задача и k; не разобралось - null. */
function splitId(id) {
  const m = /^(AC|TC|DR)-(.+)\.(\d+)$/.exec(id);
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
  for (const item of [...spec.criteria, ...spec.cases, ...decisions]) {
    const parsed = splitId(item.id);
    if (!parsed) error("S005", `id ${item.id}: ожидается ${item.id.slice(0, 2)}-${task}.<номер>`);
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

  for (const topic of TOPICS) {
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
  return out;
}

/** Заготовка спецификации задачи (`volna-spec init`). */
export function specSkeleton(taskId) {
  const rows = TOPICS.map((t) => `| ${t} | |`).join("\n");
  return `---
task: ${taskId}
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

## Разморозка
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
