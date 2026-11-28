/**
 * Файл спецификации задачи: разбор критериев AC и кейсов TC, проверка связи «у критерия есть кейс»,
 * правка frontmatter при заморозке тестов после red. Без ФС: на вход и на выход - текст.
 * Формат - skills/volna-flow/references/spec-red.md.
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
  return "other";
}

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
        };
        cases.push(current);
        continue;
      }
      const step = /^\s+(?:-\s+)?(given|when|then)\s*:\s*(.*)$/i.exec(line);
      if (step && current) { current[step[1].toLowerCase()] = step[2].trim(); continue; }
      if (/^-\s+\S/.test(line)) { malformed.push(line.trim()); current = null; }
    } else if (kind === "topics") {
      const row = /^\|([^|]+)\|([^|]*)\|/.exec(line);
      if (!row || /^[-\s:]+$/.test(row[1]) || normTopic(row[1]) === "тема") continue;
      if (row[2].trim()) topics.set(normTopic(row[1]), row[2].trim());
    }
  }
  return { fm, criteria, cases, topics, sawTopics, malformed };
}

/** Номер в id «AC-<задача>.k»: задача и k; не разобралось - null. */
function splitId(id) {
  const m = /^(AC|TC)-(.+)\.(\d+)$/.exec(id);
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
  for (const item of [...spec.criteria, ...spec.cases]) {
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

  for (const topic of TOPICS) {
    if (!spec.topics.has(normTopic(topic))) {
      out.push({ level: "warn", code: "S101", msg: `тема постановки «${topic}» не разобрана: id кейса или «не применимо: причина»` });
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
