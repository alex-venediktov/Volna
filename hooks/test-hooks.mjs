/**
 * Прогон hooks «Волны» на синтетическом .volna: проверяем шапку, гейт и тихое поведение
 * при отсутствии состояния. Запуск: node test-hooks.mjs <корень Волны>
 */
import { mkdirSync, writeFileSync, appendFileSync, readFileSync, readdirSync, rmSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { readProfile, hasTracker, isPlaceholder, parseFrontmatter, partOf, partsProgress, partsLine, stampAhead, aheadLabel, STAGES, stagePosition,
  taskStatus, childIds, readNode, ancestry, childrenProgress, childrenLine, taskTree, strictnessOf, STRICTNESS_LEVELS }
  from "./lib/volna-state.mjs";

const volnaRoot = process.argv[2] || process.cwd();
const sandbox = join(tmpdir(), "claude", "volna-hooks-test");
const volnaDir = join(sandbox, ".volna");

if (existsSync(sandbox)) rmSync(sandbox, { recursive: true, force: true });
mkdirSync(join(volnaDir, "journal"), { recursive: true });

const journal = (stage, extra = {}) => `---
task: 21571
title: "Клапан не рисуется при зеркале"
type: ${extra.type ?? "bug"}
${extra.strictness ? `strictness: ${extra.strictness}\n` : ""}mode: ${extra.mode ?? "tracker"}
tracker: "http://tracker/_workitems/edit/21571"
fix_task: ${extra.fix_task ?? ""}
branch: bugfix/21571-klapan-mirror
repos: [front]
stage: ${stage}
stages_done: [${(extra.done ?? ["intake", "analyze"]).join(", ")}]
skipped: []
open:
  - "радиус дуги: значение в эталоне не найдено, спросить"
  - "нужен снимок заказа для теста"
started: 2026-07-25T10:12
updated: 2026-07-25T12:30
---

# 21571 — Клапан не рисуется при зеркале
${extra.summary === null ? "" : `
## Состояние · ${extra.summary ?? "2026-07-25 12:30"}

**цель:** клапан должен рисоваться на зеркальном изделии.
**сделано:** воспроизведено на позиции 3 заказа 100500;
тест на зеркале падает как ожидалось.
**следующий шаг:**
1. снять радиус дуги с эталона и повторить расчёт;
2. прогнать тесты по матрице зеркал.
**осторожно:** правка задевает общий вид.
`}
## intake · итерация 1 · 2026-07-25 10:12
**что:** принята задача 21571 (bug), создана ветка.
**сделано:** журнал создан, ветка создана.
**осталось:** анализ постановки.
${extra.sections ?? ""}`;

const write = (stage, extra) => {
  writeFileSync(join(volnaDir, "journal", "TASK-21571.md"), journal(stage, extra), "utf8");
  writeFileSync(join(volnaDir, "state.json"),
    JSON.stringify({ active: "21571", updated: "2026-07-25T12:30", muted: extra?.muted === true }), "utf8");
};

function run(hook, payload) {
  const res = spawnSync(process.execPath, [join(volnaRoot, "hooks", hook)], {
    input: JSON.stringify(payload), encoding: "utf8", timeout: 10000,
  });
  return { code: res.status, out: (res.stdout || "").trim(), err: (res.stderr || "").trim() };
}

let failures = 0;
function check(name, cond, detail = "") {
  const mark = cond ? "OK  " : "FAIL";
  if (!cond) failures++;
  console.log(`${mark} ${name}${detail && !cond ? ` -> ${detail}` : ""}`);
}

const ctx = (r) => {
  try { return JSON.parse(r.out)?.hookSpecificOutput?.additionalContext ?? ""; } catch { return ""; }
};

/**
 * Ожидаемое начало метки времени: «YYYY-MM-DD HH:» по локальным часам.
 * Минуты не сверяем - между запуском hook'а и проверкой они могут перевалить.
 */
function localHourStamp(now = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())} ${p(now.getHours())}:`;
}
const decision = (r) => {
  try { return JSON.parse(r.out)?.hookSpecificOutput ?? {}; } catch { return {}; }
};

// --- 1. Нет .volna: все hooks молчат и выходят 0 --------------------------------
{
  const empty = join(sandbox, "no-volna");
  mkdirSync(empty, { recursive: true });
  for (const hook of ["session-start.mjs", "preamble.mjs", "gate.mjs"]) {
    const r = run(hook, { cwd: empty, hook_event_name: "X", tool_name: "Bash",
      tool_input: { command: "git commit -m x" } });
    check(`без .volna ${hook}: код 0 и пустой вывод`, r.code === 0 && r.out === "",
      `code=${r.code} out=${r.out}`);
  }
}

// --- 2. SessionStart с активной задачей ----------------------------------------
write("implement");
{
  const r = run("session-start.mjs", { cwd: sandbox, hook_event_name: "SessionStart", source: "startup" });
  const c = ctx(r);
  check("SessionStart: назвал задачу и этап", c.includes("21571") && c.includes("implement"), c);
  check("SessionStart: показал открытые пункты", c.includes("радиус дуги"), c);
  // Значение подпункта со следующей строки (нумерованный список) должно читаться целиком.
  check("SessionStart: следующий шаг из «Состояния»", c.includes("снять радиус дуги с эталона"), c);
  check("SessionStart: многострочный подпункт склеен, а не обрезан",
    c.includes("прогнать тесты по матрице зеркал"), c);
  check("SessionStart: резюме свежее - без предупреждения", !c.includes("отстало"), c);
  check("SessionStart: время машины отдано модели", c.includes(`Сейчас: ${localHourStamp()}`), c);
}

// --- 2a. Секция «Состояние»: отсутствует и отстала от лога ---------------------
{
  const later = "\n## implement · итерация 2 · 2026-07-25 18:40\n**что:** правка\n**сделано:** собрано\n";

  write("implement", { summary: null, sections: later });
  const miss = ctx(run("session-start.mjs", { cwd: sandbox, hook_event_name: "SessionStart" }));
  check("нет «Состояния»: сказано прямо", miss.includes("нет секции"), miss);
  const missHead = ctx(run("preamble.mjs", { cwd: sandbox, hook_event_name: "UserPromptSubmit", prompt: "дальше" }));
  check("нет «Состояния»: шапка предупреждает", missHead.includes("Состояние"), missHead);

  write("implement", { sections: later });                 // резюме 12:30 против записи 18:40
  const lag = ctx(run("preamble.mjs", { cwd: sandbox, hook_event_name: "UserPromptSubmit", prompt: "дальше" }));
  check("резюме отстало от лога: шапка предупреждает", lag.includes("отстало") && lag.includes("18:40"), lag);
  // Срок - граница отдачи хода: «перепиши его» на каждом ходе противоречило правилу журнала,
  // которое внутри автопрохода требует одной перезаписи за цепочку.
  check("отставшее резюме: срок назван границей хода", /перепиши до отдачи хода/.test(lag), lag);

  write("implement", { summary: "2026-07-25 19:00", sections: later });
  const fresh = ctx(run("preamble.mjs", { cwd: sandbox, hook_event_name: "UserPromptSubmit", prompt: "дальше" }));
  check("резюме свежее лога: шапка молчит про отставание", !fresh.includes("отстало"), fresh);

  // Журнал старого формата: заголовок «## Состояние задачи на <дата>» - не резюме.
  write("implement", { summary: null,
    sections: `${later}\n## Состояние задачи на 2026-07-25 12:00\n**сделано:** старое резюме\n` });
  const legacy = ctx(run("preamble.mjs", { cwd: sandbox, hook_event_name: "UserPromptSubmit", prompt: "дальше" }));
  check("старый заголовок резюме не считается «Состоянием»", legacy.includes("нет секции"), legacy);

  // Метка не читается как дата - свежесть недоказуема, просим перезаписать.
  write("implement", { summary: "без даты", sections: later });
  const nostamp = ctx(run("preamble.mjs", { cwd: sandbox, hook_event_name: "UserPromptSubmit", prompt: "дальше" }));
  check("«Состояние» без даты: шапка требует перезаписи", nostamp.includes("отстало"), nostamp);

  write("implement");
}

// --- 3. Шапка UserPromptSubmit: бюджет и содержимое ----------------------------
{
  const r = run("preamble.mjs", { cwd: sandbox, hook_event_name: "UserPromptSubmit",
    prompt: "продолжаем правку" });
  const c = ctx(r);
  const lines = c.split("\n").length;
  check("шапка: задача, этап, позиция", c.includes("21571") && c.includes("implement") && c.includes("5/13"), c);
  check(`шапка: бюджет <=20 строк (сейчас ${lines})`, lines <= 20, c);
  check("шапка: не больше 3 открытых пунктов", (c.match(/открыто:/g) || []).length <= 3, c);
  // Метки журнала ставит модель по этой строке: UTC вместо локального времени уехал бы на зону.
  check("шапка: метка времени локальная, не UTC", c.includes(`сейчас ${localHourStamp()}`), c);
}

// --- 4. Точный подъём журнала по номеру из промпта -----------------------------
{
  const r = run("preamble.mjs", { cwd: sandbox, hook_event_name: "UserPromptSubmit",
    prompt: "а что было по 21571 в прошлый раз?" });
  const c = ctx(r);
  check("номер == активная задача: без дубля ссылки", !c.includes("есть журнал"), c);

  const r2 = run("preamble.mjs", { cwd: sandbox, hook_event_name: "UserPromptSubmit",
    prompt: "посмотри заодно 99999" });
  const c2 = ctx(r2);
  check("чужой номер без журнала: ссылку не выдумал", !c2.includes("99999"), c2);

  // Резюме чужого журнала берётся из «Состояния», а не из хвоста лога.
  writeFileSync(join(volnaDir, "journal", "TASK-99123.md"), `---
task: 99123
title: "Прошлая задача"
type: task
stage: close
stages_done: [intake, analyze]
---

## Состояние · 2026-07-20 10:00

**сделано:** порт закрыт, тесты зелёные.

## implement · итерация 4 · 2026-07-19 09:00
**сделано:** отменённая гипотеза про масштаб.
`, "utf8");
  const r3 = run("preamble.mjs", { cwd: sandbox, hook_event_name: "UserPromptSubmit",
    prompt: "что было по 99123?" });
  const c3 = ctx(r3);
  check("чужой журнал: резюме из «Состояния», не из хвоста лога",
    c3.includes("порт закрыт") && !c3.includes("отменённая гипотеза"), c3);

  // Идентификатор задачи трекера бывает строковым ключом (Jira), а не числом.
  writeFileSync(join(volnaDir, "journal", "TASK-ABC-2228.md"), `---
task: ABC-2228
title: "Задача с ключом"
type: task
stage: plan
stages_done: [intake]
---

## Состояние · 2026-08-01 10:00

**сделано:** карточка прочитана.
`, "utf8");
  const r4 = run("preamble.mjs", { cwd: sandbox, hook_event_name: "UserPromptSubmit",
    prompt: "а что по ABC-2228?" });
  check("ключ задачи в промпте поднимает журнал так же, как номер",
    ctx(r4).includes("TASK-ABC-2228.md"), ctx(r4));

  const r5 = run("preamble.mjs", { cwd: sandbox, hook_event_name: "UserPromptSubmit",
    prompt: "проверь UTF-8 в файле и заодно ABC-2228" });
  check("слово через дефис не перехватывает ход у настоящего ключа",
    ctx(r5).includes("TASK-ABC-2228.md"), ctx(r5));

  // Id task-tracker - префикс вида в нижнем регистре и номер; голый короткий номер не узнаётся.
  writeFileSync(join(volnaDir, "journal", "TASK-feature-12.md"), `---
task: feature-12
title: "Задача локального трекера"
type: task
stage: plan
stages_done: [intake]
---

## Состояние · 2026-10-12 10:00

**сделано:** постановка прочитана.
`, "utf8");
  const r6 = run("preamble.mjs", { cwd: sandbox, hook_event_name: "UserPromptSubmit",
    prompt: "а что по feature-12?" });
  check("id task-tracker с префиксом в промпте поднимает журнал", ctx(r6).includes("TASK-feature-12.md"), ctx(r6));
  const r7 = run("preamble.mjs", { cwd: sandbox, hook_event_name: "UserPromptSubmit",
    prompt: "а что по 12?" });
  check("голый номер 12 журнал feature-12 не поднимает", !ctx(r7).includes("feature-12"), ctx(r7));
  rmSync(join(volnaDir, "journal", "TASK-feature-12.md"));
}

// --- 5. muted глушит шапку, но не гейт -----------------------------------------
{
  write("implement", { muted: true });
  const r = run("preamble.mjs", { cwd: sandbox, hook_event_name: "UserPromptSubmit", prompt: "правим" });
  check("muted: шапки нет", r.out === "", r.out);

  const g = run("gate.mjs", { cwd: sandbox, hook_event_name: "PreToolUse", tool_name: "Bash",
    tool_input: { command: "git commit -m \"21571 правка\"" } });
  check("muted: гейт всё равно работает", decision(g).permissionDecision === "deny", g.out);
  write("implement");
}

// --- 5а. Фаза задачи: пауза и блокировка видны, «в работе» молчит ---------------
{
  const state = (extra) => writeFileSync(join(volnaDir, "state.json"),
    JSON.stringify({ active: "21571", updated: "2026-07-25T12:30", ...extra }), "utf8");

  state({ phase: "paused" });
  const head = ctx(run("preamble.mjs", { cwd: sandbox, hook_event_name: "UserPromptSubmit", prompt: "дальше" }));
  check("пауза названа в шапке", head.includes("пауза"), head);
  const start = ctx(run("session-start.mjs", { cwd: sandbox, hook_event_name: "SessionStart" }));
  check("пауза: продолжать только по слову человека", /снимаем ли паузу/.test(start), start);

  state({ phase: "blocked", blocked: "нет доступа к трекеру" });
  const blockedHead = ctx(run("preamble.mjs", { cwd: sandbox, hook_event_name: "UserPromptSubmit", prompt: "дальше" }));
  check("блокировка названа с причиной", blockedHead.includes("блок") && blockedHead.includes("доступа"), blockedHead);

  // Фаза по умолчанию - «в работе»: журналы, заведённые до появления ключа, не должны шуметь
  state({});
  const quiet = ctx(run("preamble.mjs", { cwd: sandbox, hook_event_name: "UserPromptSubmit", prompt: "дальше" }));
  check("без ключа фазы шапка о ней молчит", !quiet.includes("пауза") && !quiet.includes("блок"), quiet);

  // Опечатка в ЗНАЧЕНИИ не прячет задачу: задача видна, фаза читается как «в работе»
  state({ phase: "пауза" });
  const typo = ctx(run("preamble.mjs", { cwd: sandbox, hook_event_name: "UserPromptSubmit", prompt: "дальше" }));
  check("неизвестная фаза не прячет задачу", typo.includes("21571") && !typo.includes("пауза"), typo);

  // А вот опечатка в ИМЕНИ ключа по-прежнему называется вслух
  state({ phasa: "paused" });
  const badKey = ctx(run("preamble.mjs", { cwd: sandbox, hook_event_name: "UserPromptSubmit", prompt: "дальше" }));
  check("неизвестный ключ фазы назван", badKey.includes("phasa"), badKey);

  write("implement");
}

// --- 5б. Незакрытый замок чек-пойнта -------------------------------------------
{
  write("implement", { sections: "\n**чек-пойнт начат:** 2026-07-25 14:00\n" });
  const head = ctx(run("preamble.mjs", { cwd: sandbox, hook_event_name: "UserPromptSubmit", prompt: "дальше" }));
  check("незакрытый чек-пойнт: шапка не велит верить «Состоянию»",
    /не закрыт/.test(head) && /не доверяй/.test(head), head);
  const start = ctx(run("session-start.mjs", { cwd: sandbox, hook_event_name: "SessionStart" }));
  check("незакрытый чек-пойнт виден и при старте сессии", /не закрыт/.test(start), start);

  write("implement", { sections: "\n**чек-пойнт начат:** 2026-07-25 14:00\n**чек-пойнт закрыт:** 2026-07-25 14:05\n" });
  const closed = ctx(run("preamble.mjs", { cwd: sandbox, hook_event_name: "UserPromptSubmit", prompt: "дальше" }));
  check("закрытый чек-пойнт находкой не становится", !/не закрыт/.test(closed), closed);
  write("implement");
}

// --- 5в. Возобновление разоружает автопроход -----------------------------------
{
  write("implement");
  const start = ctx(run("session-start.mjs", { cwd: sandbox, hook_event_name: "SessionStart" }));
  check("старт сессии: первый ход отдаётся человеку",
    /первый ход - человеку/.test(start), start);
  check("старт сессии: набранная человеком команда названа его словом",
    /Набранная им команда \(\/volna:task, команда этапа\) - уже его слово/.test(start), start);
}

// --- 6. Гейт commit: нет записи по этапу -> deny, есть -> пропуск --------------
{
  const g = run("gate.mjs", { cwd: sandbox, hook_event_name: "PreToolUse", tool_name: "Bash",
    tool_input: { command: "git commit -m \"21571 правка\"" } });
  const d = decision(g);
  check("commit без записи этапа: deny", d.permissionDecision === "deny", g.out);
  check("commit deny: сказано, что дописать", /implement/.test(d.permissionDecisionReason || ""), g.out);

  write("implement", { sections: "\n## implement · итерация 1 · 2026-07-25 13:00\n**что:** правка\n**сделано:** собрано\n" });
  const g2 = run("gate.mjs", { cwd: sandbox, hook_event_name: "PreToolUse", tool_name: "Bash",
    tool_input: { command: "git commit -m \"21571 правка\"" } });
  check("commit с записью этапа: пропуск", g2.out === "" && g2.code === 0, g2.out);
}

// --- 6b. Разросшееся «Состояние» и подпункты не по шаблону ---------------------
{
  // Резюме на 8 КБ: «цель задачи» - законное уточнение имени подпункта, а «### Следующий шаг» -
  // заголовок вместо подпункта, и пропавшими названы именно «сделано» и «следующий шаг».
  const fat = "**цель задачи:** сверка видов с эталоном.\n" +
    `**решение человека:** вариант Б.\n${"**установлено:** длинная выкладка про эталон. ".repeat(200)}\n` +
    "### Следующий шаг\n1. разобрать вид логотипа.\n";
  write("implement", { summary: "2026-07-25 12:30" });
  const statePath = join(volnaDir, "journal", "TASK-21571.md");
  const original = readFileSync(statePath, "utf8");
  writeFileSync(statePath,
    original.replace(/## Состояние · 2026-07-25 12:30[\s\S]*?(?=\n## intake)/, `## Состояние · 2026-07-25 12:30\n\n${fat}`),
    "utf8");

  const c = ctx(run("preamble.mjs", { cwd: sandbox, hook_event_name: "UserPromptSubmit", prompt: "правим" }));
  check("разросшееся «Состояние»: шапка называет размер", /разрослось \(\d+ КБ\)/.test(c), c);
  check("подпункты не по шаблону: шапка называет пропавшие",
    /нет подпунктов .*сделано.*следующий шаг/.test(c), c);
  check("уточнение после имени подпункта пропажей не считается", !/нет подпунктов .*цель/.test(c), c);

  const s = ctx(run("session-start.mjs", { cwd: sandbox, hook_event_name: "SessionStart" }));
  check("SessionStart: сказано, куда унести разросшееся", s.includes(".volna/wiki/") && /КБ вместо экрана/.test(s), s);

  // Нормальное резюме по шаблону - ни одного из двух предупреждений.
  write("implement");
  const ok = ctx(run("preamble.mjs", { cwd: sandbox, hook_event_name: "UserPromptSubmit", prompt: "правим" }));
  check("резюме по шаблону: предупреждений нет",
    !/разрослось/.test(ok) && !/нет подпунктов/.test(ok), ok);

  // На задаче из частей естественная форма подпункта - «сделано в части N»; строгое имя объявляло
  // её отсутствующей на каждом ходе, хотя подпункт есть.
  const parted = readFileSync(statePath, "utf8").replace("**сделано:**", "**сделано в части 2:**");
  writeFileSync(statePath, parted, "utf8");
  const withPart = ctx(run("preamble.mjs", { cwd: sandbox, hook_event_name: "UserPromptSubmit", prompt: "правим" }));
  check("«сделано в части N» считается подпунктом «сделано»", !/нет подпунктов/.test(withPart), withPart);

  // Уточнение отделяется пробелом: иначе чужой подпункт закрывал бы требование своим именем.
  writeFileSync(statePath, readFileSync(statePath, "utf8").replace("**сделано в части 2:**", "**сделано-не-то:**"), "utf8");
  const wrongName = ctx(run("preamble.mjs", { cwd: sandbox, hook_event_name: "UserPromptSubmit", prompt: "правим" }));
  check("подпункт с приклеенным уточнением за «сделано» не идёт", /нет подпунктов .*сделано/.test(wrongName), wrongName);

  write("implement");
}

// --- 6a. Журнал из двух файлов: состояние отдельно, лог отдельно ---------------
{
  const statePath = join(volnaDir, "journal", "TASK-21571.md");
  const logPath = join(volnaDir, "journal", "logs", "TASK-21571.log.md");
  mkdirSync(join(volnaDir, "journal", "logs"), { recursive: true });
  const stateFile = (summary) => `---
task: 21571
title: "Клапан не рисуется при зеркале"
type: bug
mode: tracker
stage: implement
stages_done: [intake, analyze]
open: []
started: 2026-07-25T10:12
updated: ${summary.replace(" ", "T")}
---

# 21571 — Клапан не рисуется при зеркале

## Состояние · ${summary}

**цель:** клапан должен рисоваться на зеркальном изделии.
**сделано:** воспроизведено на позиции 3 заказа 100500.
**следующий шаг:** 1. снять радиус дуги с эталона.
`;
  writeFileSync(statePath, stateFile("2026-07-25 12:30"), "utf8");
  writeFileSync(logPath,
    "# 21571 — лог итераций\n\n## intake · итерация 1 · 2026-07-25 10:12\n**что:** принята задача.\n", "utf8");
  writeFileSync(join(volnaDir, "state.json"),
    JSON.stringify({ active: "21571", updated: "2026-07-25T12:30" }), "utf8");

  const c = ctx(run("preamble.mjs", { cwd: sandbox, hook_event_name: "UserPromptSubmit", prompt: "правим" }));
  check("два файла: шапка печатает задачу и этап", c.includes("21571") && c.includes("implement"), c);
  check("два файла: свежее резюме не считается отставшим", !c.includes("отстало"), c);

  // Секции этапа нет в логе - коммит не пропускаем, и в отказе назван именно лог-файл.
  const g = run("gate.mjs", { cwd: sandbox, hook_event_name: "PreToolUse", tool_name: "Bash",
    tool_input: { command: "git commit -m \"21571 правка\"" } });
  check("два файла: commit без записи этапа -> deny", decision(g).permissionDecision === "deny", g.out);
  check("два файла: deny указывает journal/logs/TASK-21571.log.md",
    /journal\/logs\/TASK-21571\.log\.md/.test(decision(g).permissionDecisionReason || ""), g.out);

  appendFileSync(logPath, "\n## implement · итерация 1 · 2026-07-25 13:00\n**что:** правка\n", "utf8");
  const g2 = run("gate.mjs", { cwd: sandbox, hook_event_name: "PreToolUse", tool_name: "Bash",
    tool_input: { command: "git commit -m \"21571 правка\"" } });
  check("два файла: commit с записью в логе -> пропуск", g2.out === "" && g2.code === 0, g2.out);

  // Резюме в одном файле, последняя запись в другом: отставание обязано находиться между файлами.
  appendFileSync(logPath, "\n## implement · итерация 2 · 2026-07-25 15:00\n**что:** ещё правка\n", "utf8");
  const c2 = ctx(run("preamble.mjs", { cwd: sandbox, hook_event_name: "UserPromptSubmit", prompt: "правим" }));
  check("два файла: отставшее «Состояние» замечено", /отстало от лога/.test(c2), c2);

  // Прежняя раскладка (0.1.26): лог лежал рядом с состоянием, а не в logs/ - читается как есть.
  rmSync(logPath, { force: true });
  const besideLog = join(volnaDir, "journal", "TASK-21571.log.md");
  writeFileSync(besideLog,
    "# 21571 — лог итераций\n\n## implement · итерация 1 · 2026-07-25 13:00\n**что:** правка\n", "utf8");
  const gOld = run("gate.mjs", { cwd: sandbox, hook_event_name: "PreToolUse", tool_name: "Bash",
    tool_input: { command: "git commit -m \"21571 правка\"" } });
  check("лог рядом с состоянием (0.1.26): commit проходит", gOld.out === "" && gOld.code === 0, gOld.out);

  writeFileSync(statePath, stateFile("2026-07-25 12:30"), "utf8");
  rmSync(besideLog, { force: true });
  write("implement", { sections: "\n## implement · итерация 1 · 2026-07-25 13:00\n**что:** правка\n**сделано:** собрано\n" });
}

// --- 7. Гейт push: этап доставки не начат -> deny; начат + bug без fix_task -> warn
{
  const p = run("gate.mjs", { cwd: sandbox, hook_event_name: "PreToolUse", tool_name: "Bash",
    tool_input: { command: "git push -u origin HEAD" } });
  check("push вне этапа deliver: deny", decision(p).permissionDecision === "deny", p.out);
  check("push deny: назван этап доставки",
    /deliver/.test(decision(p).permissionDecisionReason || ""), p.out);

  // Коммит - шаг deliver: на самом этапе push проходит по одному «да», второй записи не нужно.
  write("deliver", { done: ["intake", "analyze", "implement"],
    sections: "\n## deliver · итерация 1 · 2026-07-25 14:00\n**что:** коммит\n**сделано:** зафиксировано\n" });
  const p2 = run("gate.mjs", { cwd: sandbox, hook_event_name: "PreToolUse", tool_name: "Bash",
    tool_input: { command: "git push" } });
  let sys = "";
  try { sys = JSON.parse(p2.out)?.systemMessage ?? ""; } catch { /* пусто */ }
  check("push для бага без fix_task: предупреждение, не блок", sys.includes("fix_task"), p2.out);

  write("deliver", { fix_task: "21572", done: ["intake", "analyze", "implement"],
    sections: "\n## deliver · итерация 1 · 2026-07-25 14:00\n**что:** коммит\n**сделано:** зафиксировано\n" });
  const p3 = run("gate.mjs", { cwd: sandbox, hook_event_name: "PreToolUse", tool_name: "Bash",
    tool_input: { command: "git push" } });
  check("push с fix_task: пропуск", p3.out === "", p3.out);

  // Журнал задачи, начатой до объединения и переименования этапов: прежние имена этапа
  // доставки («commit», «push-pr») тоже открывают push.
  write("push-pr", { fix_task: "21572", done: ["intake", "analyze", "implement"],
    sections: "\n## push-pr · итерация 1 · 2026-07-25 14:00\n**что:** коммит\n**сделано:** зафиксировано\n" });
  const pOld = run("gate.mjs", { cwd: sandbox, hook_event_name: "PreToolUse", tool_name: "Bash",
    tool_input: { command: "git push" } });
  check("push при старом этапе push-pr в журнале: пропуск", pOld.out === "", pOld.out);

  write("implement", { fix_task: "21572", done: ["intake", "analyze", "implement", "commit"],
    sections: "\n## commit · итерация 1 · 2026-07-25 14:00\n**что:** коммит\n**сделано:** зафиксировано\n" });
  const p4 = run("gate.mjs", { cwd: sandbox, hook_event_name: "PreToolUse", tool_name: "Bash",
    tool_input: { command: "git push" } });
  check("push при старом этапе commit в журнале: пропуск", p4.out === "", p4.out);
}

// --- 7b. Локальная задача (mode: local): push не блокируется, commit - блокируется
{
  const localId = "260730-flow-local-mode";
  const localJournal = `---
task: ${localId}
title: "Локальный режим флоу"
type: research
mode: local
tracker:
source: текст в журнале
stage: implement
stages_done: [intake, analyze, plan]
open: []
started: 2026-07-30T10:00
updated: 2026-07-30T11:00
---

## Состояние · 2026-07-30 11:00

**цель:** проверить флоу без трекера.
**сделано:** журнал ведётся под локальным id.
**следующий шаг:** 1. дописать правила этапов.
`;
  writeFileSync(join(volnaDir, "journal", `TASK-${localId}.md`), localJournal, "utf8");
  writeFileSync(join(volnaDir, "state.json"),
    JSON.stringify({ active: localId, updated: "2026-07-30T11:00" }), "utf8");

  const head = ctx(run("preamble.mjs", { cwd: sandbox, hook_event_name: "UserPromptSubmit",
    prompt: "продолжаем" }));
  check("локальный id в шапке: задача названа", head.includes(localId), head);

  // Доставки у локальной задачи нет вовсе, поэтому push вне deliver - не нарушение процесса.
  const p = run("gate.mjs", { cwd: sandbox, hook_event_name: "PreToolUse", tool_name: "Bash",
    tool_input: { command: "git push" } });
  check("push при mode: local: гейт молчит", p.out === "" && p.code === 0, p.out);

  // Запись журнала по этапу требуется в любом режиме: контекст уходит одинаково.
  const g = run("gate.mjs", { cwd: sandbox, hook_event_name: "PreToolUse", tool_name: "Bash",
    tool_input: { command: "git commit -m \"260730-flow-local-mode правила этапов\"" } });
  check("commit при mode: local без записи этапа: deny",
    decision(g).permissionDecision === "deny", g.out);

  // Локальный id, упомянутый в промпте при другой активной задаче, поднимает свой журнал.
  write("implement", { sections: "\n## implement · итерация 1 · 2026-07-25 13:00\n**что:** правка\n**сделано:** собрано\n" });
  const mention = ctx(run("preamble.mjs", { cwd: sandbox, hook_event_name: "UserPromptSubmit",
    prompt: `а что было по ${localId}?` }));
  check("упомянутый локальный id: журнал найден",
    mention.includes(`Про ${localId} есть журнал`), mention);
  check("упомянутый локальный id: не обрезан до даты",
    !mention.includes("Про 260730 есть"), mention);
}

// --- 7a. Гейт молчит, когда git идёт в стороннем репозитории -------------------
{
  write("implement", { done: ["intake", "analyze"] });

  // Сторонний каталог берётся рядом с песочницей: абсолютные пути машины в тест не зашиваем.
  const foreign = resolve(sandbox, "..", "сторонний-репозиторий").replace(/\\/g, "/");
  const foreignMsys = foreign.replace(/^([A-Za-z]):/, (_m, d) => `/${d.toLowerCase()}`);

  const outside = run("gate.mjs", { cwd: sandbox, hook_event_name: "PreToolUse", tool_name: "Bash",
    tool_input: { command: `cd ${foreign} && git push origin main` } });
  check("push в стороннем репозитории: гейт молчит", outside.out === "", outside.out);

  const outsideMsys = run("gate.mjs", { cwd: sandbox, hook_event_name: "PreToolUse", tool_name: "Bash",
    tool_input: { command: `cd ${foreignMsys} && git commit -m "правка"` } });
  check("commit в стороннем репозитории (путь Git Bash): гейт молчит", outsideMsys.out === "", outsideMsys.out);

  const inside = run("gate.mjs", { cwd: sandbox, hook_event_name: "PreToolUse", tool_name: "Bash",
    tool_input: { command: `cd ${sandbox.replace(/\\/g, "/")} && git push` } });
  check("push в рабочем каталоге: гейт работает", decision(inside).permissionDecision === "deny", inside.out);

  const nested = run("gate.mjs", { cwd: sandbox, hook_event_name: "PreToolUse", tool_name: "Bash",
    tool_input: { command: "cd подпроект && git push" } });
  check("push в репозитории внутри рабочего каталога: гейт работает",
    decision(nested).permissionDecision === "deny", nested.out);
}

// --- 7c. Граница репозитория: .volna соседнего проекта не подхватывается -------
{
  write("implement", { sections: "\n## implement · итерация 1 · 2026-07-25 13:00\n**что:** правка\n" });

  // Репозиторий внутри песочницы: свой .git, своего .volna нет. Выше по дереву .volna есть,
  // но он принадлежит другому проекту - «Волна» туда подниматься не должна.
  const own = join(sandbox, "соседний-репозиторий");
  mkdirSync(join(own, ".git"), { recursive: true });

  for (const hook of ["session-start.mjs", "preamble.mjs"]) {
    const r = run(hook, { cwd: own, hook_event_name: "X", prompt: "продолжаем" });
    check(`репозиторий без .volna: ${hook} молчит`, r.out === "", r.out);
  }
  const g = run("gate.mjs", { cwd: own, hook_event_name: "PreToolUse", tool_name: "Bash",
    tool_input: { command: "git commit -m правка" } });
  check("репозиторий без .volna: гейт не вмешивается", g.out === "" && g.code === 0, g.out);

  // Подкаталог того же репозитория - тот же случай: граница считается от корня с .git.
  const deep = join(own, "src", "модуль");
  mkdirSync(deep, { recursive: true });
  const r2 = run("preamble.mjs", { cwd: deep, hook_event_name: "UserPromptSubmit", prompt: "тест" });
  check("подкаталог чужого репозитория: шапки нет", r2.out === "", r2.out);
}

// --- 7d. Профиль проекта: «трекер: нет» снимает гейт с push --------------------
{
  write("implement", { done: ["intake", "analyze"] });
  const projectMd = join(volnaDir, "project.md");

  writeFileSync(projectMd, "# Настройки\n\n## Профиль\n\n- трекер: нет\n- доставка: commit+push\n\n## Команды\n", "utf8");
  const p = run("gate.mjs", { cwd: sandbox, hook_event_name: "PreToolUse", tool_name: "Bash",
    tool_input: { command: "git push" } });
  check("профиль «трекер: нет»: push не блокируется", p.out === "" && p.code === 0, p.out);

  writeFileSync(projectMd, "## Профиль\n\n- трекер: tfs\n", "utf8");
  const p2 = run("gate.mjs", { cwd: sandbox, hook_event_name: "PreToolUse", tool_name: "Bash",
    tool_input: { command: "git push" } });
  check("профиль «трекер: tfs»: push вне deliver блокируется",
    decision(p2).permissionDecision === "deny", p2.out);

  rmSync(projectMd, { force: true });
  const p3 = run("gate.mjs", { cwd: sandbox, hook_event_name: "PreToolUse", tool_name: "Bash",
    tool_input: { command: "git push" } });
  check("профиля нет: поведение прежнее, push блокируется",
    decision(p3).permissionDecision === "deny", p3.out);

  // Парсер профиля отдельно: значения читаются, комментарий и регистр не мешают.
  mkdirSync(join(sandbox, "профиль", ".volna"), { recursive: true });
  writeFileSync(join(sandbox, "профиль", ".volna", "project.md"),
    "## Профиль\n\n- репозитории: Один   # комментарий\n- трекер: нет\n\n## Репозитории\n\n- трекер: tfs\n",
    "utf8");
  const profile = readProfile(join(sandbox, "профиль", ".volna"));
  check("профиль: значение с комментарием прочитано", profile["репозитории"] === "один",
    JSON.stringify(profile));
  check("профиль: строка из чужой секции не подхвачена", profile["трекер"] === "нет",
    JSON.stringify(profile));
  check("профиль: «трекер: нет» распознан", hasTracker(profile) === false, JSON.stringify(profile));
  check("профиля нет: трекер считается настроенным", hasTracker(readProfile(volnaDir)) === true);

  // Незаполненный профиль (плейсхолдеры шаблона) - не ответ: гейт остаётся на месте.
  writeFileSync(join(sandbox, "профиль", ".volna", "project.md"),
    "## Профиль\n\n- трекер: <нет|tfs>\n- репозитории: <один|несколько>\n", "utf8");
  const blank = readProfile(join(sandbox, "профиль", ".volna"));
  check("плейсхолдер: распознан как незаполненное", isPlaceholder(blank["трекер"]), JSON.stringify(blank));
  check("плейсхолдер: трекер не считается выключенным", hasTracker(blank) === true, JSON.stringify(blank));

  writeFileSync(projectMd, "## Профиль\n\n- трекер: <нет|tfs>\n", "utf8");
  const p4 = run("gate.mjs", { cwd: sandbox, hook_event_name: "PreToolUse", tool_name: "Bash",
    tool_input: { command: "git push" } });
  check("незаполненный профиль: push вне deliver всё равно блокируется",
    decision(p4).permissionDecision === "deny", p4.out);
  rmSync(projectMd, { force: true });
}

// --- 7e. Пустое поле frontmatter - строка, а не пустой массив ------------------
{
  // Пустой массив истинен, поэтому `if (fm.branch)` пропускал незаполненное поле, и шапка
  // печатала разделитель без значения на каждой задаче до создания ветки.
  const fm = parseFrontmatter([
    "---",
    "task: 21571",
    "branch:",
    "repos: []",
    "open:",
    "  - первый пункт",
    "skipped:",
    "---",
  ].join("\n"));
  check("пустое поле: строка, а не []", fm.branch === "", JSON.stringify(fm.branch));
  check("пустое поле: не проходит проверку на истинность", !fm.branch, JSON.stringify(fm.branch));
  check("inline [] остаётся массивом", Array.isArray(fm.repos) && fm.repos.length === 0,
    JSON.stringify(fm.repos));
  check("блочный список читается", Array.isArray(fm.open) && fm.open[0] === "первый пункт",
    JSON.stringify(fm.open));
  check("пустой блочный список: тоже строка", fm.skipped === "", JSON.stringify(fm.skipped));

  const quoted = parseFrontmatter([
    "---",
    "open: [\"вердикт на стенде: анкета, кабинет, привязка\", 'второй, с запятой', третий]",
    "---",
  ].join("\n"));
  check("inline-список: запятая внутри кавычек не делит пункт",
    Array.isArray(quoted.open) && quoted.open.length === 3 &&
    quoted.open[0] === "вердикт на стенде: анкета, кабинет, привязка" && quoted.open[1] === "второй, с запятой",
    JSON.stringify(quoted.open));

  const noBranch = journal("intake", { done: [] }).replace(
    "branch: bugfix/21571-klapan-mirror", "branch:");
  writeFileSync(join(volnaDir, "journal", "TASK-21571.md"), noBranch, "utf8");
  writeFileSync(join(volnaDir, "state.json"), JSON.stringify({ active: "21571" }), "utf8");
  const head = ctx(run("preamble.mjs", { cwd: sandbox, hook_event_name: "UserPromptSubmit",
    prompt: "продолжаем" }));
  check("шапка без ветки: нет пустого разделителя", !/·\s+·/.test(head), head);
  check("шапка без ветки: задача и этап на месте",
    head.includes("21571") && head.includes("intake"), head);

  const start = ctx(run("session-start.mjs", { cwd: sandbox, hook_event_name: "SessionStart" }));
  check("SessionStart без ветки: нет пустого разделителя", !/·\s+·/.test(start), start);
}

// --- 8. Гейт не трогает посторонние команды -----------------------------------
{
  for (const cmd of ["git status", "npm run build", "git log --oneline", "echo commit"]) {
    const r = run("gate.mjs", { cwd: sandbox, hook_event_name: "PreToolUse", tool_name: "Bash",
      tool_input: { command: cmd } });
    check(`гейт молчит на «${cmd}»`, r.out === "", r.out);
  }
  const r = run("gate.mjs", { cwd: sandbox, hook_event_name: "PreToolUse", tool_name: "Write",
    tool_input: { file_path: "x.md" } });
  check("гейт молчит на не-Bash инструменте", r.out === "", r.out);

  write("implement");   // этап без секции в логе: настоящий коммит гейт отклоняет
  const quiet = {
    "commit-tree": "git commit-tree abc123 -m \"проба\"",
    "heredoc со словами коммита": "cat >> .volna/journal/logs/x.log.md <<EOF\nгейт сработал на git commit-tree\nEOF",
    "строка в кавычках": "echo \"потом git commit -m правка\"",
  };
  for (const [name, cmd] of Object.entries(quiet)) {
    const q = run("gate.mjs", { cwd: sandbox, hook_event_name: "PreToolUse", tool_name: "Bash",
      tool_input: { command: cmd } });
    check(`гейт молчит: ${name}`, q.out === "", q.out);
  }
  const withC = run("gate.mjs", { cwd: sandbox, hook_event_name: "PreToolUse", tool_name: "Bash",
    tool_input: { command: "git -C . commit -m \"правка\"" } });
  check("git -C путь commit гейт распознаёт", decision(withC).permissionDecision === "deny", withC.out);
  const afterHeredoc = run("gate.mjs", { cwd: sandbox, hook_event_name: "PreToolUse", tool_name: "Bash",
    tool_input: { command: "cat >> x.md <<'EOF'\nтекст\nEOF\ngit commit -m \"правка\"" } });
  check("коммит после heredoc гейт распознаёт", decision(afterHeredoc).permissionDecision === "deny", afterHeredoc.out);
  for (const [name, cmd] of Object.entries({
    "апострофы внутри двойных кавычек": "echo \"don't\" \"won't\" && git commit -m \"правка\"",
    "<< внутри строки": "echo \"a <<EOF b\"\ngit commit -m \"правка\"",
  })) {
    const g = run("gate.mjs", { cwd: sandbox, hook_event_name: "PreToolUse", tool_name: "Bash",
      tool_input: { command: cmd } });
    check(`коммит виден: ${name}`, decision(g).permissionDecision === "deny", g.out);
  }
  check("отказ гейта говорит, что команда не выполнялась",
    /не выполнялась/.test(decision(afterHeredoc).permissionDecisionReason ?? ""), afterHeredoc.out);
}

// --- 9. Битый state.json и битый frontmatter не ломают hooks -------------------
{
  writeFileSync(join(volnaDir, "state.json"), "{ это не json", "utf8");
  const r = run("preamble.mjs", { cwd: sandbox, hook_event_name: "UserPromptSubmit", prompt: "тест" });
  check("битый state.json: тихий выход", r.code === 0 && r.out === "", `code=${r.code} out=${r.out}`);

  write("implement");
  writeFileSync(join(volnaDir, "journal", "TASK-21571.md"), "нет frontmatter вообще", "utf8");
  const r2 = run("session-start.mjs", { cwd: sandbox, hook_event_name: "SessionStart" });
  check("журнал без frontmatter: код 0", r2.code === 0, `code=${r2.code}`);
}

// --- 9а. Неопознанный ключ state.json: молчать о нём дороже всего --------------
// Ключ `active_task` вместо `active` даёт активную задачу «на бумаге»: шапка не печатается, гейт
// на коммит не срабатывает, и снаружи это выглядит как «Волна» просто не сопровождает
{
  const badKeys = { active_task: "21571", updated: "2026-07-25T12:30" };
  writeFileSync(join(volnaDir, "state.json"), JSON.stringify(badKeys), "utf8");

  const p = run("preamble.mjs", { cwd: sandbox, hook_event_name: "UserPromptSubmit", prompt: "тест" });
  check("чужой ключ state.json: шапка говорит о нём вне задачи",
    ctx(p).includes("active_task") && ctx(p).includes("неизвестные ключи"), ctx(p) || `code=${p.code}`);

  const s = run("session-start.mjs", { cwd: sandbox, hook_event_name: "SessionStart" });
  check("чужой ключ state.json: начало сессии говорит о нём",
    ctx(s).includes("active_task"), ctx(s) || `code=${s.code}`);

  const g = run("gate.mjs", {
    cwd: sandbox, hook_event_name: "PreToolUse", tool_name: "Bash",
    tool_input: { command: "git commit -m x" },
  });
  const msg = (() => { try { return JSON.parse(g.out)?.systemMessage ?? ""; } catch { return ""; } })();
  check("чужой ключ state.json: гейт предупреждает, но не блокирует",
    msg.includes("active_task") && !g.out.includes("deny"), msg || g.out);

  // Заглушенный проект просил тишины, и предупреждение о настройке - такая же подсказка
  writeFileSync(join(volnaDir, "state.json"), JSON.stringify({ ...badKeys, muted: true }), "utf8");
  const pm = run("preamble.mjs", { cwd: sandbox, hook_event_name: "UserPromptSubmit", prompt: "тест" });
  check("заглушено: шапка о ключах молчит", pm.out === "", pm.out);
  const gm = run("gate.mjs", {
    cwd: sandbox, hook_event_name: "PreToolUse", tool_name: "Bash",
    tool_input: { command: "git commit -m x" },
  });
  check("заглушено: гейт о ключах всё равно говорит - это защита, а не сопровождение",
    gm.out.includes("active_task"), gm.out);

  // Обратная половина: исправный файл не даёт ни одной новой строки
  write("implement");
  const clean = run("preamble.mjs", { cwd: sandbox, hook_event_name: "UserPromptSubmit", prompt: "тест" });
  check("исправный state.json: о ключах не сказано ничего",
    !ctx(clean).includes("неизвестные ключи"), ctx(clean));

  check("список ключей обрезан: шапке нельзя расти без предела",
    (() => {
      writeFileSync(join(volnaDir, "state.json"),
        JSON.stringify({ a1: 1, a2: 2, a3: 3, a4: 4, a5: 5, a6: 6, a7: 7 }), "utf8");
      const r = run("preamble.mjs", { cwd: sandbox, hook_event_name: "UserPromptSubmit", prompt: "тест" });
      return ctx(r).includes("и ещё 2") && !ctx(r).includes("a7");
    })());
  write("implement");
}

// --- 9b. Задача из частей: «часть k из N» в шапке и в начале сессии -----------
{
  check("части нет: строка не печатается", partOf({}) === null, String(partOf({})));
  check("часть без общего числа: печатается один номер", partOf({ part: "2" }) === "2", partOf({ part: "2" }));
  check("часть и число частей: «k из N»", partOf({ part: "2", parts: "5" }) === "2 из 5",
    partOf({ part: "2", parts: "5" }));
  check("нечисловая часть игнорируется", partOf({ part: "вторая", parts: "5" }) === null,
    String(partOf({ part: "вторая", parts: "5" })));

  writeFileSync(join(volnaDir, "journal", "TASK-21571.md"), `---
task: 21571
title: "Клапан не рисуется при зеркале"
type: task
mode: local
part: 2
parts: 5
stage: implement
stages_done: [intake, analyze, spec, plan]
open: []
---

## Состояние · 2026-07-25 12:30

**цель:** довести работу частями.
**части:**
1. первая - сделано (2026-07-25, 3ч)
2. вторая - в работе
**сделано:** часть 1 закрыта.
**следующий шаг:** доделать часть 2.
`, "utf8");
  writeFileSync(join(volnaDir, "state.json"),
    JSON.stringify({ active: "21571", updated: "2026-07-25T12:30", muted: false }), "utf8");
  const p = run("preamble.mjs", { cwd: sandbox, hook_event_name: "UserPromptSubmit", prompt: "дальше" });
  check("шапка называет часть: частично сделанная задача видна сразу",
    ctx(p).includes("часть 2 из 5"), ctx(p));
  check("шапка считает остаток: сколько сделано и сколько осталось",
    ctx(p).includes("сделано 1, осталось 1"), ctx(p));
  const s = run("session-start.mjs", { cwd: sandbox, hook_event_name: "SessionStart" });
  check("начало сессии называет часть", ctx(s).includes("часть 2 из 5"), ctx(s));
  check("начало сессии печатает карту частей целиком",
    ctx(s).includes("1. первая - сделано") && ctx(s).includes("2. вторая - в работе"), ctx(s));
  check("начало сессии у журнала с частями называет миграцию на детей",
    ctx(s).includes("volna-task migrate 21571"), ctx(s));

  // Разбор списка частей: счёт остатка идёт из кода, а не из пересказа модели.
  const body = `**цель:** довести работу частями.
**части:**
1. схема хранения - сделано (2026-08-16, 3ч)
2. приём шага по форме - в работе
3. продолжение цепочки - не начата
4. миграция - снята: делаем отдельной задачей
**сделано:** часть 1 закрыта.
`;
  const prog = partsProgress(body);
  check("список частей: состояния разобраны по закрытому списку",
    prog.items.map((it) => it.state).join(",") === "сделано,в работе,не начата,снята",
    prog.items.map((it) => `${it.n}:${it.state}`).join(" "));
  check("состояние части опознаётся: границы слова на кириллице не срабатывают",
    prog.items[3].state === "снята", prog.items[3].state);
  check("«не начата» не засчитывается за «сделано»",
    prog.items[2].state === "не начата", prog.items[2].state);
  check("заголовок части отделён от состояния",
    prog.items[0].title === "схема хранения", prog.items[0].title);
  check("снятая часть выведена из остатка, но названа отдельно",
    partsLine(prog) === "сделано 1, осталось 2, снято 1", String(partsLine(prog)));
  check("текущая часть - та, что в работе", prog.current.n === 2, String(prog.current?.n));
  check("подпункта «части» нет: счёт не печатается",
    partsProgress("**цель:** одна задача.\n**сделано:** всё.") === null,
    String(partsProgress("**цель:** одна задача.")));
  check("подпункт есть, а пунктов нет: счёт не печатается",
    partsProgress("**части:** пока не делили\n**сделано:** -") === null,
    String(partsProgress("**части:** пока не делили")));

  // Гейт про части ничего не знает и знать не должен: он смотрит stage и секции лога.
  const g = run("gate.mjs", { cwd: sandbox, hook_event_name: "PreToolUse", tool_name: "Bash",
    tool_input: { command: "git commit -m \"21571 часть 2\"" } });
  check("поля части не мешают гейту требовать запись этапа",
    decision(g).permissionDecision === "deny", g.out);
  write("implement");
}

// --- 9в. Дерево задач: родитель читает статусы детей из их журналов ------------
{
  check("статус из поля: снята с причиной", JSON.stringify(taskStatus({ status: "снята: дубль" })) ===
    JSON.stringify({ status: "снята", reason: "дубль" }), JSON.stringify(taskStatus({ status: "снята: дубль" })));
  check("статус из поля: причина в скобках тоже причина",
    taskStatus({ status: "снята (отдельной задачей)" }).reason === "отдельной задачей",
    taskStatus({ status: "снята (отдельной задачей)" }).reason);
  check("статус из поля: «ждёт детей» и «ждет детей» одно и то же",
    taskStatus({ status: "ждет детей" }).status === "ждёт детей", taskStatus({ status: "ждет детей" }).status);
  check("статус с опечаткой называется «не названо», а не выводится молча",
    taskStatus({ status: "закончена", stage: "cleanup" }).status === "не названо",
    taskStatus({ status: "закончена" }).status);
  check("статус с опечаткой несёт само значение - его видно в шапке",
    taskStatus({ status: "закончена" }).reason === "закончена", taskStatus({ status: "закончена" }).reason);
  check("пустое поле статуса читается выводом по этапу, как у журнала без поля",
    taskStatus(parseFrontmatter("---\nstatus:\nstage: cleanup\n---\n")).status === "закрыта",
    taskStatus(parseFrontmatter("---\nstatus:\nstage: cleanup\n---\n")).status);
  check("журнал без статуса: неактивный на cleanup читается закрытым",
    taskStatus({ stage: "cleanup" }, false).status === "закрыта", taskStatus({ stage: "cleanup" }).status);
  check("журнал без статуса: активный на cleanup остаётся в работе",
    taskStatus({ stage: "cleanup" }, true).status === "в работе", taskStatus({ stage: "cleanup" }, true).status);
  check("дети из списка и из строки через запятую",
    childIds({ children: ["a", "b"] }).join() === "a,b" && childIds({ children: "a, b" }).join() === "a,b" &&
    childIds({ children: "" }).length === 0, JSON.stringify(childIds({ children: "a, b" })));

  const jdir = join(volnaDir, "journal");
  const task = (id, fields, title = id) => writeFileSync(join(jdir, `TASK-${id}.md`),
    `---\ntask: ${id}\ntitle: "${title}"\ntype: task\nmode: local\n${fields}\nopen: []\n---\n\n` +
    `## Состояние · 2026-09-29 10:00\n\n**цель:** ${title}.\n**следующий шаг:** дальше.\n`, "utf8");
  task("t-root", "parent: 21500\nstatus: ждёт детей\nchildren: [t-a, t-b, t-c, t-d]\nstage: spec", "учёт заказов");
  task("t-a", "parent: t-root\nstatus: закрыта\nstage: cleanup", "каркас");
  task("t-b", "parent: t-root\nstage: implement\nchildren:\n  - t-b1", "расчёт стоимости");
  task("t-c", "parent: t-root\nstatus: новая", "печать");
  task("t-d", "parent: t-root\nstatus: снята: отдельной задачей", "миграция");
  task("t-b1", "parent: t-b\nstatus: новая", "скидки");
  writeFileSync(join(volnaDir, "state.json"),
    JSON.stringify({ active: "t-b", updated: "2026-09-29T10:00" }), "utf8");

  check("ребёнок без журнала - внешняя ссылка, а не ошибка",
    readNode(volnaDir, "нет-такой").external === true, JSON.stringify(readNode(volnaDir, "нет-такой")));
  check("идентификатор с переходом вверх не читается как путь",
    readNode(volnaDir, "../state").external === true, JSON.stringify(readNode(volnaDir, "../state")));
  const up = ancestry(volnaDir, { parent: "t-root" }, "t-b");
  check("путь наверх кончается на родителе без журнала (US бага в трекере)",
    up.map((n) => n.id).join() === "t-root", up.map((n) => n.id).join());
  const prog = childrenProgress(volnaDir, readNode(volnaDir, "t-root"), "t-b");
  check("счёт детей: закрытый сделан, снятый вне остатка",
    childrenLine(prog) === "дети: сделано 1, осталось 2, снято 1", String(childrenLine(prog)));
  check("текущий ребёнок - активная задача, следующий - первый новый",
    prog.current?.id === "t-b" && prog.next?.id === "t-c", `${prog.current?.id} ${prog.next?.id}`);
  check("задача без детей: счёта детей нет", childrenProgress(volnaDir, {}, "x") === null, "");

  task("t-x", "parent: t-y\nstage: plan");
  task("t-y", "parent: t-x\nstage: plan");
  const loop = ancestry(volnaDir, { parent: "t-y" }, "t-x");
  check("замкнутая цепочка parent кончается отметкой цикла, а не зависанием",
    loop.at(-1)?.cycle === true && loop.length <= 2, JSON.stringify(loop));

  const tree = taskTree(volnaDir, "t-root", "t-b");
  check("дерево: корень, дети с отступом, внук глубже",
    tree[0].startsWith("t-root учёт заказов - ждёт детей") && tree[2].startsWith("  t-b ") &&
    tree[3].startsWith("    t-b1 "), tree.join(" | "));
  check("дерево: текущая задача отмечена", tree[2].endsWith("<- сейчас"), tree[2]);
  check("дерево: у снятого ребёнка названа причина",
    tree.some((l) => l.includes("t-d миграция - снята: отдельной задачей")), tree.join(" | "));
  check("дерево: предел глубины называет число скрытых детей",
    taskTree(volnaDir, "t-root", "t-b", { maxDepth: 1 })[2].includes("(детей: 1)"),
    taskTree(volnaDir, "t-root", "t-b", { maxDepth: 1 }).join(" | "));

  const p = ctx(run("preamble.mjs", { cwd: sandbox, hook_event_name: "UserPromptSubmit", prompt: "дальше" }));
  check("шапка ребёнка называет родителя и место в очереди", p.includes("· в t-root (2 из 4)"), p);
  check("шапка ребёнка со своими детьми печатает их счёт", p.includes("· дети: сделано 0, осталось 1"), p);
  check("шапка ребёнка в работе статус не печатает", !p.includes("· в работе"), p);
  const s = ctx(run("session-start.mjs", { cwd: sandbox, hook_event_name: "SessionStart" }));
  check("начало сессии печатает путь наверх", s.includes("Путь: t-b <- t-root"), s);
  check("начало сессии печатает дерево от корня",
    s.includes("Дерево задач:") && s.includes("t-root учёт заказов") && s.includes("t-c печать - новая"), s);
  check("начало сессии молчит о связи, когда родитель перечисляет ребёнка", !s.includes("не перечисляет"), s);

  writeFileSync(join(volnaDir, "state.json"),
    JSON.stringify({ active: "t-root", updated: "2026-09-29T10:00" }), "utf8");
  const pr = ctx(run("preamble.mjs", { cwd: sandbox, hook_event_name: "UserPromptSubmit", prompt: "дальше" }));
  check("шапка родителя: счёт детей и статус «ждёт детей»",
    pr.includes("· дети: сделано 1, осталось 2, снято 1") && pr.includes("· ждёт детей") && !pr.includes("· в 21500"), pr);

  task("t-typo", "parent: t-root\nstatus: закончена\nstage: plan", "опечатка");
  writeFileSync(join(volnaDir, "state.json"),
    JSON.stringify({ active: "t-typo", updated: "2026-09-29T10:00" }), "utf8");
  const pt = ctx(run("preamble.mjs", { cwd: sandbox, hook_event_name: "UserPromptSubmit", prompt: "дальше" }));
  check("шапка называет неопознанный статус его значением", pt.includes("· статус «закончена» не опознан"), pt);
  const so = ctx(run("session-start.mjs", { cwd: sandbox, hook_event_name: "SessionStart" }));
  check("начало сессии называет родителя, который не перечисляет ребёнка в children",
    so.includes("Родитель t-root не перечисляет t-typo в children"), so);
  const others = so.slice(so.indexOf("Другие незакрытые задачи:"));
  check("начало сессии перечисляет незакрытые задачи вне дерева", so.includes("Другие незакрытые задачи: ") &&
    others.includes("\n  t-x ") && others.includes("\n  t-y "), so);
  check("список других задач не повторяет дерево, закрытых и саму активную",
    !/\n  t-(a|b|c|root|typo) /.test(others), others);

  writeFileSync(join(volnaDir, "state.json"), JSON.stringify({ updated: "2026-09-29T10:00" }), "utf8");
  const none = ctx(run("session-start.mjs", { cwd: sandbox, hook_event_name: "SessionStart" }));
  check("начало сессии без активной задачи называет незакрытые", none.includes("активной задачи нет, незакрытых задач:") &&
    none.includes("\n  t-b расчёт стоимости - в работе"), none);
  check("список незакрытых держит пять строк, остаток - счётом", (none.match(/\n  [^.\s]/g) ?? []).length === 5 &&
    /\n  \.\.\. ещё \d+: volna-task list/.test(none), none);
  writeFileSync(join(volnaDir, "state.json"), JSON.stringify({ muted: true }), "utf8");
  check("заглушённое начало сессии без активной задачи списка не печатает",
    !ctx(run("session-start.mjs", { cwd: sandbox, hook_event_name: "SessionStart" })).includes("незакрытых"), "");

  writeFileSync(join(volnaDir, "state.json"),
    JSON.stringify({ active: "t-b", updated: "2026-09-29T10:00" }), "utf8");
  const g = run("gate.mjs", { cwd: sandbox, hook_event_name: "PreToolUse", tool_name: "Bash",
    tool_input: { command: "git commit -m \"t-b: расчёт\"" } });
  check("гейт на ребёнке требует запись этапа по журналу ребёнка",
    decision(g).permissionDecision === "deny", g.out);
  write("implement");
}

// --- 10. Порядок этапов: позиция k/N в шапке ----------------------------------
{
  check("порядок этапов: capture идёт перед deliver", stagePosition("capture") === 10, `${stagePosition("capture")}`);
  check("порядок этапов: deliver одиннадцатый", stagePosition("deliver") === 11, `${stagePosition("deliver")}`);
  check("порядок этапов: cleanup закрывает флоу", stagePosition("cleanup") === STAGES.length, `${stagePosition("cleanup")}/${STAGES.length}`);
  check("порядок этапов: имя вне списка даёт 0", stagePosition("push-pr") === 0, `${stagePosition("push-pr")}`);
}

// --- 11. Метка секции, ушедшая вперёд часов машины ----------------------------
{
  const journalFile = join(volnaDir, "journal", "TASK-21571.md");
  const future = "\n## implement · итерация 2 · 2099-01-01 10:00\n**что:** проба\n";
  const guard = (payload) => run("stamp-guard.mjs", {
    cwd: sandbox, hook_event_name: "PostToolUse", tool_name: "Edit",
    tool_input: { file_path: journalFile }, ...payload,
  });

  write("implement", { sections: future });
  const ahead = ctx(guard());
  check("метка в будущем: hook называет её сразу после записи",
    ahead.includes("2099-01-01 10:00") && ahead.includes("впереди часов"), ahead);
  check("метка в будущем: сказано, чем брать верную", ahead.includes("date"), ahead);

  const head = ctx(run("preamble.mjs", { cwd: sandbox, hook_event_name: "UserPromptSubmit", prompt: "дальше" }));
  check("метка в будущем: шапка страхует hook записи",
    head.includes("2099-01-01 10:00") && head.includes("впереди часов"), head);

  // Чужой файл РЕАЛЬНО существует и метку в будущем содержит: иначе тишина доказывала бы
  // только то, что файла нет, а не что hook смотрит на путь
  mkdirSync(join(sandbox, "docs"), { recursive: true });
  const alienFile = join(sandbox, "docs", "README.md");
  writeFileSync(alienFile, future, "utf8");
  const alien = guard({ tool_input: { file_path: alienFile } });
  check("запись не в журнал: hook молчит", alien.out === "" && alien.code === 0, alien.out);
  const read = guard({ tool_name: "Read", tool_input: { file_path: journalFile } });
  check("инструмент без записи: hook молчит", read.out === "", read.out);

  // Секция дописана heredoc'ом: в команде пути журнала нет, а метка в журнале активной задачи ушла
  const heredoc = { command: "cat >> \"$LOG\" <<'EOF'\n## implement\nEOF" };
  const bash = ctx(guard({ tool_name: "Bash", tool_input: heredoc }));
  check("запись через Bash: ушедшая метка журнала активной задачи названа в том же ходе",
    bash.includes("2099-01-01 10:00") && bash.includes("впереди часов"), bash);
  const ps = ctx(guard({ tool_name: "PowerShell", tool_input: { command: "Add-Content $log 'x'" } }));
  check("запись через PowerShell: ушедшая метка названа наравне с Bash", ps.includes("2099-01-01 10:00"), ps);

  write("implement", { muted: true, sections: future });
  check("сопровождение заглушено: hook молчит", guard().out === "", guard().out);
  const mutedBash = guard({ tool_name: "Bash", tool_input: heredoc });
  check("сопровождение заглушено: после Bash hook тоже молчит", mutedBash.out === "", mutedBash.out);

  write("implement");
  check("метка в прошлом: hook молчит", guard().out === "", guard().out);
  const calm = guard({ tool_name: "Bash", tool_input: { command: "git status" } });
  check("Bash при журнале без ушедших меток: hook молчит", calm.out === "" && calm.code === 0, calm.out);

  // Нет активной задачи: shell-команда не повод искать журнал
  writeFileSync(join(volnaDir, "state.json"), JSON.stringify({ active: "", updated: "2026-07-25T12:30" }), "utf8");
  const idle = guard({ tool_name: "Bash", tool_input: heredoc });
  check("Bash без активной задачи: hook молчит", idle.out === "" && idle.code === 0, idle.out);
  write("implement");

  const now = new Date(2026, 8, 22, 15, 50);
  check("допуск в минуту: метка следующей минуты находкой не считается",
    stampAhead("## implement · итерация 1 · 2026-09-22 15:51", now) === null,
    JSON.stringify(stampAhead("## implement · итерация 1 · 2026-09-22 15:51", now)));
  check("метка «Состояния» проверяется наравне с секциями лога",
    stampAhead("## Состояние · 2026-09-22 17:00", now)?.minutes === 70,
    JSON.stringify(stampAhead("## Состояние · 2026-09-22 17:00", now)));
  check("расхождение названо крупной единицей: минуты, часы, дни",
    aheadLabel(20) === "20 мин" && aheadLabel(180) === "3 ч" && aheadLabel(2880) === "2 дн",
    `${aheadLabel(20)} / ${aheadLabel(180)} / ${aheadLabel(2880)}`);
}

// Ядро прозы volna-craft: SessionStart кладёт раздел "Ядро" скилла humanizer (plugins/volna-craft/hooks/prose-core.mjs)
{
  console.log("\n-- volna-craft: ядро прозы --");
  const craftHook = join(volnaRoot, "plugins", "volna-craft", "hooks", "prose-core.mjs");
  const skillText = readFileSync(join(volnaRoot, "plugins", "volna-craft", "skills", "humanizer", "SKILL.md"), "utf8");
  const { extractCore, isDisabled } = await import(pathToFileURL(craftHook).href);
  const runCraft = (env) => {
    const res = spawnSync(process.execPath, [craftHook], {
      input: "{}", encoding: "utf8", timeout: 10000, env: { ...process.env, VOLNA_PROSE_CORE: "", ...env },
    });
    return { code: res.status, out: (res.stdout || "").trim() };
  };
  const core = extractCore(skillText);
  const on = runCraft({});
  check("ядро прозы: hook отдаёт раздел «Ядро» из SKILL.md, а не свою копию",
    on.code === 0 && core.length > 0 && ctx(on).endsWith(core), ctx(on).slice(0, 120));
  check("ядро прозы: событие SessionStart",
    JSON.parse(on.out || "{}")?.hookSpecificOutput?.hookEventName === "SessionStart", on.out.slice(0, 80));
  check("ядро прозы не длиннее 1 600 знаков: оно оплачивается в каждой сессии",
    core.length <= 1600, `${core.length} знаков`);
  check("ядро прозы называет полный скилл", core.includes("volna-craft:humanizer"), core.slice(-160));
  const off = runCraft({ VOLNA_PROSE_CORE: "off" });
  check("VOLNA_PROSE_CORE=off: hook молчит и выходит с 0", off.code === 0 && off.out === "", off.out.slice(0, 80));
  check("ядро прозы: отключают off, 0, false, no в любом регистре, пустое значение не отключает",
    ["off", "0", "false", "No"].every((v) => isDisabled({ VOLNA_PROSE_CORE: v })) &&
      !isDisabled({ VOLNA_PROSE_CORE: "" }) && !isDisabled({}));
  check("ядро прозы: нет раздела - пусто, hook не пишет ничего",
    extractCore("# Скилл\n\n## Другое\n\nтекст\n") === "");
  check("ядро прозы: раздел до следующего заголовка второго уровня, CRLF не мешает",
    extractCore("## Ядро\r\n\r\n- первое\r\n- второе\r\n\r\n## Дальше\r\nне ядро\r\n") === "- первое\n- второе");
  check("ядро прозы: последний раздел файла читается до конца",
    extractCore("## Ядро\n- одно\n### подраздел\n- два\n") === "- одно\n### подраздел\n- два");
}

// --- 12. Заморозка тестов после red --------------------------------------------
{
  const { createHash } = await import("node:crypto");
  const sha = (text) => createHash("sha256").update(text, "utf8").digest("hex");
  const specsDir = join(volnaDir, "journal", "specs");
  const specFile = join(specsDir, "TASK-21571.spec.md");
  const frozenFile = join(sandbox, "tests", "a.test.mjs");
  const freeFile = join(sandbox, "tests", "b.test.mjs");
  const BODY = "export const a = 1;\n";
  mkdirSync(specsDir, { recursive: true });
  mkdirSync(join(sandbox, "tests"), { recursive: true });
  writeFileSync(frozenFile, BODY, "utf8");
  writeFileSync(freeFile, "export const b = 1;\n", "utf8");
  writeFileSync(specFile, `---
task: 21571
red: 2026-07-25 13:00
frozen:
  - "tests/a.test.mjs ${sha(BODY)}"
---

# 21571 - спецификация

## Критерии

- AC-21571.1 · клапан рисуется при зеркале

## Кейсы

- TC-21571.1 · from AC-21571.1 · must · unit
  given: зеркальное изделие
  when: расчёт
  then: клапан есть
  test: tests/a.test.mjs · export const a

## Разморозка
`, "utf8");
  const edit = (tool, file) => run("gate.mjs", { cwd: sandbox, hook_event_name: "PreToolUse", tool_name: tool,
    tool_input: { file_path: file } });
  const commit = () => run("gate.mjs", { cwd: sandbox, hook_event_name: "PreToolUse", tool_name: "Bash",
    tool_input: { command: "git commit -m x" } });
  const logged = "\n## implement · итерация 1 · 2026-07-25 13:00\n**что:** правка\n**сделано:** собрано\n";

  write("implement", { sections: logged });
  for (const tool of ["Edit", "Write", "MultiEdit"]) {
    const g = edit(tool, frozenFile);
    const d = decision(g);
    check(`заморозка: ${tool} замороженного файла - deny`, d.permissionDecision === "deny", g.out || "(вывод hook пуст)");
    check(`заморозка: отказ ${tool} называет volna-spec thaw`,
      (d.permissionDecisionReason || "").includes("volna-spec thaw"), g.out || "(вывод hook пуст)");
  }

  const free = edit("Edit", freeFile);
  check("заморозка: Edit незамороженного файла - гейт молчит", free.out === "" && free.code === 0, free.out);

  write("implement", { muted: true, sections: logged });
  const muted = edit("Edit", frozenFile);
  check("заморозка: глушение задачи заморозку не снимает", decision(muted).permissionDecision === "deny", muted.out || "(вывод hook пуст)");

  write("implement", { sections: logged });
  const clean = commit();
  check("заморозка: commit при нетронутых замороженных файлах - гейт молчит", clean.out === "" && clean.code === 0, clean.out);

  writeFileSync(frozenFile, "export const a = 2;\n", "utf8");
  const changed = commit();
  const dc = decision(changed);
  check("заморозка: commit с изменённым после red файлом - deny", dc.permissionDecision === "deny", changed.out || "(вывод hook пуст)");
  check("заморозка: отказ commit называет изменённый файл",
    /tests[\\/]a\.test\.mjs/.test(dc.permissionDecisionReason || ""), changed.out || "(вывод hook пуст)");

  rmSync(specFile, { force: true });
  const noSpec = edit("Edit", frozenFile);
  check("заморозка: задача без файла спецификации - гейт молчит на Edit", noSpec.out === "" && noSpec.code === 0, noSpec.out);

  rmSync(specsDir, { recursive: true, force: true });
  rmSync(join(sandbox, "tests"), { recursive: true, force: true });
  write("implement");
}

// --- 13. Трассировка «кейс -> тест» в гейте commit ------------------------------
{
  const { createHash } = await import("node:crypto");
  const sha = (text) => createHash("sha256").update(text, "utf8").digest("hex");
  const specsDir = join(volnaDir, "journal", "specs");
  const specFile = join(specsDir, "TASK-21571.spec.md");
  const testFile = join(sandbox, "tests", "a.test.mjs");
  const BODY = "check(\"клапан есть при зеркале\", true);\n";
  const TOPICS = ["отказ зависимости", "повтор", "пустой вход", "объём", "конкурентность", "перезапуск",
    "старые данные", "откат", "потребители"];
  // Спецификация с одним must-кейсом уровня unit; testLine - строка test: кейса или null
  const specText = (testLine) => `---
task: 21571
red: 2026-07-25 13:00
frozen:
  - "tests/a.test.mjs ${sha(BODY)}"
---

# 21571 - спецификация

## Критерии

- AC-21571.1 · клапан рисуется при зеркале

## Кейсы

- TC-21571.1 · from AC-21571.1 · must · unit
  given: зеркальное изделие
  when: расчёт
  then: клапан есть
${testLine ? `  test: ${testLine}\n` : ""}
## Проверка постановки

| тема | кейс или причина |
|---|---|
${TOPICS.map((t) => `| ${t} | TC-21571.1 |`).join("\n")}

## Разморозка
`;
  const commit = () => run("gate.mjs", { cwd: sandbox, hook_event_name: "PreToolUse", tool_name: "Bash",
    tool_input: { command: "git commit -m x" } });
  const logged = "\n## implement · итерация 1 · 2026-07-25 13:00\n**что:** правка\n**сделано:** собрано\n";

  mkdirSync(specsDir, { recursive: true });
  mkdirSync(join(sandbox, "tests"), { recursive: true });
  writeFileSync(testFile, BODY, "utf8");
  write("implement", { sections: logged });

  writeFileSync(specFile, specText(null), "utf8");
  const broken = commit();
  const db = decision(broken);
  check("трассировка: commit при must-кейсе без теста - deny (TC-261128-traceability-gate.10)",
    db.permissionDecision === "deny", broken.out || "(вывод hook пуст)");
  check("трассировка: отказ commit называет volna-spec trace и id кейса (TC-261128-traceability-gate.10)",
    (db.permissionDecisionReason || "").includes("volna-spec trace") && (db.permissionDecisionReason || "").includes("TC-21571.1"),
    broken.out || "(вывод hook пуст)");

  writeFileSync(specFile, specText("tests/a.test.mjs · клапан есть при зеркале"), "utf8");
  const green = commit();
  check("трассировка: commit при зелёной трассировке - гейт молчит (TC-261128-traceability-gate.11)",
    green.out === "" && green.code === 0, `code=${green.code} out=${green.out}`);

  rmSync(specFile, { force: true });
  const noSpec = commit();
  check("трассировка: commit задачи без файла спецификации - гейт молчит (TC-261128-traceability-gate.12)",
    noSpec.out === "" && noSpec.code === 0, `code=${noSpec.code} out=${noSpec.out}`);

  rmSync(specsDir, { recursive: true, force: true });
  rmSync(join(sandbox, "tests"), { recursive: true, force: true });
  write("implement");
}

// --- 14. Факт-чек задачи-документа в гейте commit ----------------------------------
{
  const specsDir = join(volnaDir, "journal", "specs");
  const specFile = join(specsDir, "TASK-21571.spec.md");
  const docsDir = join(sandbox, "docs");
  const TOPICS = ["отказ зависимости", "повтор", "пустой вход", "объём", "конкурентность", "перезапуск",
    "старые данные", "откат", "потребители"];
  // Спецификация-документ: строка doc:, факт с источником от корня, узел каркаса, кейс уровня stand
  const specText = `---
task: 21571
doc: docs/guide.md
red:
frozen:
---

# 21571 - спецификация

## Критерии

- AC-21571.1 · руководство описывает зеркало

## Кейсы

- TC-21571.1 · from AC-21571.1 · must · stand
  given: руководство написано
  when: чтение
  then: зеркало описано

## Проверка постановки

| тема | кейс или причина |
|---|---|
${TOPICS.map((t) => `| ${t} | TC-21571.1 |`).join("\n")}

## Факты

- F-21571.1 · клапан зеркалится
  source: docs/src.md · клапан отражается при зеркале

## Каркас

- N-21571.1 · зеркало
  thesis: клапан отражается
  facts: F-21571.1

## Разморозка
`;
  const commit = () => run("gate.mjs", { cwd: sandbox, hook_event_name: "PreToolUse", tool_name: "Bash",
    tool_input: { command: "git commit -m x" } });
  const logged = "\n## implement · итерация 1 · 2026-07-25 13:00\n**что:** правка\n**сделано:** собрано\n";

  mkdirSync(specsDir, { recursive: true });
  mkdirSync(docsDir, { recursive: true });
  writeFileSync(join(docsDir, "src.md"), "Справка: клапан отражается при зеркале.\n", "utf8");
  writeFileSync(join(docsDir, "guide.md"), "# Руководство\n\nКлапан отражается (F-21571.1).\n", "utf8");
  writeFileSync(specFile, specText, "utf8");
  write("implement", { sections: logged });

  const g = commit();
  const d = decision(g);
  check("документ: commit задачи-документа при документе без id узла - deny (TC-261128-doc-task-flow.14)",
    d.permissionDecision === "deny", g.out || "(вывод hook пуст)");
  check("документ: отказ commit называет T007 и volna-spec trace (TC-261128-doc-task-flow.14)",
    (d.permissionDecisionReason || "").includes("T007") && (d.permissionDecisionReason || "").includes("volna-spec trace"),
    g.out || "(вывод hook пуст)");

  rmSync(specsDir, { recursive: true, force: true });
  rmSync(docsDir, { recursive: true, force: true });
  write("implement");
}

// --- 15. Строгость разработки: строка профиля и понижение задачи ------------------
{
  const { createHash } = await import("node:crypto");
  const sha = (text) => createHash("sha256").update(text, "utf8").digest("hex");
  const S = "(TC-261128-strictness-profile-line";
  const projectMd = join(volnaDir, "project.md");
  const specsDir = join(volnaDir, "journal", "specs");
  const specFile = join(specsDir, "TASK-21571.spec.md");
  const testFile = join(sandbox, "tests", "a.test.mjs");
  const BODY = "check(\"клапан есть при зеркале\", true);\n";
  const TOPICS = ["отказ зависимости", "повтор", "пустой вход", "объём", "конкурентность", "перезапуск",
    "старые данные", "откат", "потребители"];
  const same = (r, level, from) => r?.level === level && r?.from === from;
  // Профиль проекта: строка «разработка» или null - секция без неё
  const profileWith = (line) => writeFileSync(projectMd,
    `## Профиль\n\n- трекер: tfs\n${line == null ? "" : `- разработка: ${line}\n`}\n## Команды\n`, "utf8");
  const commit = () => run("gate.mjs", { cwd: sandbox, hook_event_name: "PreToolUse", tool_name: "Bash",
    tool_input: { command: "git commit -m x" } });
  const logged = "\n## implement · итерация 1 · 2026-07-25 13:00\n**что:** правка\n**сделано:** собрано\n";
  const reasonLine = "\n**строгость:** свободная - правка одной строки текста\n";
  const silent = (r) => r.out === "" && r.code === 0;
  const shown = (r) => r.out || "(вывод hook пуст)";

  // TC-.1 - TC-.4: уровень и источник из профиля и frontmatter журнала
  const r1 = strictnessOf({ "разработка": "spec+tests-first" }, {});
  check(`строгость: строка профиля spec+tests-first без ключа журнала - уровень из профиля ${S}.1)`,
    same(r1, "spec+tests-first", "profile") && STRICTNESS_LEVELS.includes(r1.level), JSON.stringify(r1));

  const r2 = strictnessOf({ "разработка": "spec+tests-first" }, { strictness: "свободная" });
  check(`строгость: ключ strictness журнала важнее профиля - уровень из задачи ${S}.2)`,
    same(r2, "свободная", "task"), JSON.stringify(r2));

  const r3p = strictnessOf({ "разработка": "<свободная|tests-first|spec+tests-first>" }, {});
  check(`строгость: плейсхолдер строки - level null, from placeholder ${S}.3)`,
    same(r3p, null, "placeholder"), JSON.stringify(r3p));
  const r3u = strictnessOf({ "разработка": "tdd" }, {});
  check(`строгость: неизвестное значение строки - level null, from unknown ${S}.3)`,
    same(r3u, null, "unknown"), JSON.stringify(r3u));
  const r3a = strictnessOf({}, {});
  check(`строгость: строки нет - level null, from absent ${S}.3)`, same(r3a, null, "absent"), JSON.stringify(r3a));

  mkdirSync(join(sandbox, "строгость", ".volna"), { recursive: true });
  writeFileSync(join(sandbox, "строгость", ".volna", "project.md"),
    "## Профиль\n\n- разработка: Tests-First\n\n## Команды\n", "utf8");
  const r4 = strictnessOf(readProfile(join(sandbox, "строгость", ".volna")), { strictness: "lite" });
  check(`строгость: регистр строки профиля не мешает, неизвестный ключ журнала не берётся ${S}.4)`,
    same(r4, "tests-first", "profile"), JSON.stringify(r4));

  // TC-.5, TC-.6: уровень из профиля, спецификации нет -> commit deny
  rmSync(specsDir, { recursive: true, force: true });
  profileWith("spec+tests-first");
  write("implement", { sections: logged });
  const g5 = commit();
  const d5 = decision(g5);
  const why5 = d5.permissionDecisionReason || "";
  check(`строгость: профиль spec+tests-first, задача bug без спецификации - commit deny ${S}.5)`,
    d5.permissionDecision === "deny", shown(g5));
  check(`строгость: отказ называет уровень, volna-spec init и понижение через strictness ${S}.5)`,
    why5.includes("spec+tests-first") && why5.includes("volna-spec init") && why5.includes("strictness"), shown(g5));

  profileWith("tests-first");
  write("implement", { type: "task", sections: logged });
  const g6 = commit();
  const d6 = decision(g6);
  check(`строгость: профиль tests-first, задача task без спецификации - commit deny с уровнем в причине ${S}.6)`,
    d6.permissionDecision === "deny" && (d6.permissionDecisionReason || "").includes("tests-first"), shown(g6));

  // TC-.7: строка не задана или не распознана -> гейт молчит
  write("implement", { sections: logged });
  const variants7 = [
    ["профиль без строки разработка", () => profileWith(null)],
    ["нет project.md", () => rmSync(projectMd, { force: true })],
    ["плейсхолдер строки", () => profileWith("<свободная|tests-first|spec+tests-first>")],
    ["неизвестное значение tdd", () => profileWith("tdd")],
    ["уровень свободная", () => profileWith("свободная")],
  ];
  for (const [name, setup] of variants7) {
    setup();
    const g = commit();
    check(`строгость: ${name}, задача bug без спецификации - гейт молчит ${S}.7)`, silent(g),
      `code=${g.code} out=${g.out}`);
  }

  // TC-.8: тип research или story, этап раньше plan -> гейт молчит
  profileWith("spec+tests-first");
  for (const type of ["research", "story"]) {
    write("implement", { type, sections: logged });
    const g = commit();
    check(`строгость: профиль spec+tests-first, тип ${type} на implement без спецификации - гейт молчит ${S}.8)`,
      silent(g), `code=${g.code} out=${g.out}`);
  }
  write("analyze", { done: ["intake"],
    sections: "\n## analyze · итерация 1 · 2026-07-25 13:00\n**что:** разбор\n**сделано:** причина найдена\n" });
  const g8 = commit();
  check(`строгость: профиль spec+tests-first, задача bug на analyze без спецификации - гейт молчит ${S}.8)`,
    silent(g8), `code=${g8.code} out=${g8.out}`);

  // TC-.9: спецификация есть и трассировка зелёная -> гейт молчит
  mkdirSync(specsDir, { recursive: true });
  mkdirSync(join(sandbox, "tests"), { recursive: true });
  writeFileSync(testFile, BODY, "utf8");
  writeFileSync(specFile, `---
task: 21571
red: 2026-07-25 13:00
frozen:
  - "tests/a.test.mjs ${sha(BODY)}"
---

# 21571 - спецификация

## Критерии

- AC-21571.1 · клапан рисуется при зеркале

## Кейсы

- TC-21571.1 · from AC-21571.1 · must · unit
  given: зеркальное изделие
  when: расчёт
  then: клапан есть
  test: tests/a.test.mjs · клапан есть при зеркале

## Проверка постановки

| тема | кейс или причина |
|---|---|
${TOPICS.map((t) => `| ${t} | TC-21571.1 |`).join("\n")}

## Разморозка
`, "utf8");
  write("implement", { sections: logged });
  const g9 = commit();
  check(`строгость: профиль spec+tests-first, спецификация с зелёной трассировкой - гейт молчит ${S}.9)`,
    silent(g9), `code=${g9.code} out=${g9.out}`);
  rmSync(specsDir, { recursive: true, force: true });
  rmSync(join(sandbox, "tests"), { recursive: true, force: true });

  // TC-.10 - TC-.12: понижение задачи требует строки причины в логе
  write("implement", { strictness: "свободная", sections: logged });
  const g10 = commit();
  const d10 = decision(g10);
  check(`строгость: понижение до свободная без строки причины - commit deny с названием строки ${S}.10)`,
    d10.permissionDecision === "deny" && (d10.permissionDecisionReason || "").includes("**строгость:**"), shown(g10));

  write("implement", { strictness: "свободная", sections: logged + reasonLine });
  const g11 = commit();
  check(`строгость: понижение до свободная со строкой причины в логе - гейт молчит ${S}.11)`,
    silent(g11), `code=${g11.code} out=${g11.out}`);

  profileWith(null);
  write("implement", { strictness: "свободная", sections: logged });
  const g12 = commit();
  const d12 = decision(g12);
  check(`строгость: профиль без строки, понижение до свободная без причины - commit deny с названием строки ${S}.12)`,
    d12.permissionDecision === "deny" && (d12.permissionDecisionReason || "").includes("**строгость:**"), shown(g12));

  // TC-.13: повышение причины не требует, но спецификация нужна
  profileWith("свободная");
  write("implement", { strictness: "spec+tests-first", sections: logged });
  const g13 = commit();
  const d13 = decision(g13);
  const why13 = d13.permissionDecisionReason || "";
  check(`строгость: повышение ключом журнала без спецификации - commit deny за спецификацию, о причине ни слова ${S}.13)`,
    d13.permissionDecision === "deny" && why13.includes("volna-spec init") && !why13.includes("**строгость:**"), shown(g13));

  // TC-.20 - TC-.22: находки ревью со стороны - тип story, регистр и уровень строки причины, регистр типа
  profileWith("spec+tests-first");
  write("intake", { type: "story", strictness: "свободная", done: [] });
  const g20 = commit();
  check(`строгость: story с понижением без причины на intake - гейт молчит ${S}.20)`, silent(g20),
    `code=${g20.code} out=${g20.out}`);

  write("implement", { strictness: "свободная", sections: logged + "\n**Строгость:** свободная - правка текста\n" });
  const g21a = commit();
  check(`строгость: строка причины с заглавной буквы засчитана ${S}.21)`, silent(g21a), `code=${g21a.code} out=${g21a.out}`);
  write("implement", { strictness: "свободная", sections: logged + "\n**строгость:** tests-first - правка текста\n" });
  const g21b = commit();
  check(`строгость: строка причины с другим уровнем не засчитана - commit deny ${S}.21)`,
    decision(g21b).permissionDecision === "deny", shown(g21b));

  profileWith("tests-first");
  write("implement", { type: "Bug", sections: logged });
  const g22 = commit();
  check(`строгость: тип Bug с заглавной, tests-first без спецификации - commit deny ${S}.22)`,
    decision(g22).permissionDecision === "deny", shown(g22));

  rmSync(projectMd, { force: true });
  rmSync(join(sandbox, "строгость"), { recursive: true, force: true });
  write("implement");
}

// --- 16. База знаний проекта - шаг проекта, а не общего флоу ------------------------
{
  // все .md каталога рекурсивно (правила флоу и журнала)
  const mdFiles = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? mdFiles(join(dir, e.name)) : e.name.endsWith(".md") ? [join(dir, e.name)] : []);
  const rules = [...mdFiles(join(volnaRoot, "skills", "volna-flow")), ...mdFiles(join(volnaRoot, "skills", "volna-journal"))]
    .filter((f) => !f.endsWith("project.template.md"));
  const kb = /\bKB\b|KB_MCP|реиндекс|search_(delphi|code|wiki|tasks|samples|journal)/i;
  const hits = rules.filter((f) => kb.test(readFileSync(f, "utf8")));
  check("правила флоу не называют базу знаний проекта и её реиндексацию", hits.length === 0, hits.join(", "));

  const template = readFileSync(join(volnaRoot, "skills", "volna-flow", "templates", "project.template.md"), "utf8");
  check("шаблон проекта: базы знаний нет, шаги проекта есть разделом",
    !/KB_MCP|База знаний|реиндекс/.test(template) && /^## Шаги проекта$/m.test(template), "");
}

// --- 17. Рост от каркаса: скиллы volna-craft и справка флоу ---------------------------
{
  // текст файла или пустая строка, если файла нет (корень плагина)
  const readOpt = (...parts) => {
    const f = join(volnaRoot, ...parts);
    return existsSync(f) ? readFileSync(f, "utf8") : "";
  };

  // name во frontmatter скилла volna-craft совпадает с каталогом (plugins/volna-craft/skills)
  const craftName = (dir) => (readOpt("plugins", "volna-craft", "skills", dir, "SKILL.md").match(/^name:\s*(.+?)\s*$/m) || [])[1];
  const names = ["skeleton-first", "minimal-fix"].map((d) => [d, craftName(d)]);
  check("рост от каркаса: оба скилла volna-craft на месте, name совпадает с каталогом (TC-261219-tree-growth-development.1)",
    names.every(([d, n]) => n === d), names.map(([d, n]) => `${d}=${n ?? "нет"}`).join(", "));

  for (const stage of ["spec", "plan", "implement", "advocate"]) {
    check(`рост от каркаса: этап ${stage} ссылается на справку references/growth.md (TC-261219-tree-growth-development.2)`,
      readOpt("skills", "volna-flow", "stages", `${stage}.md`).includes("references/growth.md"), "");
  }
  const growth = readOpt("skills", "volna-flow", "references", "growth.md");
  check("рост от каркаса: справка growth.md есть и называет skeleton-first и minimal-fix (TC-261219-tree-growth-development.2)",
    growth.includes("skeleton-first") && growth.includes("minimal-fix"), growth ? "" : "файла нет");

  const template = readOpt("skills", "volna-flow", "templates", "project.template.md");
  check("рост от каркаса: шаблон проекта содержит строку профиля рост с плейсхолдером (TC-261219-tree-growth-development.3)",
    /^- рост: <каркас\|свободный>/m.test(template), "");
}

// --- 18. Схемы процессов: скилл volna-craft по запросу оператора ----------------------
{
  // текст файла или пустая строка, если файла нет (корень плагина)
  const readOpt = (...parts) => {
    const f = join(volnaRoot, ...parts);
    return existsSync(f) ? readFileSync(f, "utf8") : "";
  };

  const skill = readOpt("plugins", "volna-craft", "skills", "process-diagram", "SKILL.md");
  const name = (skill.match(/^name:\s*(.+?)\s*$/m) || [])[1];
  check("схемы процессов: скилл process-diagram на месте, name совпадает с каталогом (TC-261225-process-diagrams-skill.1)",
    name === "process-diagram", `name=${name ?? "нет"}`);

  const example = readOpt("plugins", "volna-craft", "skills", "process-diagram", "references", "example.md");
  check("схемы процессов: образец документа есть и содержит блок mermaid (TC-261225-process-diagrams-skill.2)",
    /^```mermaid$/m.test(example), example ? "блока нет" : "файла нет");

  const stages = ["plan", "advocate"].filter((s) => !readOpt("skills", "volna-flow", "stages", `${s}.md`).includes("process-diagram"));
  check("схемы процессов: этапы plan и advocate называют скилл process-diagram (TC-261225-process-diagrams-skill.3)",
    stages.length === 0, stages.join(", "));

  check("схемы процессов: таблица зон skill-audit знает process-diagram (TC-261225-process-diagrams-skill.4)",
    readOpt("skills", "volna-flow", "references", "skill-audit.md").includes("volna-craft:process-diagram"), "");
}

// --- 19. Гейт-команда проверки: отпечаток дерева и отказ commit на настоящем git ---------------
{
  const T = "(TC-261226-verify-gate-command";
  const { treeFingerprint } = await import(pathToFileURL(join(volnaRoot, "lib", "verify.mjs")).href);
  const repo = join(sandbox, "verify-repo");
  const vd = join(repo, ".volna");
  mkdirSync(join(vd, "journal", "logs"), { recursive: true });
  const git = (...args) => spawnSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", "-c", "core.autocrlf=false", ...args],
    { cwd: repo, encoding: "utf8" });
  const row = "| проверка перед доставкой | `node -e \"process.exit(0)\"` |\n";
  const projectWith = (r) => writeFileSync(join(vd, "project.md"),
    `## Профиль\n\n- трекер: нет\n\n## Команды\n\n| Зачем | Команда |\n|---|---|\n${r}\n`, "utf8");
  writeFileSync(join(repo, ".gitignore"), ".volna/state.json\n.volna/journal/*\n*.log\n", "utf8");
  writeFileSync(join(repo, "a.txt"), "один\n", "utf8");
  projectWith(row);
  writeFileSync(join(vd, "state.json"), JSON.stringify({ active: "21571" }), "utf8");
  writeFileSync(join(vd, "journal", "TASK-21571.md"),
    "---\ntask: 21571\ntype: task\nmode: local\nstage: implement\nstages_done: [intake]\n---\n\n# 21571\n\n## Состояние · 2026-07-25 12:30\n\n**цель:** проверка\n", "utf8");
  writeFileSync(join(vd, "journal", "logs", "TASK-21571.log.md"),
    "# 21571 - лог\n\n## implement · итерация 1 · 2026-07-25 13:00\n**что:** правка\n", "utf8");
  git("init", "-q");
  git("add", "-A");
  git("commit", "-q", "-m", "init");

  const commit = () => run("gate.mjs", { cwd: repo, hook_event_name: "PreToolUse", tool_name: "Bash",
    tool_input: { command: "git add -A && git commit -m x" } });
  const verify = (...args) => spawnSync(process.execPath, [resolve(volnaRoot, "bin", "volna-verify.mjs"), ...args],
    { cwd: repo, encoding: "utf8", timeout: 30000 });
  const reason = (r) => decision(r).permissionDecisionReason || "";

  const fp0 = treeFingerprint(repo);
  check(`отпечаток: два вызова без правок дают один отпечаток ${T}.2)`, !!fp0 && fp0 === treeFingerprint(repo), String(fp0));
  writeFileSync(join(repo, "a.txt"), "два\n", "utf8");
  const fp1 = treeFingerprint(repo);
  check(`отпечаток: правка отслеживаемого файла меняет отпечаток ${T}.2)`, fp1 && fp1 !== fp0);
  writeFileSync(join(repo, "b.txt"), "новый\n", "utf8");
  const fp2 = treeFingerprint(repo);
  check(`отпечаток: новый неотслеживаемый файл меняет отпечаток ${T}.2)`, fp2 && fp2 !== fp1);
  writeFileSync(join(repo, "trace.log"), "шум\n", "utf8");
  check(`отпечаток: игнорируемый файл отпечаток не меняет ${T}.2)`, treeFingerprint(repo) === fp2);
  writeFileSync(join(repo, ".gitignore"), "*.log\n", "utf8");
  const fpOpen = treeFingerprint(repo);
  writeFileSync(join(vd, "journal", "logs", "TASK-21571.log.md"),
    "# 21571 - лог\n\n## implement · итерация 1 · 2026-07-25 13:00\n**что:** правка\n**проверка:** запись\n", "utf8");
  check(`отпечаток: журнал вне .gitignore отпечаток не меняет ${T}.18)`, treeFingerprint(repo) === fpOpen);
  writeFileSync(join(repo, ".gitignore"), ".volna/state.json\n.volna/journal/*\n*.log\n", "utf8");
  const staged = git("diff", "--cached", "--name-only").stdout;
  git("add", "-A");
  check(`отпечаток: git add -A отпечаток не меняет ${T}.3)`, treeFingerprint(repo) === fp2);
  check(`отпечаток: вызов не трогает настоящий индекс ${T}.3)`, staged.trim() === "", staged);

  const g1 = commit();
  check(`гейт: строка проверки задана, прогона нет - commit deny с volna-verify run ${T}.11)`,
    decision(g1).permissionDecision === "deny" && reason(g1).includes("volna-verify run"), g1.out || "(вывод hook пуст)");

  const v = verify("run");
  check(`volna-verify run в настоящем репозитории проходит с кодом 0 ${T}.12)`, v.status === 0, (v.stdout || "") + (v.stderr || ""));
  const g2 = commit();
  check(`гейт: прошедший прогон на текущем дереве - commit пропущен ${T}.12)`,
    decision(g2).permissionDecision !== "deny", g2.out);
  writeFileSync(join(repo, "a.txt"), "три\n", "utf8");
  const g3 = commit();
  check(`гейт: правка после прогона - commit deny, дерево изменилось ${T}.12)`,
    decision(g3).permissionDecision === "deny" && /изменилось/.test(reason(g3)), g3.out || "(вывод hook пуст)");

  projectWith("| проверка перед доставкой | `node -e \"setTimeout(()=>require('fs').writeFileSync('late.txt','x'),3000)\"` |\n");
  const slow = spawnSync(process.execPath, [resolve(volnaRoot, "bin", "volna-verify.mjs"), "run"],
    { cwd: repo, encoding: "utf8", timeout: 30000, env: { ...process.env, VOLNA_VERIFY_TIMEOUT_MS: "1000" } });
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 3500);
  check(`таймаут проверки гасит дерево процессов: поздняя запись не появляется ${T}.23)`,
    slow.status === 1 && !existsSync(join(repo, "late.txt")), `код ${slow.status}, late.txt ${existsSync(join(repo, "late.txt"))}`);

  projectWith("");
  const g4 = commit();
  check(`гейт: строки проверки нет - отказа по проверке нет ${T}.13)`,
    !/volna-verify/.test(g4.out), g4.out);

  const tpl = readFileSync(join(volnaRoot, "skills", "volna-flow", "templates", "project.template.md"), "utf8");
  const stageText = (s) => readFileSync(join(volnaRoot, "skills", "volna-flow", "stages", `${s}.md`), "utf8");
  check(`шаблон проекта содержит строку «проверка перед доставкой» ${T}.14)`, /^\| проверка перед доставкой \|/m.test(tpl));
  check(`unit-tests.md и deliver.md называют volna-verify run ${T}.14)`,
    stageText("unit-tests").includes("volna-verify run") && stageText("deliver").includes("volna-verify run"));
}

// --- 20. Принципы продукта и модель угроз: раздел проекта и справка ----------------------------
{
  const P = "(TC-261226-product-principles-threat-model";
  const readOpt = (...parts) => {
    const f = join(volnaRoot, ...parts);
    return existsSync(f) ? readFileSync(f, "utf8") : "";
  };
  const tpl = readOpt("skills", "volna-flow", "templates", "project.template.md");
  const section = (tpl.split(/^## Принципы[ \t]*$/m)[1] || "").split(/^## /m)[0];
  check(`принципы: шаблон проекта содержит раздел Принципы с тремя строками ${P}.1)`,
    ["продукт", "дизайн", "угрозы"].every((k) => new RegExp(`^- ${k}: <`, "m").test(section)), section.slice(0, 200));

  const missing = ["analyze", "spec", "advocate", "implement"]
    .filter((s) => !readOpt("skills", "volna-flow", "stages", `${s}.md`).includes("references/principles.md"));
  check(`принципы: analyze, spec, advocate, implement ссылаются на справку ${P}.2)`, missing.length === 0, missing.join(", "));

  const ref = readOpt("skills", "volna-flow", "references", "principles.md");
  check(`принципы: справка называет границу доверия и строку чего не запускать ${P}.3)`,
    /граница доверия/i.test(ref) && ref.includes("чего не запускать"), ref ? "нет слов" : "файла нет");
}

console.log(failures === 0 ? "\nВСЕ ПРОВЕРКИ ПРОЙДЕНЫ" : `\nПРОВАЛОВ: ${failures}`);
process.exit(failures === 0 ? 0 : 1);
