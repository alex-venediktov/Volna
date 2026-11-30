/**
 * Общее для hooks «Волны»: чтение состояния задачи из .volna/**, минимальный парсер
 * frontmatter, вывод контекста. Без зависимостей и без сети.
 *
 * Правило для всех hooks: любая внутренняя ошибка - тихий выход 0. Hook не имеет права
 * ломать обычную работу; исключение одно - намеренный гейт (hooks/gate.mjs).
 */
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { createHash } from "node:crypto";

/** Прочитать JSON события с stdin. Пустой или битый вход - пустой объект. */
export async function readHookInput() {
  try {
    const chunks = [];
    for await (const chunk of process.stdin) chunks.push(chunk);
    const raw = Buffer.concat(chunks).toString("utf8").trim();
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

/**
 * Найти каталог .volna вверх по дереву от cwd. Не нашли - null.
 *
 * Подъём останавливается на корне репозитория (каталог с .git): «Волна» работает только там,
 * где её развернули, а .volna соседнего проекта выше по дереву - чужая настройка. Без границы
 * один .volna в каталоге проектов делал бы проинициализированными все репозитории под ним.
 */
export function findVolnaDir(startDir) {
  let dir = resolve(startDir || process.cwd());
  for (let i = 0; i < 12; i++) {
    const candidate = join(dir, ".volna");
    if (existsSync(candidate)) return candidate;
    if (existsSync(join(dir, ".git"))) return null;
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

/**
 * Профиль проекта из секции «## Профиль» файла .volna/project.md: строки «- ключ: значение».
 * Секции нет - пустой объект, и это значит «как было»: настройки, которых проект не назвал,
 * потребитель трактует по умолчанию (трекер есть, доставка полная).
 */
export function readProfile(volnaDir) {
  return readSection(volnaDir, "Профиль", { lowerValues: true });
}

/**
 * Строки «- ключ: значение» секции «## <title>» файла .volna/project.md. Ключи - в нижнем
 * регистре; значения - как записаны (без обратных кавычек), lowerValues - в нижнем регистре.
 * Нет файла или секции - пустой объект.
 */
export function readSection(volnaDir, title, { lowerValues = false } = {}) {
  if (!volnaDir) return {};
  let text = "";
  try {
    text = readFileSync(join(volnaDir, "project.md"), "utf8");
  } catch {
    return {};
  }
  const escaped = title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const m = new RegExp(`^##[ \\t]+${escaped}[ \\t]*$`, "m").exec(text);
  if (!m) return {};
  const rest = text.slice(m.index + m[0].length);
  const next = rest.search(/^##[ \t]/m);
  const body = next < 0 ? rest : rest.slice(0, next);
  const out = {};
  for (const line of body.split(/\r?\n/)) {
    const kv = /^\s*[-*]\s*([^:]+?)\s*:\s*(.*)$/.exec(line);
    if (!kv) continue;
    let value = stripComment(kv[2]).trim().replace(/^`(.*)`$/, "$1").trim();
    if (lowerValues) value = value.toLowerCase();
    if (value) out[kv[1].trim().toLowerCase()] = value;
  }
  return out;
}

/**
 * Значение строки профиля не заполнено: в файле остался плейсхолдер шаблона «<нет|tfs>».
 * Отличается от отсутствия строки: там «как раньше», здесь «человека ещё не спросили».
 */
export function isPlaceholder(value) {
  return /^<.*>$/.test(String(value ?? "").trim());
}

/**
 * Есть ли у проекта трекер задач. Строки нет или она не заполнена - есть: проект, заведённый
 * до профиля, работает с трекером, как работал, а незаполненный профиль не повод снимать гейт
 * с push. Отсутствие проверяемо, догадка - нет.
 */
export function hasTracker(profile) {
  const value = String(profile?.["трекер"] ?? "").trim();
  if (isPlaceholder(value)) return true;
  return !(value === "нет" || value === "none");
}

/** Уровни строгости разработки по возрастанию: строка профиля «разработка», ключ журнала strictness (`references/strictness.md`). */
export const STRICTNESS_LEVELS = ["свободная", "tests-first", "spec+tests-first"];

/** Уровень строгости и источник: ключ strictness журнала, затем строка "разработка" профиля; level null - не назван. */
export function strictnessOf(profile, fm) {
  const own = String(fm?.strictness ?? "").trim().toLowerCase();
  if (STRICTNESS_LEVELS.includes(own)) return { level: own, from: "task" };
  const raw = String(profile?.["разработка"] ?? "").trim().toLowerCase();
  if (!raw) return { level: null, from: "absent" };
  if (isPlaceholder(raw)) return { level: null, from: "placeholder" };
  if (STRICTNESS_LEVELS.includes(raw)) return { level: raw, from: "profile" };
  return { level: null, from: "unknown" };
}

/** Ключи верхнего уровня, которые state.json вправе содержать. Всё прочее - опечатка. */
export const STATE_KEYS = ["active", "updated", "muted", "phase", "blocked"];

/** Фазы активной задачи. Ключа нет - задача в работе: прежние состояния читаются без правки. */
export const PHASES = ["active", "paused", "blocked"];

/**
 * state.json: указатель на активную задачу и признак глушения.
 *
 * `unknown` - ключи верхнего уровня, которых формат не знает. Отдаются наружу потому, что молчать
 * о них дороже всего: ключ `active_task` вместо `active` даёт активную задачу «на бумаге» - шапка
 * не печатается, гейт на коммит не срабатывает, и видно только то, что сопровождения нет.
 *
 * Граница тишины hooks проходит здесь: hook молчит о СВОЕЙ ошибке (файла нет, JSON битый - ниже
 * пустой возврат), но не о битой настройке. Сказать о ней и есть его работа.
 */
export function readState(volnaDir) {
  try {
    const raw = readFileSync(join(volnaDir, "state.json"), "utf8");
    const s = JSON.parse(raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw);
    const unknown = s && typeof s === "object" && !Array.isArray(s)
      ? Object.keys(s).filter((k) => !STATE_KEYS.includes(k)) : [];
    // Фаза вне набора читается как её отсутствие: опечатка в значении не должна прятать задачу,
    // а о самом ключе скажет проверка неизвестных ключей, если ошиблись в имени
    const phase = PHASES.includes(String(s.phase ?? "").trim()) ? String(s.phase).trim() : "active";
    const blocked = typeof s.blocked === "string" ? s.blocked.trim() : "";
    return { active: s.active ? String(s.active) : null, muted: s.muted === true, phase, blocked, unknown };
  } catch {
    return { active: null, muted: false, phase: "active", blocked: "", unknown: [] };
  }
}

/**
 * Строка предупреждения о неизвестных ключах state.json либо null. Одна на все потребители:
 * правило действует только там, куда смотрят в момент действия, а смотрят в три разных места.
 *
 * Глушение уважается по умолчанию: `muted` в state.json - просьба о тишине, и предупреждение о настройке -
 * такая же подсказка, как остальные. Исключение одно и то же для всех гейтов: `gate.mjs` зовёт с
 * `respectMute: false`, потому что там речь о защите необратимого, а не о сопровождении.
 */
export function stateKeyWarning(volnaDir, { respectMute = true } = {}) {
  if (!volnaDir) return null;
  const { unknown, muted } = readState(volnaDir);
  if (!unknown.length) return null;
  if (respectMute && muted) return null;
  // Список обрезается: файл пишет человек, и опечатка бывает не одна, а строка идёт в шапку,
  // у которой бюджет
  const shown = unknown.slice(0, 5).join(", ") + (unknown.length > 5 ? ` и ещё ${unknown.length - 5}` : "");
  return `в .volna/state.json неизвестные ключи верхнего уровня: ${shown}` +
    ` - формат знает только ${STATE_KEYS.join(", ")}. Активная задача не опознана:` +
    " шапка молчит и гейт на коммит не срабатывает.";
}

/**
 * Минимальный парсер YAML-frontmatter: скалярры, inline-списки [a, b] и блочные списки.
 * Полного YAML тут не нужно - формат журнала фиксирован шаблоном.
 *
 * Поле без значения (`branch:` до создания ветки) отдаётся пустой СТРОКОЙ, а не пустым массивом:
 * массив истинен, и проверка вида `if (fm.branch)` пропускала пустое поле дальше - шапка печатала
 * лишний разделитель на каждой задаче, где ветки ещё нет. Массив остаётся только там, где список
 * действительно есть: inline `[a, b]` или блочный хотя бы с одним элементом.
 */
export function parseFrontmatter(text) {
  const out = {};
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  if (!m) return out;
  const lines = m[1].split(/\r?\n/);
  const pendingLists = new Set();   // ключи, под которые массив заведён авансом
  let listKey = null;
  for (const line of lines) {
    if (!line.trim() || line.trim().startsWith("#")) continue;
    const item = /^\s*-\s+(.*)$/.exec(line);
    if (item && listKey) {
      out[listKey].push(stripQuotes(stripComment(item[1])));
      pendingLists.delete(listKey);
      continue;
    }
    const kv = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(line);
    if (!kv) continue;
    const key = kv[1];
    const value = stripComment(kv[2]).trim();
    if (value === "") {
      out[key] = [];        // возможно блочный список; элементы не пришли - станет пустой строкой
      pendingLists.add(key);
      listKey = key;
      continue;
    }
    pendingLists.delete(key);
    listKey = null;
    if (value.startsWith("[")) {
      out[key] = splitInline(value.replace(/^\[|\]$/g, ""))
        .map((v) => stripQuotes(v.trim())).filter(Boolean);
    } else {
      out[key] = stripQuotes(value);
    }
  }
  // список так и не наполнился - значит это было пустое скалярное поле
  for (const key of pendingLists) out[key] = "";
  return out;
}

/** Элементы inline-списка: запятая внутри кавычек пункт не делит (`parseFrontmatter`). */
function splitInline(s) {
  const out = [];
  let cur = "";
  let quote = null;
  for (const c of s) {
    if (quote) { if (c === quote) quote = null; cur += c; continue; }
    if (c === '"' || c === "'") { quote = c; cur += c; continue; }
    if (c === ",") { out.push(cur); cur = ""; continue; }
    cur += c;
  }
  out.push(cur);
  return out;
}

function stripComment(s) {
  // комментарий после значения; внутри кавычек # не трогаем
  let quoted = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '"' || c === "'") quoted = !quoted;
    if (c === "#" && !quoted) return s.slice(0, i);
  }
  return s;
}

function stripQuotes(s) {
  const t = String(s).trim();
  return (t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))
    ? t.slice(1, -1)
    : t;
}

/** Где искать лог итераций: свой каталог, затем прежние раскладки. Порядок = приоритет. */
function logCandidates(volnaDir, taskId) {
  return [
    join(volnaDir, "journal", "logs", `TASK-${taskId}.log.md`),
    join(volnaDir, "journal", `TASK-${taskId}.log.md`),
  ];
}

/**
 * Журнал активной задачи: состояние (frontmatter + «Состояние») из journal/TASK-<id>.md,
 * лог итераций из journal/logs/TASK-<id>.log.md. Прежние раскладки читаются как есть: лог рядом
 * с состоянием (0.1.26) и однофайловый журнал, где секции лежат в самом файле состояния.
 */
export function readJournal(volnaDir, taskId) {
  const path = join(volnaDir, "journal", `TASK-${taskId}.md`);
  if (!existsSync(path)) return null;
  let text = "";
  try {
    text = readFileSync(path, "utf8");
  } catch {
    return null;
  }
  const fm = parseFrontmatter(text);
  let logText = "";
  let logPath = null;
  for (const candidate of logCandidates(volnaDir, taskId)) {
    if (!existsSync(candidate)) continue;
    try {
      logText = readFileSync(candidate, "utf8");
      logPath = logText ? candidate : null;
      break;
    } catch { /* лог не читается - работаем по состоянию */ }
  }
  const sections = [...(logText || text).matchAll(/^##\s+([^\s·]+)/gm)].map((m) => m[1]);
  // Возраст журнала - по самой свежей из двух записей: запись этапа идёт в лог, резюме в состояние.
  let mtimeMs = 0;
  for (const p of [path, logPath]) {
    if (!p) continue;
    try {
      mtimeMs = Math.max(mtimeMs, statSync(p).mtimeMs);
    } catch { /* не критично */ }
  }
  return { path, logPath, fm, sections, mtimeMs, text, logText };
}

/** Файл спецификации задачи: коммитится, в отличие от журнала (`references/spec-red.md`). */
export function specPath(volnaDir, taskId) {
  return join(volnaDir, "journal", "specs", `TASK-${taskId}.spec.md`);
}

/** Хэш содержимого файла для заморозки после red: sha256 hex от байтов (строка - в utf8). */
export function fileHash(content) {
  return createHash("sha256").update(content).digest("hex");
}

/**
 * Замороженные после red файлы задачи: [{path, sha}] из строк `frozen` frontmatter спецификации,
 * путь - от корня репозитория через `/`. Спецификации нет или она не читается - пустой список.
 */
export function readFrozen(volnaDir, taskId, read = (p) => readFileSync(p, "utf8")) {
  let text;
  try {
    text = read(specPath(volnaDir, taskId));
  } catch {
    return [];
  }
  if (text == null) return [];
  return frozenEntries(parseFrontmatter(String(text)).frozen);
}

/** Строки `<путь> <sha256>` списка frozen в пары; строка без хэша - пропускается. */
export function frozenEntries(list) {
  const out = [];
  for (const item of Array.isArray(list) ? list : []) {
    const m = /^(.+?)\s+([0-9a-f]{64})$/i.exec(String(item).trim());
    if (m) out.push({ path: m[1].replace(/\\/g, "/"), sha: m[2].toLowerCase() });
  }
  return out;
}

/**
 * Секция «## Состояние · <дата>» - переписываемое резюме журнала. Возвращает {stamp, body}
 * или null. Это то, с чего восстанавливается контекст; лог секций для hooks не нужен.
 */
export function readSummary(text) {
  // Разделитель «·» обязателен: иначе под резюме попадают заголовки вида
  // «## Состояние задачи на <дата>» из журналов, которые велись до этого формата.
  const m = /^##[ \t]+Состояние[ \t]*·[ \t]*(.*)$/m.exec(String(text || ""));
  if (!m) return null;
  const rest = text.slice(m.index + m[0].length);
  const next = rest.search(/^##[ \t]/m);
  return { stamp: m[1].trim(), body: (next < 0 ? rest : rest.slice(0, next)).trim() };
}

/** Метка времени последней секции лога «## <этап> · итерация N · <дата>». */
export function lastLogStamp(text) {
  const all = [...String(text || "").matchAll(/^##[ \t]+(?!Состояние)\S.*·[ \t]*([\d-]+[ \t]+[\d:]+)/gm)];
  return all.length ? all[all.length - 1][1].trim() : null;
}

/**
 * Резюме отстало от лога: секции нет вовсе или её метка старше последней записи.
 * Лог передаётся отдельным текстом; пустой означает журнал до разделения на два файла,
 * где секции лежат в том же файле, что и резюме.
 */
export function summaryLag(text, logText = "") {
  const summary = readSummary(text);
  if (!summary) return "missing";
  const last = lastLogStamp(logText || text);
  if (!last) return null;
  // Метка не читается как дата - свежесть недоказуема, поэтому просим перезаписать.
  if (!/^\d{4}-\d{2}-\d{2}[ T\t]+\d{1,2}:\d{2}/.test(summary.stamp)) return last;
  return normStamp(summary.stamp) < normStamp(last) ? last : null;   // формат сортируем как строку
}

function normStamp(s) {
  return String(s).replace(/[T\t ]+/g, " ").trim();
}

/**
 * Незакрытый замок чек-пойнта: в логе есть «чек-пойнт начат» и после него нет «чек-пойнт закрыт».
 * Значит ход оборвался посередине записи, и «Состояние» могло остаться от прошлого захода -
 * доверять ему нельзя (скилл volna-journal, references/state.md).
 *
 * Замок закрывается последним намеренно, поэтому признак односторонний: закрытие без начала
 * находкой не считается - это журнал, заведённый до появления замка.
 */
export function openCheckpoint(logText) {
  const text = String(logText || "");
  const started = text.lastIndexOf("**чек-пойнт начат:**");
  if (started < 0) return null;
  const closed = text.lastIndexOf("**чек-пойнт закрыт:**");
  if (closed > started) return null;
  const stamp = /\*\*чек-пойнт начат:\*\*\s*([^\n]*)/.exec(text.slice(started));
  return (stamp?.[1] ?? "").trim() || "без метки";
}

/**
 * Метка заголовка, ушедшая ВПЕРЁД часов машины: `{stamp, minutes, now}` либо null. Смотрятся все
 * заголовки файла - и секции лога, и «Состояние», - берётся самая далёкая.
 *
 * Зачем это в коде, а не ещё одной строкой правил: метка ставится моделью, часов она не знает, и
 * догадка «прошло минут пять» уезжает вперёд на 4-25 минут. Правило «спросить часы» написано
 * в скилле, в обязанностях и в references/time.md - наблюдений после этого шесть, на шести
 * задачах. Расхождение вскрывалось на `close`, где по меткам считаются списываемые часы и где
 * поправить их уже нечем: что было на самом деле, к тому времени никто не помнит.
 *
 * Допуск в минуту - против округления: часы отдают `HH:MM` без секунд, и метка, взятая в конце
 * минуты, законно совпадает со следующей. Дальше минуты законных причин уйти вперёд нет.
 */
export function stampAhead(text, now = new Date(), toleranceMin = 1) {
  const nowMs = now.getTime();
  let worst = null;
  for (const m of String(text || "").matchAll(/^##[ \t].*·[ \t]*(\d{4}-\d{2}-\d{2}[ \t]+\d{1,2}:\d{2})/gm)) {
    const ms = stampMs(m[1]);
    if (ms === null) continue;
    const minutes = Math.round((ms - nowMs) / 60000);
    if (minutes > toleranceMin && (!worst || minutes > worst.minutes)) {
      worst = { stamp: normStamp(m[1]), minutes, now: localStamp(now) };
    }
  }
  return worst;
}

/**
 * Расхождение словами: минуты, часы или дни. Метка, уехавшая на день, в минутах читается
 * шестизначным числом, и человек с моделью тратят ход на то, чтобы понять порядок величины.
 */
export function aheadLabel(minutes) {
  if (minutes >= 2880) return `${Math.round(minutes / 1440)} дн`;
  if (minutes >= 120) return `${Math.round(minutes / 60)} ч`;
  return `${minutes} мин`;
}

/** Метка «YYYY-MM-DD HH:MM» как время машины; не разобралась - null. Зона не пишется и не берётся. */
function stampMs(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})[ \t]+(\d{1,2}):(\d{2})/.exec(normStamp(s));
  return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]).getTime() : null;
}

/** Подпункты «Состояния», без которых секция не выполняет свою работу (скилл volna-journal). */
export const SUMMARY_FIELDS = ["цель", "сделано", "следующий шаг"];

/**
 * Потолок «Состояния» - примерно экран текста. Выше секция перестаёт быть резюме: её читают
 * при каждом возврате к задаче, и разросшаяся съедает ровно то, ради чего лог вынесли в свой файл.
 */
export const SUMMARY_LIMIT = 6000;

/**
 * Что не так с «Состоянием»: размер сверх потолка и подпункты, названные не по формату.
 * Подпункт с другим именем hooks не находят молча - предупреждение дешевле такой тишины.
 */
export function summaryIssues(text) {
  const summary = readSummary(text);
  if (!summary) return null;
  const size = summary.body.length;
  return {
    size,
    oversize: size > SUMMARY_LIMIT,
    missing: SUMMARY_FIELDS.filter((name) => !summaryField(summary.body, name)),
  };
}

/**
 * Значение подпункта «**имя:** ...» из тела секции; многострочное склеивается в строку.
 * Без флага «m»: с ним «$» означал бы конец строки, и подпункт со значением на следующей
 * строке (нумерованный список) давал бы пустой захват.
 *
 * Уточнение после имени считается тем же подпунктом: на задаче из частей естественная форма -
 * «**сделано в части 4:**», и строгое имя объявляло её отсутствующей на каждом ходе.
 */
export function summaryField(body, name) {
  const re = new RegExp(`(?:^|\\n)\\*\\*${name}(?:[ \\t][^*:\\n]*)?:\\*\\*[ \\t]*([\\s\\S]*?)(?=\\n\\*\\*|\\n##|$)`);
  const m = re.exec(String(body || ""));
  const value = m ? m[1].replace(/\s+/g, " ").trim() : "";
  return value || null;
}

/** Полное состояние: null, если задачи нет, каталога нет или сопровождение заглушено. */
export function loadActive(cwd, { respectMute = true } = {}) {
  const volnaDir = findVolnaDir(cwd);
  if (!volnaDir) return null;
  const state = readState(volnaDir);
  if (!state.active) return null;
  if (respectMute && state.muted) return null;
  const journal = readJournal(volnaDir, state.active);
  if (!journal) return null;
  return { volnaDir, task: state.active, muted: state.muted, phase: state.phase, blocked: state.blocked, ...journal };
}

/** Порядок этапов флоу - для позиции k/N в шапке. Коммит входит в deliver, своего этапа нет. */
export const STAGES = [
  "intake", "analyze", "spec", "plan", "implement", "advocate", "fixtures",
  "unit-tests", "visual", "capture", "deliver", "close", "cleanup",
];

/**
 * Строка «k из N» для задачи, разбитой на части, либо null. Поля `part` и `parts` есть в журналах,
 * которые велись частями до детей, и читаются, пока журнал не переведён `volna-task migrate`.
 * Без этой строки частично выполненная задача неотличима от просто незакрытой.
 *
 * Одно поле без другого - не ошибка: `part` без `parts` значит, что число частей ещё не
 * определено, и печатается один номер. `parts` без `part` не печатается вовсе - номера части нет.
 */
export function partOf(fm) {
  const part = String(fm?.part ?? "").trim();
  const parts = String(fm?.parts ?? "").trim();
  if (!/^\d+$/.test(part)) return null;
  return /^\d+$/.test(parts) ? `${part} из ${parts}` : part;
}

/**
 * Состояния части из подпункта «**части:**» - закрытый список журналов до детей (его же разбирает
 * `volna-task migrate`). Порядок проверки важен: «не начата» содержит «начата», поэтому
 * стоит первой. Границы слова здесь не работают вовсе: класс `\w` в JS остаётся ASCII даже
 * с флагом `u`, поэтому проверка «слово целиком» на кириллице не совпадает никогда
 * (вика: process/js-word-boundary-misses-cyrillic).
 */
const PART_STATES = [
  ["не начата", /не\s+начат[ао]/iu],
  ["снята", /снят[ао]/iu],
  ["сделано", /сделан[оа]/iu],
  ["в работе", /в\s+работе/iu],
];

/**
 * Разбор списка частей: сколько сделано, сколько осталось, что идёт сейчас. Счёт берётся из кода,
 * а не из пересказа модели: остаток работы человек видит одинаково на каждом ходе.
 *
 * Возвращает null, когда подпункта нет или в нём нет ни одного нумерованного пункта: у задачи
 * без деления строки о частях быть не должно вовсе.
 */
export function partsProgress(summaryBody) {
  const m = /(?:^|\n)\*\*части(?:[ \t][^*:\n]*)?:\*\*[ \t]*([\s\S]*?)(?=\n\*\*|\n##|$)/
    .exec(String(summaryBody || ""));
  if (!m) return null;
  const items = [];
  for (const raw of m[1].split("\n")) {
    const num = /^(\d+)[.)]\s*(.+)$/.exec(raw.trim());
    if (!num) continue;
    const rest = num[2].trim();
    const state = PART_STATES.find(([, re]) => re.test(rest))?.[0] ?? "не названо";
    // Заголовок - всё до маркера состояния: «2. приём шага - в работе» -> «приём шага».
    const title = rest.replace(/\s*[-—:]\s*(снят|не\s+начат|сделан|в\s+работе)[\s\S]*$/iu, "").trim();
    items.push({ n: Number(num[1]), title: title || rest, state });
  }
  if (!items.length) return null;
  const count = (name) => items.filter((it) => it.state === name).length;
  const done = count("сделано");
  const dropped = count("снята");
  return {
    items,
    total: items.length,
    done,
    dropped,
    left: items.length - done - dropped,
    current: items.find((it) => it.state === "в работе") ?? null,
  };
}

/**
 * Счёт частей строкой для шапки: «сделано 1, осталось 2». Снятые называются отдельно - без них
 * сумма не сходится с числом частей, и человек считает, что часть потеряли.
 */
export function partsLine(progress) {
  if (!progress) return null;
  const tail = progress.dropped ? `, снято ${progress.dropped}` : "";
  return `сделано ${progress.done}, осталось ${progress.left}${tail}`;
}

/** Жизненный цикл задачи - поле `status` журнала (skills/volna-journal, шаблон журнала). */
export const TASK_STATUSES = ["новая", "в работе", "ждёт детей", "приёмка", "закрыта", "снята"];

/** Опознание статуса без границ слова: `\w` в JS не видит кириллицу (process/js-word-boundary-misses-cyrillic). */
const STATUS_PATTERNS = [
  ["ждёт детей", /^жд[её]т\s+дет/iu],
  ["в работе", /^в\s+работе/iu],
  ["новая", /^нов/iu],
  ["приёмка", /^при[её]мк/iu],
  ["закрыта", /^закрыт/iu],
  ["снята", /^снят/iu],
];

/**
 * Статус задачи: явное поле `status`, иначе вывод для журналов без поля - неактивная задача
 * на `close`/`cleanup` закрыта, остальное в работе. Нераспознанное значение - «не названо» с самим значением.
 */
export function taskStatus(fm, isActive = false) {
  const raw = String(fm?.status ?? "").trim();
  if (raw) {
    const hit = STATUS_PATTERNS.find(([, re]) => re.test(raw));
    if (!hit) return { status: "не названо", reason: raw };
    const reason = hit[0] === "снята"
      ? (/^снят\S*\s*[:(-]\s*(.*?)\)?\s*$/iu.exec(raw)?.[1] ?? "").trim()
      : "";
    return { status: hit[0], reason };
  }
  const stage = String(fm?.stage ?? "").trim();
  if (!isActive && (stage === "close" || stage === "cleanup")) return { status: "закрыта", reason: "" };
  return { status: "в работе", reason: "" };
}

/** Ссылки на детей из поля `children`: список или строка через запятую. */
export function childIds(fm) {
  const raw = fm?.children;
  const list = Array.isArray(raw) ? raw : String(raw ?? "").split(",");
  return list.map((s) => String(s).trim()).filter(Boolean);
}

/** Идентификатор годится в имя файла журнала: без разделителей пути и перехода вверх. */
export function safeTaskId(id) {
  return Boolean(id) && !/[\\/]/.test(id) && !id.includes("..");
}

/**
 * Узел дерева задач по файлу состояния, без лога: шапка читает детей на каждом ходе.
 * Журнала нет - внешняя ссылка (родительская US бага в трекере), дерево на ней кончается.
 */
export function readNode(volnaDir, id, activeId = null, read = (p) => readFileSync(p, "utf8")) {
  const node = { id, external: true, title: "", status: "нет журнала", reason: "", children: [], parent: "", updated: "", stage: "" };
  if (!safeTaskId(id)) return node;
  let text;
  try {
    text = read(join(volnaDir, "journal", `TASK-${id}.md`));
  } catch {
    return node;
  }
  if (text == null) return node;
  const fm = parseFrontmatter(text);
  const { status, reason } = taskStatus(fm, id === activeId);
  return { id, external: false, title: String(fm.title || ""), status, reason,
    children: childIds(fm), parent: String(fm.parent || "").trim(),
    updated: String(fm.updated || ""), stage: String(fm.stage || "") };
}

/**
 * Цепочка родителей снизу вверх, только задачи с журналом. Замкнутая цепочка кончается
 * элементом `{ id, cycle: true }`: правка поля руками не должна вешать hook.
 */
export function ancestry(volnaDir, fm, selfId, limit = 8) {
  const chain = [];
  const seen = new Set([String(selfId)]);
  let parent = String(fm?.parent ?? "").trim();
  while (parent && chain.length < limit) {
    if (seen.has(parent)) {
      chain.push({ id: parent, cycle: true });
      break;
    }
    seen.add(parent);
    const node = readNode(volnaDir, parent);
    if (node.external) break;
    chain.push(node);
    parent = node.parent;
  }
  return chain;
}

/** Счёт детей задачи по их журналам: родитель статусы детей не хранит, а читает. */
export function childrenProgress(volnaDir, fm, activeId = null) {
  const ids = childIds(fm);
  if (!ids.length) return null;
  const items = ids.map((id) => readNode(volnaDir, id, activeId));
  const count = (name) => items.filter((it) => it.status === name).length;
  const done = count("закрыта");
  const dropped = count("снята");
  return {
    items,
    total: items.length,
    done,
    dropped,
    left: items.length - done - dropped,
    current: items.find((it) => it.id === activeId) ?? items.find((it) => it.status === "в работе") ?? null,
    next: items.find((it) => it.status === "новая") ?? null,
  };
}

/** Счёт детей строкой для шапки; снятые названы отдельно, как у частей. */
export function childrenLine(progress) {
  if (!progress) return null;
  const tail = progress.dropped ? `, снято ${progress.dropped}` : "";
  return `дети: сделано ${progress.done}, осталось ${progress.left}${tail}`;
}

/** Статус узла строкой: у снятого - с причиной. */
export function statusLabel(node) {
  return node.reason ? `${node.status}: ${node.reason}` : node.status;
}

/**
 * Дерево задач строками с отступом, от корня вниз; текущая отмечена «<- сейчас». Предел
 * глубины и строк держит начало сессии в экране, повторно встреченный узел не обходится.
 */
export function taskTree(volnaDir, rootId, activeId = null, { maxDepth = 4, maxLines = 30 } = {}) {
  const lines = [];
  const seen = new Set();
  let hidden = 0;
  const walk = (id, depth) => {
    if (seen.has(id)) return;
    seen.add(id);
    const node = readNode(volnaDir, id, activeId);
    const deeper = depth >= maxDepth && node.children.length ? ` (детей: ${node.children.length})` : "";
    if (lines.length < maxLines) {
      const name = node.title ? `${node.id} ${truncate(node.title, 50)}` : node.id;
      lines.push(`${"  ".repeat(depth)}${name} - ${statusLabel(node)}${deeper}` +
        `${id === activeId ? "  <- сейчас" : ""}`);
    } else {
      hidden++;
    }
    if (depth >= maxDepth) return;
    for (const child of node.children) walk(child, depth + 1);
  };
  walk(rootId, 0);
  if (hidden) lines.push(`... ещё ${hidden}`);
  return lines;
}

/** Задача не кончилась: всё, кроме `закрыта` и `снята`, включая неопознанный статус. */
export function isOpenStatus(status) {
  return status !== "закрыта" && status !== "снята";
}

/** Идентификаторы дерева от корня вниз, без повторов и с тем же пределом глубины, что у `taskTree`. */
export function treeIds(volnaDir, rootId, maxDepth = 4) {
  const seen = new Set();
  const walk = (id, depth) => {
    if (seen.has(id)) return;
    seen.add(id);
    if (depth >= maxDepth) return;
    for (const child of readNode(volnaDir, id).children) walk(child, depth + 1);
  };
  walk(rootId, 0);
  return seen;
}

/**
 * Незакрытые задачи по журналам `journal/TASK-*.md`, кроме перечисленных в `exclude`; порядок - по
 * `updated`, свежие первыми. Каталог не читается - пустой список: hook не имеет права падать.
 */
export function openTasks(volnaDir, activeId = null, exclude = new Set(),
  { listDir = (d) => readdirSync(d), read } = {}) {
  let names;
  try {
    names = listDir(join(volnaDir, "journal"));
  } catch {
    return [];
  }
  const out = [];
  for (const name of names) {
    const m = /^TASK-(.+)\.md$/.exec(name);
    if (!m || m[1].endsWith(".log") || exclude.has(m[1])) continue;
    const node = readNode(volnaDir, m[1], activeId, read);
    if (node.external || !isOpenStatus(node.status)) continue;
    out.push(node);
  }
  return out.sort((a, b) => String(b.updated).localeCompare(String(a.updated)));
}

/** Позиция этапа в флоу, 1-based; 0 - этап неизвестен. */
export function stagePosition(stage) {
  const i = STAGES.indexOf(String(stage || "").trim());
  return i < 0 ? 0 : i + 1;
}

/** Сколько минут назад файл менялся. */
export function minutesSince(mtimeMs, now = Date.now()) {
  if (!mtimeMs) return null;
  return Math.max(0, Math.round((now - mtimeMs) / 60000));
}

/**
 * Текущее время машины как «YYYY-MM-DD HH:MM» - формат метки журнала.
 * Локальное, не UTC: `toISOString` дал бы сдвиг на зону, и метки журнала
 * разошлись бы с mtime файла, по которому считается «журнал не дописан N мин».
 * Модель текущего времени не знает - в её промпте только дата, - поэтому метку
 * ей отдают hooks: иначе время в журнале приходится угадывать.
 */
export function localStamp(now = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())} ` +
         `${p(now.getHours())}:${p(now.getMinutes())}`;
}

/** Список открытых пунктов, обрезанный до limit и до разумной длины строки. */
export function openItems(fm, limit = 3) {
  const open = Array.isArray(fm.open) ? fm.open : [];
  return open.filter(Boolean).slice(0, limit).map((s) => truncate(String(s), 90));
}

export function truncate(s, max) {
  return s.length <= max ? s : `${s.slice(0, max - 1)}…`;
}

/** Отдать текст как дополнительный контекст события. */
export function emitContext(hookEventName, lines) {
  const text = (Array.isArray(lines) ? lines.filter(Boolean).join("\n") : String(lines)).trim();
  if (!text) return;
  process.stdout.write(JSON.stringify({
    hookSpecificOutput: { hookEventName, additionalContext: text },
  }));
}

/** Обёртка: любая ошибка внутри hook'а - тихий выход 0. */
export async function runQuietly(main) {
  try {
    await main();
  } catch {
    // намеренно молча: hook не должен мешать работе
  }
  process.exit(0);
}
