/**
 * Ядро вики выводов: чтение соглашений, разбор записей, сборка указателей, структурные проверки
 * и сверка якорей с источниками. Без обращений к сети и без внешних зависимостей.
 *
 * Единица хранения - вывод, а не страница про сущность. В разделах с малой плотностью запись
 * лежит отдельным файлом, в плотных (эталонных) - секцией `##` внутри файла подтемы. Оба вида
 * разбираются одинаково: см. readRecords.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { enclosingSymbol, findSymbol, languageOf } from "./wiki-symbol.mjs";

/** Значения по умолчанию, если в корне вики нет SCHEMA.md. */
export const DEFAULTS = {
  root: ".volna/wiki",
  sections: { reference: { code: true }, project: { code: false }, process: { code: false }, volna: { code: false } },
  types: ["гейт", "magic-число", "направление", "особый случай", "порядок", "побочный эффект",
    "ограничение", "термин", "договорённость", "конфликт", "расхождение", "постмортем"],
  // Набор должен совпадать со skills/volna-flow/stages, иначе линт бракует записи с законными
  // этапами: на живом корпусе так отвалились `plan`, `advocate` и `close` - 121 ложная ошибка.
  // Порядок значим: по нему сортируются колонка «Этапы» и шарды указателя (`lib/wiki-index.mjs`)
  stages: ["intake", "analyze", "spec", "plan", "implement", "advocate", "fixtures",
    "unit-tests", "visual", "capture", "deliver", "close", "cleanup"],
  limits: { record_lines: 20, record_lines_hard: 40, record_min_lines: 4, file_lines: 200,
    file_lines_hard: 400, index_file_lines: 300, index_file_bytes: 8000, quote_min_chars: 15,
    stale_days: 365 },
  reference_roots: [],
  checks: { exec_enabled: false },
};

const utf8Strict = new TextDecoder("utf-8", { fatal: true });
const cp1251 = new TextDecoder("windows-1251");

/**
 * Декодирование исходника с определением кодировки ПОФАЙЛОВО. Единой кодировки у эталона может
 * не быть: в одном корпусе встречаются utf-8 с BOM и cp1251, причём в главном файле - первая.
 * Кодировка как константа конфигурации даёт мохнатый текст на самом важном файле.
 */
export function decodeSource(buf) {
  // UTF-16 узнаётся только по BOM: без него байты неотличимы от однобайтовой кодировки
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) return new TextDecoder("utf-16le").decode(buf.subarray(2));
  if (buf.length >= 2 && buf[0] === 0xfe && buf[1] === 0xff) return new TextDecoder("utf-16be").decode(buf.subarray(2));
  try {
    const s = utf8Strict.decode(buf);
    return s.charCodeAt(0) === 0xfeff ? s.slice(1) : s;
  } catch {
    return cp1251.decode(buf);
  }
}

/**
 * Разбор ограниченного подмножества YAML: вложенные отображения по отступам, списки через дефис,
 * встроенные `{a: b}` и `[a, b]`, скаляры. Полного YAML тут не нужно, а зависимостей нет.
 */
export function parseYamlSubset(text) {
  const lines = text.split(/\r?\n/).filter((l) => l.trim() && !/^\s*#/.test(l));
  let i = 0;
  const scalar = (raw) => {
    const v = raw.trim().replace(/\s+#.*$/, "");
    if (v === "") return "";
    if (v === "true") return true;
    if (v === "false") return false;
    if (v === "null") return null;
    if (/^-?\d+$/.test(v)) return Number(v);
    if (/^-?\d*\.\d+$/.test(v)) return Number(v);
    if (/^\[.*\]$/.test(v)) return v.slice(1, -1).split(",").map((s) => scalar(s)).filter((s) => s !== "");
    if (/^\{.*\}$/.test(v)) {
      const out = {};
      for (const pair of v.slice(1, -1).split(",")) {
        const at = pair.indexOf(":");
        if (at > 0) out[pair.slice(0, at).trim()] = scalar(pair.slice(at + 1));
      }
      return out;
    }
    return v.replace(/^["']|["']$/g, "");
  };
  const indentOf = (l) => l.match(/^\s*/)[0].length;
  const parseBlock = (indent) => {
    const isList = i < lines.length && indentOf(lines[i]) === indent && /^\s*-\s/.test(lines[i]);
    const out = isList ? [] : {};
    while (i < lines.length) {
      const line = lines[i];
      const ind = indentOf(line);
      if (ind < indent) break;
      if (ind > indent) { i++; continue; }
      if (/^\s*-\s/.test(line)) {
        const rest = line.replace(/^\s*-\s*/, "");
        if (rest.includes(":") && !/^[[{]/.test(rest)) {
          const at = rest.indexOf(":");
          const item = { [rest.slice(0, at).trim()]: scalar(rest.slice(at + 1)) };
          i++;
          // остальные ключи элемента - строки глубже дефиса (форма шаблона volna-wiki init)
          while (i < lines.length && indentOf(lines[i]) > ind && !/^\s*-\s/.test(lines[i])) {
            const l = lines[i].trim();
            const c = l.indexOf(":");
            if (c > 0) item[l.slice(0, c).trim()] = scalar(l.slice(c + 1));
            i++;
          }
          out.push(item);
        } else { i++; out.push(scalar(rest)); }
        continue;
      }
      const at = line.indexOf(":");
      if (at < 0) { i++; continue; }
      const key = line.slice(0, at).trim();
      const rest = line.slice(at + 1).trim();
      i++;
      if (rest === "") out[key] = parseBlock(indentOf(lines[i] ?? "") > indent ? indentOf(lines[i]) : indent + 2);
      else out[key] = scalar(rest);
    }
    return out;
  };
  return parseBlock(indentOf(lines[0] ?? ""));
}

/** Слияние соглашений проекта с умолчаниями: отсутствие SCHEMA.md - не ошибка. */
export function loadSchema(root, deps = {}) {
  const read = deps.readFile ?? ((p) => readFileSync(p, "utf8"));
  let raw = "";
  try { raw = read(join(root, "SCHEMA.md")); } catch { return structuredClone(DEFAULTS); }
  const block = /```ya?ml\s*\n([\s\S]*?)```/.exec(raw);
  if (!block) return structuredClone(DEFAULTS);
  const parsed = parseYamlSubset(block[1]);
  const merged = structuredClone(DEFAULTS);
  for (const [k, v] of Object.entries(parsed)) {
    merged[k] = v && typeof v === "object" && !Array.isArray(v) && merged[k] && !Array.isArray(merged[k])
      ? { ...merged[k], ...v } : v;
  }
  return merged;
}

/**
 * Якорь секции: строчные буквы, пробелы в дефисы, пунктуация отброшена. Совпадает с тем, как
 * ссылку разрешает просмотрщик markdown, поэтому связи вида `[[подтема#заголовок]]` рабочие.
 */
export function slug(heading) {
  return heading.toLowerCase()
    .replace(/[«»"'`(),.:;!?]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

/**
 * Значение поля записи. Поля идут одной строкой через разделитель, поэтому значение обрывается
 * на нём: иначе в «предмет» попадает весь хвост строки вместе с типом и этапами.
 */
export function field(text, name) {
  const m = new RegExp(`\\*\\*${name}:\\*\\*\\s*([^\\n·]*)`).exec(text);
  return m ? m[1].trim() : undefined;
}

/** Вопрос записи-ответа: поле с начала строки, до её конца вместе с " · " (references/answers.md). */
export function questionOf(text) {
  const m = /^\*\*вопрос:\*\*[ \t]*([^\r\n]*)/m.exec(text);
  return m && m[1].trim() ? m[1].trim() : undefined;
}

/**
 * Значение поля целиком, включая продолжение на следующих строках. Нужно там, где значение
 * длинное: обоснование разрешения, адрес эскалации, сам вывод. Однострочное чтение обрывало их
 * на первой строке и, например, не видело адреса документа, стоявшего в конце абзаца.
 */
export function fieldLong(text, name) {
  const start = new RegExp(`\\*\\*${name}:\\*\\*[ \\t]*`, "m").exec(text);
  if (!start) return undefined;
  const rest = text.slice(start.index + start[0].length);
  const stop = /\n\s*\n\s*\*\*[^*]+:\*\*|\n\s*\n\s*##\s|\n\s*\n\s*- `/.exec(rest);
  return (stop ? rest.slice(0, stop.index) : rest).trim();
}

/**
 * Локаторы блока источников: `путь:строка` и дословная цитата через тире.
 *
 * Разделитель и обрамление цитаты принимаются в обеих формах намеренно. Прежний разбор требовал
 * длинного тире и цитаты в обратных кавычках, а конвенция проектов требует ASCII-пунктуации -
 * человек, следующий правилам проекта, писал локатор, которого инструмент не видел (наблюдалось:
 * 108 локаторов с номером строки, распознано 0). Цитата в «кавычках» вдобавок теряла номер
 * строки, и `verify` пропускал её как якорь без строки. Пояснение после цитаты тоже законно
 * («... - `git add -A` перед коммитом»): цитата берётся жадно до последней кавычки, поэтому
 * вложенные «кавычки» её не обрывают, а остаток строки в якорь не входит.
 */
export function parseAnchors(text) {
  const out = [];
  // Форма места - номер строки (`путь:12`) или символ и заголовок (`путь#Класс.Метод`)
  // Символ - хвост после `#` без `/`: каталог с `#` в пути символом не становится
  for (const m of String(text || "").matchAll(/^- `([^`]+?)(?::(\d+)|#([^`/#]+))?`\s*[—–-]\s*(?:`(.+)`|«(.+)»)[^`«»]*$/gm)) {
    out.push({ path: m[1], line: m[2] ? Number(m[2]) : null, symbol: m[3] ?? null, quote: m[4] ?? m[5] });
  }
  return out;
}

/** Локатор в той форме, в какой он стоит в записи: `путь:строка`, `путь#Символ` или `путь`. */
export function locatorOf(a) {
  return a.line != null ? `${a.path}:${a.line}` : a.symbol != null ? `${a.path}#${a.symbol}` : a.path;
}

/**
 * Строки, похожие на локатор (путь с номером строки в обратных кавычках), которые разбор не
 * признал. Молчание тут дороже шума: неразобранная строка не попадает в сверку вовсе, и дрейф
 * якоря копится незамеченным, пока кто-нибудь не сверит цитаты руками.
 */
export function unparsedLocators(text) {
  const out = [];
  for (const line of String(text || "").split(/\r?\n/)) {
    if (!/^- `[^`]+(?::\d+|#[^`/#]+)`/.test(line)) continue;
    if (parseAnchors(line).length) continue;
    out.push(line.trim());
  }
  return out;
}

/** Файл указателя: собирается инструментом и записью не является ни в одной раскладке. */
export function isIndexFile(name) {
  return name === "INDEX.md" || name.startsWith("INDEX-");
}

function walkFiles(dir, acc = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== "indexes") walkFiles(p, acc); }
    else if (e.name.endsWith(".md") && !isIndexFile(e.name) && e.name !== "SCHEMA.md") acc.push(p);
  }
  return acc;
}

/**
 * Логический путь записи внутри раздела - то, по чему строится дерево указателей. Раскладок две,
 * и обе законны: узлы каталогами (`reference/ui/tabs/gates.md`) и плоская, где путь узла живёт
 * в имени файла через дефис (`reference/ui-tabs-gates.md`). Плоская нужна затем, чтобы указатель
 * ссылался на запись одним именем, а не четырьмя `../` - на длинном корпусе это и есть основной
 * вес указателя. Имя разбирается по реестру `topics`, жадно слева: узлом считается только
 * объявленная тема, остаток - имя документа. Поэтому тема с дефисом внутри (`down-view`) не
 * распадается на два уровня, а незнакомое слово не выдаёт себя за узел.
 *
 * Жадности мало: имя документа само может начинаться с темы («visual-compare/front-render-stand»
 * читается как узел `visual-compare/front`). Поэтому глубину узлов раздел объявляет сам -
 * `sections: {process: {depth: 1}}`, - и дальше разбор не идёт.
 */
export function nodeOf(rel, topics = {}, depth = Infinity) {
  const parts = rel.split("/");
  const dirs = parts.slice(1, -1);
  const base = parts[parts.length - 1].replace(/\.md$/, "");
  const known = Object.keys(topics).sort((a, b) => b.length - a.length);
  const fromName = [];
  let rest = base;
  while (dirs.length + fromName.length < depth) {
    const hit = known.find((t) => rest === t || rest.startsWith(`${t}-`));
    // Остатка нет - это имя документа, совпавшее с темой, а не ещё один уровень
    if (!hit || rest === hit) break;
    fromName.push(hit);
    rest = rest.slice(hit.length + 1);
  }
  return [...dirs, ...fromName];
}

/** Логический путь записи с учётом соглашений раздела: глубина узлов и реестр тем. */
export function nodeOfRel(rel, schema = DEFAULTS) {
  const section = rel.split("/")[0];
  const declared = schema?.sections?.[section]?.depth;
  return nodeOf(rel, schema?.topics ?? {}, typeof declared === "number" ? declared : Infinity);
}

/**
 * Все записи корпуса. Файл с секциями `##`, несущими поле типа, даёт запись на секцию; иначе
 * запись - сам файл. Так один разбор обслуживает обе раскладки, а раздел про них не знает.
 */
export function readRecords(root, deps = {}, schema = DEFAULTS) {
  const read = deps.readFile ?? ((p) => readFileSync(p, "utf8"));
  const list = deps.listFiles ?? (() => walkFiles(root));
  const records = [];
  const files = [];
  for (const path of list()) {
    const rel = relative(root, path).split(sep).join("/");
    const section = rel.split("/")[0];
    const node = nodeOfRel(rel, schema);
    const text = read(path);
    const all = text.split(/\r?\n/);
    files.push({ rel, path, lines: all.length });
    const parts = text.split(/^## /m);
    const sectioned = parts.slice(1).filter((b) => /\*\*тип:\*\*/.test(b));
    // Заголовок файла описывает подтему целиком - указателю он нужен как описание ветки
    const fileTitle = (/^#\s+(.+)$/m.exec(text) ?? [, ""])[1].trim();
    // Шапка файла подтемы несёт общие для всех секций поля: раздел, тема, отметка о сверке
    const header = sectioned.length ? parts[0] : "";
    const bodies = sectioned.length
      ? sectioned.map((b) => ({ heading: b.split("\n")[0].trim(), body: b.slice(b.indexOf("\n") + 1) }))
      : [{ heading: (/^#\s+(.+)$/m.exec(text) ?? [, rel])[1].trim(), body: text }];
    for (const { heading, body } of bodies) {
      records.push({
        rel, path, section, node, fileTitle, heading, anchor: slug(heading), body,
        sectioned: sectioned.length > 0,
        subject: field(body, "предмет") ?? "",
        type: field(body, "тип") ?? "",
        stages: (field(body, "этапы") ?? "").split(/\s*,\s*/).filter(Boolean),
        verified: field(body, "проверено") ?? field(header, "проверено") ?? "",
        lines: body.split(/\r?\n/).filter((l) => l.trim()).length,
        anchors: parseAnchors(body),
        links: [...body.matchAll(/\[\[([^\]]+)\]\]/g)].map((m) => m[1]),
        has: (name) => new RegExp(`\\*\\*${name}:\\*\\*`).test(body),
      });
    }
  }
  return { records, files };
}

/** Разрешение локатора кода в корень эталона по объявленным префиксам. */
export function resolveReferencePath(schema, path) {
  const roots = schema.reference_roots ?? [];
  // корень без префикса подходит любому пути, поэтому он запасной: сначала префиксные
  const hit = roots.find((r) => r.prefix && path.startsWith(r.prefix)) ?? roots.find((r) => !r.prefix);
  if (!hit) return null;
  // Корень без признака считается замороженным: вердикты проектов не меняются молча
  return { root: hit.root, rel: hit.prefix ? path.slice(hit.prefix.length) : path, drift: hit.drift_window ?? 40,
    frozen: hit.frozen !== false };
}

/** Похож ли локатор без строки на путь к файлу, а не на команду или имя в обратных кавычках. */
function pathLike(p) {
  return /\.[A-Za-z0-9]{1,10}$/.test(p) || (/[/\\]/.test(p) && !/\s/.test(p));
}

/**
 * Сверка якоря без номера строки: цитата ищется в теле символа, а без символа - по всему файлу.
 * Цитата стоит на строке, если строка целиком равна ей или цитата не короче порога и входит в неё.
 */
function verifyByQuote(anchor, text, min, live) {
  const lines = text.split(/\r?\n/);
  const q = anchor.quote.trim();
  const all = [];
  lines.forEach((l, k) => { if (l.trim() === q || (q.length >= min && l.includes(q))) all.push(k + 1); });
  if (!all.length) {
    if (q.length < min && lines.some((l) => l.includes(q))) return { verdict: "короткий фрагмент", length: q.length, live };
    return { verdict: "не найдено", actual: "", candidates: [], live };
  }
  if (anchor.symbol == null || !languageOf(anchor.path)) return { verdict: "точно, по файлу", line: all[0], candidates: all, live };
  const syms = findSymbol(text, anchor.path, anchor.symbol);
  if (!syms.length) return { verdict: "символ не найден", line: all[0], candidates: all, live };
  const inside = all.find((n) => syms.some((s) => s.line <= n && n <= s.end));
  return inside ? { verdict: "точно", line: inside, live } : { verdict: "вне символа", line: all[0], candidates: all, live };
}

/**
 * Сверка одного якоря с источником. Порядок проверок важен: сначала совпадение строки целиком -
 * оно доказательно при любой длине (`razriv:=8;` законная цитата из десяти символов), и только
 * потом ограничение длины, которое нужно фрагменту. Обратный порядок бракует короткие операторы,
 * а именно они и несут magic-числа.
 */
export function verifyAnchor(anchor, schema, deps = {}) {
  const readBuf = deps.readBuf ?? ((p) => readFileSync(p));
  const min = schema.limits?.quote_min_chars ?? DEFAULTS.limits.quote_min_chars;
  if (anchor.line == null && anchor.symbol == null && !pathLike(anchor.path)) return { verdict: "не код" };
  const resolved = resolveReferencePath(schema, anchor.path);
  if (!resolved) return { verdict: "корень не объявлен" };
  const live = !resolved.frozen;
  let text;
  try { text = decodeSource(readBuf(join(resolved.root, resolved.rel))); }
  catch { return { verdict: "файла нет", live }; }
  if (anchor.line == null) return verifyByQuote(anchor, text, min, live);
  const lines = text.split(/\r?\n/);
  const at = anchor.line - 1;
  const actual = lines[at] ?? null;
  const q = anchor.quote.trim();
  // Сдвиг на живом корне правится не номером, а символом, в теле которого стоит цитата
  const moved = (n) => (live ? { verdict: "сдвинулось", line: n, live, symbol: enclosingSymbol(text, anchor.path, n) }
    : { verdict: "сдвинулось", line: n, live });
  if (actual != null && actual.trim() === q) return { verdict: "точно", line: anchor.line, live };
  if (q.length < min) return { verdict: "короткий фрагмент", length: q.length, live };
  if (actual != null && actual.includes(q)) return { verdict: "точно, фрагмент", line: anchor.line, live };
  for (let d = 1; d <= resolved.drift; d++) {
    if (lines[at - d]?.includes(q)) return moved(at - d + 1);
    if (lines[at + d]?.includes(q)) return moved(at + d + 1);
  }
  // за окном: единственное вхождение во всём файле - тот же сдвиг, несколько - решает человек
  const all = [];
  lines.forEach((l, k) => { if (l.includes(q)) all.push(k + 1); });
  if (all.length === 1) return moved(all[0]);
  return { verdict: "не найдено", actual: actual?.trim() ?? "", candidates: all, live };
}

export { walkFiles };
