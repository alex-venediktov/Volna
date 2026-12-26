#!/usr/bin/env node
/**
 * Гейт-команда проверки задачи «Волны»: запуск команды из строки «проверка перед доставкой»
 * таблицы `## Команды` `.volna/project.md`, запись прогона с отпечатком дерева и строка в лог.
 *
 * Использование:
 *   volna-verify run [<задача>]                     запустить проверку (задача по умолчанию - активная)
 *   volna-verify skip <задача> --reason "<причина>"  пропуск на текущем дереве, только с причиной
 *   volna-verify status [<задача>]                  последняя запись и совпадает ли она с деревом
 *
 * Непрошедшую проверку на неизменившемся дереве `run` не повторяет. Гейт на commit (`hooks/gate.mjs`)
 * пускает коммит только при прошедшем прогоне или пропуске на текущем отпечатке.
 *
 * Коды возврата: run - код команды (таймаут, 2 и коды больше 255 - 1), 2 отказ повтора; 0 сделано, 1 отказ, 3 сбой.
 */
import { spawn, spawnSync } from "node:child_process";
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve as resolvePath } from "node:path";
import { fileURLToPath } from "node:url";
import { findVolnaDir, safeTaskId } from "../hooks/lib/volna-state.mjs";
import { parseArgs } from "./volna-task.mjs";
import { verifyCommand, verifyVerdict, tailLines, recordPath, treeFingerprint, DEFAULT_TIMEOUT_MS, STOP_AFTER } from "../lib/verify.mjs";

const HELP = `volna-verify run [<задача>]                     запустить проверку перед доставкой
volna-verify skip <задача> --reason "<причина>"  пропустить проверку на текущем дереве
volna-verify status [<задача>]                  последняя запись прогона`;

/** Запуск команды шеллом ОС: код, общий вывод и признак таймаута; по таймауту гасится всё дерево процессов. */
function execShell(command, { cwd, timeoutMs }) {
  return new Promise((done) => {
    const win = process.platform === "win32";
    const child = spawn(command, { cwd, shell: true, detached: !win, windowsHide: true });
    let output = "";
    let timedOut = false;
    child.stdout.on("data", (b) => { output += b; });
    child.stderr.on("data", (b) => { output += b; });
    const timer = setTimeout(() => {
      timedOut = true;
      try {
        if (win) spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { windowsHide: true });
        else process.kill(-child.pid, "SIGKILL");
      } catch { /* процесс уже завершился */ }
    }, timeoutMs);
    child.on("error", (e) => { clearTimeout(timer); done({ code: null, output: `${output}${e.message}\n`, timedOut }); });
    child.on("close", (code) => { clearTimeout(timer); done({ code: timedOut ? null : code, output, timedOut }); });
  });
}

function defaultDeps() {
  return {
    cwd: process.cwd(),
    findVolnaDir,
    readFile: (p) => { try { return readFileSync(p, "utf8"); } catch { return null; } },
    writeFile: (p, t) => writeFileSync(p, t, "utf8"),
    appendFile: (p, t) => appendFileSync(p, t, "utf8"),
    mkdir: (p) => mkdirSync(p, { recursive: true }),
    exec: execShell,
    fingerprint: (root) => treeFingerprint(root),
    now: new Date(),
    env: process.env,
    log: (s) => console.log(s),
    err: (s) => console.error(s),
  };
}

/** Метка «ГГГГ-ММ-ДД ЧЧ:ММ» по часам машины. */
function stamp(now) {
  const p = (n) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())} ${p(now.getHours())}:${p(now.getMinutes())}`;
}

/** Провалился ли прогон записи: пропуск провалом не считается. */
function failed(record) {
  return Boolean(record) && !record.skipped && (record.code !== 0 || record.timedOut === true);
}

export async function run(argv, deps = {}) {
  const d = { ...defaultDeps(), ...deps };
  const { log, err } = d;
  const { command, args, flags } = parseArgs(argv);
  if (!["run", "skip", "status"].includes(command)) {
    log(HELP);
    return command ? 1 : 0;
  }
  try {
    const volnaDir = d.findVolnaDir(d.cwd);
    if (!volnaDir) {
      err("volna-verify: каталог .volna не найден - «Волна» здесь не развёрнута");
      return 1;
    }
    let task = args[0];
    if (!task) {
      try { task = JSON.parse(d.readFile(join(volnaDir, "state.json")) || "{}").active; } catch { task = null; }
    }
    if (!task || !safeTaskId(String(task))) {
      err("volna-verify: задача не названа и активной нет");
      return 1;
    }
    task = String(task);
    const root = dirname(volnaDir);
    const recPath = recordPath(volnaDir, task);
    const prevText = d.readFile(recPath);
    let prev = null;
    try { prev = prevText ? JSON.parse(prevText) : null; } catch { prev = null; }
    const logPath = [join(volnaDir, "journal", "logs", `TASK-${task}.log.md`), join(volnaDir, "journal", `TASK-${task}.md`)]
      .find((p) => d.readFile(p) != null);
    const toLog = (text) => { if (logPath) d.appendFile(logPath, text); };
    const save = (record) => {
      d.mkdir(dirname(recPath));
      d.writeFile(recPath, `${JSON.stringify(record, null, 2)}\n`);
    };

    if (command === "status") {
      if (!prev) { log(`проверка задачи ${task}: прогонов нет`); return 0; }
      const fp = d.fingerprint(root);
      const what = prev.skipped ? `пропущена - ${prev.skipped}` : prev.timedOut ? "таймаут" : `код ${prev.code}`;
      log(`проверка задачи ${task}: ${prev.at} · ${what} · ${fp && fp === prev.fingerprint ? "дерево то же" : "дерево изменилось после записи"}`);
      return 0;
    }

    const fp = d.fingerprint(root);
    if (!fp) {
      err("volna-verify: отпечаток дерева не снят - это не git-репозиторий или git недоступен");
      return 3;
    }

    if (command === "skip") {
      const reason = typeof flags.reason === "string" ? flags.reason.replace(/\s+/g, " ").trim() : "";
      if (!reason) {
        err("volna-verify: пропуск проверки - только с причиной: --reason \"<причина>\"");
        return 1;
      }
      const at = stamp(d.now);
      save({ task, at, command: null, code: null, timedOut: false, fingerprint: fp, failures: 0, tail: [], skipped: reason });
      toLog(`\n**проверка:** пропущена - ${reason} · ${at}\n`);
      log(`проверка задачи ${task} пропущена на текущем дереве: ${reason}`);
      return 0;
    }

    const cmd = verifyCommand(d.readFile(join(volnaDir, "project.md")));
    if (!cmd) {
      log("команда проверки не задана: строки «проверка перед доставкой» в .volna/project.md нет - шага нет");
      return 0;
    }
    if (failed(prev) && prev.fingerprint === fp && prev.command === cmd) {
      err(`volna-verify: проверка не прошла на этом же дереве (${prev.at}), дерево не менялось - повтор даст тот же результат.`);
      for (const line of (prev.tail || []).slice(-10)) err(`  ${line}`);
      err("Исправь причину и запусти снова; пропуск - volna-verify skip <задача> --reason \"<причина>\".");
      return 2;
    }

    const timeoutMs = Number(d.env?.VOLNA_VERIFY_TIMEOUT_MS) > 0 ? Number(d.env.VOLNA_VERIFY_TIMEOUT_MS) : DEFAULT_TIMEOUT_MS;
    const res = await d.exec(cmd, { cwd: root, timeoutMs });
    const timedOut = res.timedOut === true;
    const ok = !timedOut && res.code === 0;
    const failures = ok ? 0 : (failed(prev) ? (prev.failures || 0) : 0) + 1;
    const tail = tailLines(res.output);
    const at = stamp(d.now);
    // Команда могла сама записать файлы (снимки, сборка) - запись держит дерево после прогона
    const after = d.fingerprint(root) || fp;
    save({ task, at, command: cmd, code: res.code ?? null, timedOut, fingerprint: after, failures, tail,
      ...(after !== fp ? { before: fp } : {}) });
    const what = timedOut ? `таймаут ${timeoutMs} мс` : `код ${res.code}`;
    toLog(`\n**проверка:** \`${cmd}\` -> ${what} · ${at}${ok ? "" : ` (провалов подряд: ${failures})`}` +
      `${after !== fp ? " · команда изменила дерево" : ""}\n` +
      (tail.length ? `\`\`\`text\n${tail.join("\n")}\n\`\`\`\n` : ""));
    for (const line of tail) log(line);
    log(`проверка задачи ${task}: ${ok ? "прошла" : "не прошла"} (${what})`);
    if (failures >= STOP_AFTER) {
      log(`провалов подряд: ${failures} - останов: назови человеку причину и спроси, как быть, а не правь дальше наугад.`);
    }
    return ok ? 0 : (timedOut || res.code == null || res.code > 255 || res.code === 2 ? 1 : res.code);
  } catch (e) {
    err(`volna-verify: ${e.message}`);
    return 3;
  }
}

/** Прямой запуск, а не импорт: сравниваем сам файл, иначе CLI стартует при импорте из теста. */
if (process.argv[1] && resolvePath(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(await run(process.argv.slice(2)));
}
