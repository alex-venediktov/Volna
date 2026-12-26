#!/usr/bin/env node
/**
 * PreToolUse на Bash и правку файла - ЕДИНСТВЕННОЕ блокирующее место «Волны»; из команд гейт разбирает свои
 * (commit и push) сам, потому что matcher отбирает инструмент, а не команду: ключа «условие по
 * команде» у hooks.json нет вовсе, и попытка его поставить кончалась предупреждением о чужом
 * ключе на каждом старте.
 *
 * Блокируем только то, что необратимо и проверяемо по журналу:
 *  - commit без записи журнала по текущему этапу (потом контекст не восстановить);
 *  - push вне этапа доставки deliver (по процессу пушить ещё нечего);
 *  - правку теста, замороженного после red (Write, Edit, MultiEdit), и commit, если такой тест
 *    изменён в обход - shell'ом: хэш разошёлся с записанным в спецификации задачи;
 *  - commit задачи со спецификацией, у которой трассировка «кейс -> тест» не зелёная;
 *  - commit задачи task|bug без спецификации при явной строгости tests-first и выше, понижение без причины;
 *  - commit без прошедшей проверки перед доставкой на текущем дереве, если проект её назвал (lib/verify.mjs).
 * Всё остальное - предупреждение в systemMessage, без блокировки: гейт, который срабатывает
 * зря, обходят руками, и тогда он бесполезен.
 *
 * Нет активной задачи, нет .volna/, сопровождение заглушено - гейт молчит. Исключение одно:
 * неопознанные ключи state.json - о них предупреждаем без блокировки, потому что из-за них гейт
 * и не работает.
 */
import { readFileSync, existsSync } from "node:fs";
import { dirname, join, resolve, relative } from "node:path";
import { readHookInput, loadActive, findVolnaDir, runQuietly, readProfile, hasTracker, stateKeyWarning,
  readFrozen, fileHash, specPath, strictnessOf, STRICTNESS_LEVELS, STAGES } from "./lib/volna-state.mjs";
import { parseSpec, traceSpec, specFrozen, isAbsolutePlace } from "../lib/spec.mjs";
import { verifyCommand, verifyVerdict, treeFingerprint, recordPath } from "../lib/verify.mjs";

// Правка файла инструментом - путь виден до записи, замороженный тест можно не пустить (hooks.json)
const FILE_TOOLS = ["Write", "Edit", "MultiEdit"];

await runQuietly(async () => {
  const input = await readHookInput();
  if (FILE_TOOLS.includes(input.tool_name)) return guardFrozenEdit(input);
  if (input.tool_name !== "Bash") return;

  const command = String(input.tool_input?.command || "");
  const action = classify(command);
  if (!action) return;

  // muted не отключает гейт: глушится сопровождение, а не защита необратимого
  const active = loadActive(input.cwd, { respectMute: false });
  if (!active) {
    // Коммит - тот самый момент, когда выключенный гейт стоит дорого. Предупреждаем, но не
    // блокируем: битая настройка не повод запрещать работу, а гейт, срабатывающий зря, обходят
    const keyWarning = stateKeyWarning(findVolnaDir(input.cwd), { respectMute: false });
    if (keyWarning) warn(`Волна: ${keyWarning} Гейт на коммит сейчас не работает.`);
    return;
  }

  // Задача живёт в рабочем каталоге «Волны». Git в стороннем репозитории (сам плагин, чужой
  // проект) к её этапам отношения не имеет, и блокировать его - ложное срабатывание.
  if (!insideWorkspace(commandDir(command, input.cwd), active.volnaDir)) return;

  const { fm, sections, task } = active;
  const stage = String(fm.stage || "").trim();
  const done = Array.isArray(fm.stages_done) ? fm.stages_done : [];

  if (action === "commit") {
    const hasStageEntry = stage && sections.includes(stage);
    if (!hasStageEntry) {
      return deny([
        `Волна: в журнале задачи ${task} нет записи по этапу «${stage || "?"}».`,
        `Допиши секцию «## ${stage || "<этап>"} · итерация N · <дата>» в ${relJournal(active)}:`,
        "что / зачем / как / сделано / осталось - и повтори коммит.",
        "Команда не выполнялась целиком, ни одна её часть: секцию допиши отдельным вызовом, коммит - следующим.",
        "Причина правила: после коммита контекст уходит, и восстановить «почему так» будет нечем.",
      ]);
    }
    const changed = changedFrozen(active);
    if (changed.length) {
      return deny([
        `Волна: тесты задачи ${task}, замороженные после red, изменены в обход заморозки: ${changed.join(", ")}.`,
        "Правка теста после red - только по «да» человека с причиной:",
        `верни файл к замороженному виду либо спроси человека и запиши разморозку - volna-spec thaw ${task} <файл> --reason "<причина>",`,
        `затем снова volna-spec freeze ${task} <файл> и повтори коммит.`,
      ]);
    }
    const strict = strictnessDenial(active);
    if (strict) return deny(strict);
    const traced = traceErrors(active);
    if (traced.length) {
      return deny([
        `Волна: трассировка задачи ${task} не зелёная - коммит ждёт связи каждого must-кейса с тестом.`,
        ...traced.slice(0, 5).map((f) => `${f.code} ${f.msg};`),
        traced.length > 5 ? `и ещё ${traced.length - 5}.` : "",
        `Проверка: volna-spec trace ${task}; строки test: и after-code: - references/trace.md, записи решения DR (S007) - references/decisions.md${traced.some((f) => /^(T00[6-9]|T010|S00[89]|S01[01])$/.test(f.code)) ? ", факт-чек документа - references/doc-flow.md" : ""}.`,
      ].filter(Boolean));
    }
    const unverified = verifyDenial(active);
    if (unverified) return deny(unverified);
  }

  const tracker = hasTracker(readProfile(active.volnaDir));

  if (action === "push") {
    // Локальная задача (mode: local): доставки в трекер нет, а журнал и знание пушить законно.
    if (String(fm.mode || "").trim() === "local") return;
    // Проект без трекера («трекер: нет» в профиле) - тот же случай, только на все задачи сразу.
    if (!tracker) return;
    // Коммит - первый шаг deliver, отдельного этапа commit нет; прежние имена «push-pr»
    // и «commit» терпим ради задач, начатых до объединения и переименования этапов.
    const delivery = ["deliver", "push-pr", "commit"];
    const started = delivery.includes(stage) ||
      delivery.some((s) => done.includes(s) || sections.includes(s));
    if (!started) {
      return deny([
        `Волна: этап deliver по задаче ${task} не начат - push не имеет смысла по процессу.`,
        "Коммит и push - шаги одного этапа доставки: вызови /volna:deliver, он спросит решение",
        "и проведёт коммит, задачу-фикс, push и PR по порядку.",
      ]);
    }
    // Для бага задача-фикс создаётся ДО push, иначе в PR попадёт номер бага.
    if (String(fm.type || "") === "bug" && isEmpty(fm.fix_task)) {
      return warn(
        `Волна: у бага ${task} не заполнен fix_task. Задача-фикс создаётся до push, ` +
        "иначе в PR уйдёт номер бага. Если фикс-задача не нужна - зафиксируй причину в журнале.",
      );
    }
  }
});

/**
 * Правка замороженного после red тестового файла инструментом - отказ. Глушение не снимает
 * заморозку: это защита теста от подгонки под код, а не сопровождение (`references/spec-red.md`).
 */
function guardFrozenEdit(input) {
  const file = String(input.tool_input?.file_path || "");
  if (!file) return;
  const active = loadActive(input.cwd, { respectMute: false });
  if (!active) return;
  const abs = resolve(String(input.cwd || process.cwd()), toNativePath(file));
  if (!insideWorkspace(abs, active.volnaDir)) return;
  const rel = relative(dirname(active.volnaDir), abs).replace(/\\/g, "/").toLowerCase();
  const hit = readFrozen(active.volnaDir, active.task).find((e) => e.path.toLowerCase() === rel);
  if (!hit) return;
  deny([
    `Волна: ${hit.path} заморожен после red задачи ${active.task} - тест не подгоняют под код.`,
    "Красный тест - повод править код. Ожидание в тесте неверно - спроси человека; на «да» с причиной:",
    `volna-spec thaw ${active.task} ${hit.path} --reason "<причина>", правка, затем volna-spec freeze ${active.task} ${hit.path}.`,
  ]);
}

/** Замороженные файлы, чьё содержимое разошлось с хэшем заморозки; удалённый файл - тоже расхождение. */
function changedFrozen(active) {
  const root = dirname(active.volnaDir);
  return readFrozen(active.volnaDir, active.task)
    .filter((e) => {
      try {
        return fileHash(readFileSync(join(root, ...e.path.split("/")))) !== e.sha;
      } catch {
        return true;
      }
    })
    .map((e) => e.path);
}

/** Отказ по строгости задачи task|bug или null: понижение без причины, явный уровень без спецификации (`references/strictness.md`). */
function strictnessDenial(active) {
  const { fm, task } = active;
  if (!["task", "bug"].includes(String(fm.type || "").trim().toLowerCase())) return null;
  const profile = readProfile(active.volnaDir);
  const { level, from } = strictnessOf(profile, fm);
  if (!level) return null;
  const rank = (l) => STRICTNESS_LEVELS.indexOf(l);
  const named = strictnessOf(profile, {}).level;
  const projectLevel = named || "spec+tests-first";
  const reason = new RegExp(`\\*\\*строгость:\\*\\*\\s*${level.replace(/[+]/g, "\\+")}(?![\\w+-])`, "i");
  if (from === "task" && rank(level) < rank(projectLevel) && !reason.test(active.logText || active.text || "")) {
    return [
      `Волна: строгость задачи ${task} понижена до «${level}» (${named ? `проект - «${named}»` : "проект уровня не назвал - считается spec+tests-first"}), а причины в журнале нет.`,
      `Допиши в секцию этапа лога строку «**строгость:** ${level} - <причина>» и повтори коммит; понижение без причины - пропуск молча.`,
      "Подробности - references/strictness.md.",
    ];
  }
  if (rank(level) < rank("tests-first")) return null;
  if (STAGES.indexOf(String(fm.stage || "").trim().toLowerCase()) < STAGES.indexOf("plan")) return null;
  if (existsSync(specPath(active.volnaDir, task))) return null;
  return [
    `Волна: строгость задачи ${task} - «${level}» (${from === "task" ? "ключ strictness журнала" : "строка «разработка» профиля"}), а спецификации нет.`,
    `Напиши её на spec: volna-spec init ${task}${level === "tests-first" ? " --tests-first" : ""}, затем volna-spec check ${task} (references/spec-red.md);`,
    "либо понизь строгость задачи - strictness: свободная во frontmatter журнала и причина в логе (references/strictness.md).",
  ];
}

/** Ошибки трассировки «кейс -> тест» спецификации активной задачи; спецификации нет - пусто (`references/trace.md`). */
function traceErrors(active) {
  const root = dirname(active.volnaDir);
  let text;
  try {
    text = readFileSync(specPath(active.volnaDir, active.task), "utf8");
  } catch {
    return [];
  }
  const readFile = (rel) => {
    try { return readFileSync(isAbsolutePlace(rel) ? rel : join(root, ...rel.split("/")), "utf8"); } catch { return null; }
  };
  return traceSpec(parseSpec(text), active.task, { frozen: specFrozen(text), readFile })
    .filter((f) => f.level === "error");
}

/** Отказ по гейт-команде проверки или null: команды нет, отпечаток не снят - молчим (`lib/verify.mjs`). */
function verifyDenial(active) {
  let projectText = "";
  try { projectText = readFileSync(join(active.volnaDir, "project.md"), "utf8"); } catch { return null; }
  const command = verifyCommand(projectText);
  if (!command) return null;
  const fp = treeFingerprint(dirname(active.volnaDir));
  if (!fp) return null;
  let record = null;
  try { record = JSON.parse(readFileSync(recordPath(active.volnaDir, active.task), "utf8")); } catch { record = null; }
  const verdict = verifyVerdict(record, fp, command);
  if (verdict.ok) return null;
  return [
    `Волна: ${verdict.reason}`,
    `Коммит задачи ${active.task} ждёт прошедшей проверки перед доставкой на текущем дереве (строка «проверка перед доставкой» .volna/project.md).`,
    `Пропуск - только с причиной: volna-verify skip ${active.task} --reason "<причина>".`,
    "Команда не выполнялась целиком: проверку запусти отдельным вызовом, коммит - следующим.",
  ];
}

/**
 * Каталог, в котором реально выполнится git: последний `cd <путь>` перед ним, иначе каталог
 * сессии. Команда вида `cd <путь> && git ...` уводит git из рабочего каталога, и по одному
 * лишь cwd это не видно.
 */
function commandDir(command, cwd) {
  const base = String(cwd || process.cwd());
  let dir = base;
  const re = /(?:^|[;&|]|&&)\s*cd\s+(?:\/d\s+)?("[^"]+"|'[^']+'|[^\s;&|]+)/gi;
  for (const m of command.matchAll(re)) {
    const raw = m[1].replace(/^["']|["']$/g, "");
    if (!raw || raw === "-") continue;
    dir = resolve(base, toNativePath(raw));
  }
  return dir;
}

/** Путь из командной строки Git Bash в вид файловой системы: /c/каталог -> C:/каталог. */
function toNativePath(p) {
  const msys = /^\/([a-z])\/(.*)$/i.exec(p);
  return msys ? `${msys[1].toUpperCase()}:/${msys[2]}` : p;
}

/** Лежит ли каталог внутри рабочего каталога «Волны» (там, где найден .volna). */
function insideWorkspace(dir, volnaDir) {
  const root = norm(dirname(volnaDir));
  const target = norm(dir);
  return target === root || target.startsWith(`${root}/`);
}

/** Сравнение путей: разделители и регистр на Windows значения не имеют. */
function norm(p) {
  return resolve(p).replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
}

/**
 * Что именно делает команда: commit, push или ничего интересного. Смотрим только на исполняемую
 * часть: тело heredoc и строки в кавычках - это текст, и «git commit» в записи журнала коммитом
 * не является. Подкоманда сверяется целиком: `commit-tree` ветку не двигает.
 */
function classify(command) {
  const c = executablePart(command).toLowerCase();
  if (!/\bgit\b/.test(c)) return null;
  const sub = (name) => new RegExp(`\\bgit\\s+(?:(?:-c|-C)\\s+\\S+\\s+|-\\S+\\s+)*${name}(?![\\w-])`, "i");
  if (sub("commit").test(c)) return "commit";
  if (sub("push").test(c)) return "push";
  return null;
}

/** Команда без тел heredoc и без содержимого строк в кавычках: один проход, кавычки и heredoc друг друга видят. */
function executablePart(command) {
  const s = String(command).replace(/\r\n/g, "\n");
  let out = "";
  let quote = null;
  const pending = [];
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quote) {
      if (c === "\\" && quote === '"') { i++; continue; }
      if (c === quote) { quote = null; out += c; }
      continue;
    }
    if (c === "'" || c === '"') { quote = c; out += c; continue; }
    if (c === "<" && s[i + 1] === "<" && s[i + 2] !== "<") {
      const m = /^<<-?\s*(['"]?)([A-Za-z_][\w-]*)\1/.exec(s.slice(i));
      if (m) { pending.push(m[2]); out += "<<"; i += m[0].length - 1; continue; }
    }
    if (c === "\n" && pending.length) {
      // тела heredoc начинаются со следующей строки и кончаются строкой-ограничителем
      let j = i + 1;
      while (pending.length && j <= s.length) {
        const end = s.indexOf("\n", j);
        const line = s.slice(j, end < 0 ? s.length : end);
        j = end < 0 ? s.length + 1 : end + 1;
        if (line.replace(/^\t+/, "").trim() === pending[0]) pending.shift();
      }
      out += "\n";
      i = j - 1;
      continue;
    }
    out += c;
  }
  return out;
}

function isEmpty(v) {
  if (v == null) return true;
  if (Array.isArray(v)) return v.length === 0;
  return String(v).trim() === "";
}

/**
 * Куда дописывать секцию этапа: найденный лог, а у журналов до разделения - файл состояния.
 * Признак старого формата: лога нет, а секции итераций лежат в самом файле состояния.
 */
function relJournal(active) {
  if (active.logPath) {
    return `.volna/${relative(active.volnaDir, active.logPath).replace(/\\/g, "/")}`;
  }
  const legacy = /^##\s+\S+\s+·\s+итерация\s+\d+/m.test(active.text);
  return legacy
    ? `.volna/journal/TASK-${active.task}.md`
    : `.volna/journal/logs/TASK-${active.task}.log.md`;
}

/** Отказ с объяснением: exit 0 + permissionDecision, чтобы причина дошла до модели и человека. */
function deny(lines) {
  process.stdout.write(JSON.stringify({
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "deny",
      permissionDecisionReason: lines.join(" "),
    },
  }));
}

/** Предупреждение без блокировки. */
function warn(message) {
  process.stdout.write(JSON.stringify({ systemMessage: message }));
}
