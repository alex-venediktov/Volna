/**
 * Проверка гейт-команды без сети и без ФС: project.md, state.json, лог и запись прогона живут в
 * карте в памяти, запуск команды и отпечаток дерева подставные. Главное, что проверяется: команда
 * читается только из своей строки, непрошедшая проверка на том же дереве не повторяется, пропуск
 * требует причины, вердикт гейта отличает старую запись от нового дерева.
 *
 * Запуск: node bin/test-volna-verify.mjs
 */
import { join } from "node:path";
import { run } from "./volna-verify.mjs";
import { verifyCommand, verifyVerdict, tailLines, recordPath, VERIFY_ROW, TAIL_LINES } from "../lib/verify.mjs";

let failures = 0;
let checks = 0;
function check(name, cond, detail = "") {
  checks++;
  console.log(`${cond ? "OK  " : "FAIL"} ${name}${!cond && detail ? ` -> ${detail}` : ""}`);
  if (!cond) failures++;
}

const ROOT = "repo";
const VOLNA = join(ROOT, ".volna");
const ID = "261226-demo";
const LOG = join(VOLNA, "journal", "logs", `TASK-${ID}.log.md`);
const REC = recordPath(VOLNA, ID);
const NOW = new Date(2026, 11, 26, 20, 30);

const project = (row) => `# Проект\n\n## Профиль\n\n- трекер: нет\n\n## Команды\n\n| Зачем | Команда |\n|---|---|\n| сборка | \`make\` |\n${row ?? ""}\n## Конвенции\n\n- коммит: строка\n`;
const ROW = `| ${VERIFY_ROW} | \`node bin/test-all.mjs\` |\n`;

// Окружение CLI в памяти: файлы - карта, запуск команды - очередь ответов
function env({ projectText = project(ROW), record = null, fp = "fp-1", results = [] } = {}) {
  const files = new Map();
  files.set(join(VOLNA, "project.md"), projectText);
  files.set(join(VOLNA, "state.json"), JSON.stringify({ active: ID }));
  files.set(LOG, `# ${ID} - лог\n\n## unit-tests · итерация 1 · 2026-12-26 20:20\n**что:** тесты\n`);
  if (record) files.set(REC, JSON.stringify(record));
  const calls = [];
  const out = [];
  const errs = [];
  const deps = {
    cwd: ROOT,
    findVolnaDir: () => VOLNA,
    readFile: (p) => (files.has(p) ? files.get(p) : null),
    writeFile: (p, t) => files.set(p, t),
    appendFile: (p, t) => files.set(p, (files.get(p) ?? "") + t),
    mkdir: () => {},
    exec: (command, opts) => { calls.push({ command, ...opts }); return results.shift() ?? { code: 0, output: "ok\n", timedOut: false }; },
    fingerprint: () => fp,
    now: NOW,
    env: {},
    log: (s) => out.push(String(s)),
    err: (s) => errs.push(String(s)),
  };
  const rec = () => (files.has(REC) ? JSON.parse(files.get(REC)) : null);
  return { deps, files, calls, out, errs, rec, logText: () => files.get(LOG) };
}

// --- verifyCommand: команда только из своей строки таблицы ----------------------------------
{
  check("команда читается из строки «проверка перед доставкой» без обратных кавычек (TC-261226-verify-gate-command.1)",
    verifyCommand(project(ROW)) === "node bin/test-all.mjs", String(verifyCommand(project(ROW))));
  check("плейсхолдер в строке проверки - команды нет (TC-261226-verify-gate-command.1)",
    verifyCommand(project(`| ${VERIFY_ROW} | \`<заполнить или убрать строку>\` |\n`)) === null);
  check("строки проверки нет - команды нет (TC-261226-verify-gate-command.1)", verifyCommand(project("")) === null);
  check("раздела «Команды» нет - команды нет (TC-261226-verify-gate-command.1)",
    verifyCommand(`## Профиль\n\n- трекер: нет\n\n${ROW}`) === null);
  check("пустая ячейка команды - команды нет (TC-261226-verify-gate-command.1)",
    verifyCommand(project(`| ${VERIFY_ROW} |  |\n`)) === null);
}

// --- хвост вывода ---------------------------------------------------------------------------
{
  const text = Array.from({ length: 60 }, (_, i) => `строка ${i + 1}`).join("\n") + "\n";
  const t = tailLines(text);
  check(`хвост вывода - последние ${TAIL_LINES} строк (TC-261226-verify-gate-command.4)`,
    t.length === TAIL_LINES && t[0] === "строка 21" && t.at(-1) === "строка 60", JSON.stringify([t.length, t[0], t.at(-1)]));
}

// --- run: прогон пишет запись и лог ---------------------------------------------------------
{
  const output = Array.from({ length: 60 }, (_, i) => `вывод ${i + 1}`).join("\n");
  const e = env({ results: [{ code: 1, output, timedOut: false }] });
  const code = await run(["run"], e.deps);
  const r = e.rec();
  check("run: выход равен коду команды (TC-261226-verify-gate-command.4)", code === 1, String(code));
  check("run: команда запущена в корне репозитория с таймаутом по умолчанию 600000 (TC-261226-verify-gate-command.4)",
    e.calls.length === 1 && e.calls[0].command === "node bin/test-all.mjs" && e.calls[0].cwd === ROOT && e.calls[0].timeoutMs === 600000,
    JSON.stringify(e.calls));
  check("run: запись - код 1, отпечаток, хвост 40 строк, провалов подряд 1 (TC-261226-verify-gate-command.4)",
    r && r.code === 1 && r.fingerprint === "fp-1" && r.tail.length === 40 && r.failures === 1 && r.command === "node bin/test-all.mjs",
    JSON.stringify(r && { code: r.code, fp: r.fingerprint, tail: r.tail.length, failures: r.failures }));
  check("run: в лог дописана строка «**проверка:**» с кодом и хвостом (TC-261226-verify-gate-command.4)",
    /\*\*проверка:\*\* `node bin\/test-all\.mjs` -> код 1/.test(e.logText()) && e.logText().includes("вывод 60"),
    e.logText().slice(-300));
}

{
  const e = env({ results: [{ code: null, output: "долго", timedOut: true }] });
  e.deps.env = { VOLNA_VERIFY_TIMEOUT_MS: "1500" };
  const code = await run(["run"], e.deps);
  const r = e.rec();
  check("run: таймаут - провал с пометкой, выход не 0 (TC-261226-verify-gate-command.5)",
    code !== 0 && r && r.timedOut === true && r.code !== 0 && e.calls[0].timeoutMs === 1500,
    JSON.stringify({ code, r, t: e.calls[0]?.timeoutMs }));
  check("run: таймаут назван в логе (TC-261226-verify-gate-command.5)", /таймаут/.test(e.logText()), e.logText().slice(-200));
}

// --- run: повтор на неизменившемся дереве ---------------------------------------------------
{
  const record = { task: ID, at: "2026-12-26 20:25", command: "node bin/test-all.mjs", code: 1, timedOut: false,
    fingerprint: "fp-1", failures: 1, tail: ["FAIL что-то"] };
  const e = env({ record });
  const code = await run(["run"], e.deps);
  check("run: провал на том же отпечатке - команда не запускается, выход 2 (TC-261226-verify-gate-command.6)",
    code === 2 && e.calls.length === 0, JSON.stringify({ code, calls: e.calls.length }));
  check("run: отказ повтора говорит, что дерево не менялось (TC-261226-verify-gate-command.6)",
    e.errs.join(" ").includes("дерево не менялось"), e.errs.join(" "));

  const changed = env({ record: { ...record, command: "node old.mjs" } });
  check("run: провал на том же отпечатке, но команда проекта сменилась - запуск идёт (TC-261226-verify-gate-command.19)",
    (await run(["run"], changed.deps)) === 0 && changed.calls.length === 1);

  const moved = env({ record, fp: "fp-2" });
  check("run: провал на другом отпечатке - команда запускается (TC-261226-verify-gate-command.6)",
    (await run(["run"], moved.deps)) === 0 && moved.calls.length === 1 && moved.rec().failures === 0);
}

{
  const record = { task: ID, at: "2026-12-26 20:25", command: "x", code: 1, timedOut: false, fingerprint: "fp-1", failures: 2, tail: [] };
  const e = env({ record, fp: "fp-3", results: [{ code: 1, output: "FAIL", timedOut: false }] });
  await run(["run"], e.deps);
  check("run: третий провал подряд - счётчик 3 и строка об останове и вопросе человеку (TC-261226-verify-gate-command.7)",
    e.rec().failures === 3 && /останов/i.test(e.out.concat(e.errs).join(" ")) && /человек/i.test(e.out.concat(e.errs).join(" ")),
    JSON.stringify({ f: e.rec().failures, out: e.out.concat(e.errs) }));
}

// --- команда меняет дерево, код 2 команды ----------------------------------------------------
{
  const e = env();
  const fps = ["fp-before", "fp-after"];
  e.deps.fingerprint = () => fps.shift() ?? "fp-after";
  await run(["run"], e.deps);
  const r = e.rec();
  check("run: команда изменила дерево - запись держит отпечаток после прогона (TC-261226-verify-gate-command.20)",
    r.fingerprint === "fp-after" && r.before === "fp-before" && /команда изменила дерево/.test(e.logText()), JSON.stringify(r));

  const two = env({ results: [{ code: 2, output: "FAIL", timedOut: false }] });
  check("run: команда вышла с кодом 2 - выход 1, не путается с отказом повтора (TC-261226-verify-gate-command.22)",
    (await run(["run"], two.deps)) === 1 && two.rec().code === 2);
}

// --- skip и status --------------------------------------------------------------------------
{
  const e = env();
  const bad = await run(["skip", ID], e.deps);
  check("skip без --reason - отказ без записи (TC-261226-verify-gate-command.8)", bad !== 0 && e.rec() === null, String(bad));
  const ok = await run(["skip", ID, "--reason", "коммит одной вики"], e.deps);
  const r = e.rec();
  check("skip с причиной - запись пропуска с причиной и отпечатком (TC-261226-verify-gate-command.8)",
    ok === 0 && r && r.skipped === "коммит одной вики" && r.fingerprint === "fp-1", JSON.stringify(r));
  check("skip с причиной - строка в логе (TC-261226-verify-gate-command.8)", /\*\*проверка:\*\* пропущена - коммит одной вики/.test(e.logText()),
    e.logText().slice(-200));

  const s = env({ record: { ...r }, fp: "fp-9" });
  await run(["status"], s.deps);
  check("status называет расхождение записи с текущим деревом (TC-261226-verify-gate-command.8)",
    /дерево изменилось/.test(s.out.join(" ")), s.out.join(" "));
}

// --- команды нет ----------------------------------------------------------------------------
{
  const e = env({ projectText: project("") });
  const code = await run(["run"], e.deps);
  check("run без строки проверки - запуск не вызван, выход 0, «команда проверки не задана» (TC-261226-verify-gate-command.9)",
    code === 0 && e.calls.length === 0 && e.out.join(" ").includes("команда проверки не задана"),
    JSON.stringify({ code, out: e.out }));
}

// --- вердикт гейта --------------------------------------------------------------------------
{
  const base = { task: ID, at: "2026-12-26 20:25", command: "x", fingerprint: "fp-1", failures: 0, tail: [] };
  const none = verifyVerdict(null, "fp-1");
  const moved = verifyVerdict({ ...base, code: 0 }, "fp-2");
  const failed = verifyVerdict({ ...base, code: 1, failures: 1, tail: ["FAIL x"] }, "fp-1");
  const passed = verifyVerdict({ ...base, code: 0 }, "fp-1");
  const skipped = verifyVerdict({ ...base, code: null, skipped: "одна вика" }, "fp-1");
  check("вердикт: прогона нет - отказ с причиной (TC-261226-verify-gate-command.10)", !none.ok && /не запускалась/.test(none.reason), none.reason);
  check("вердикт: отпечаток другой - отказ (TC-261226-verify-gate-command.10)", !moved.ok && /изменилось/.test(moved.reason), moved.reason);
  check("вердикт: провал - отказ с хвостом (TC-261226-verify-gate-command.10)", !failed.ok && failed.reason.includes("FAIL x"), failed.reason);
  check("вердикт: прошедший прогон на текущем отпечатке - пропуск (TC-261226-verify-gate-command.10)", passed.ok);
  check("вердикт: пропуск с причиной на текущем отпечатке - пропуск (TC-261226-verify-gate-command.10)", skipped.ok);
  const otherCmd = verifyVerdict({ ...base, code: 0, command: "node old.mjs" }, "fp-1", "node new.mjs");
  check("вердикт: команда проекта сменилась после прогона - отказ (TC-261226-verify-gate-command.21)",
    !otherCmd.ok && /сменилась/.test(otherCmd.reason), otherCmd.reason);
  check("вердикт: пропуск не зависит от смены команды (TC-261226-verify-gate-command.21)",
    verifyVerdict({ ...base, code: null, skipped: "вика", command: null }, "fp-1", "node new.mjs").ok);
}

console.log(`\nпроверок: ${checks}`);
console.log(failures ? `ПРОВАЛЕНО: ${failures}` : "ВСЕ ПРОВЕРКИ ПРОЙДЕНЫ");
process.exit(failures ? 1 : 0);
