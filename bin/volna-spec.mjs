#!/usr/bin/env node
/**
 * CLI спецификации задачи: заготовка, проверка «у критерия есть кейс», заморозка тестов после red
 * и разморозка с причиной. Формат и шаг red - skills/volna-flow/references/spec-red.md.
 *
 * Использование:
 *   volna-spec init <задача> [--doc <путь> | --tests-first]  заготовка .volna/journal/specs/TASK-<задача>.spec.md (tests-first - без тем и решений)
 *   volna-spec check <задача>                         критерии, кейсы, темы постановки, записи решения, факты и каркас
 *   volna-spec trace <задача>                         связь кейс -> тест, тест после кода, факт-чек документа (references/trace.md)
 *   volna-spec freeze <задача> <файл>...              метка red и хэши тестовых файлов
 *   volna-spec thaw <задача> <файл> --reason <текст>  снять заморозку файла с причиной
 *
 * Пути файлов - от корня репозитория (каталог над .volna). Коды возврата: 0 чисто, 1 отказ или
 * ошибки, 2 только предупреждения, 3 сбой (нет .volna, нет спецификации).
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join, relative, isAbsolute, resolve as resolvePath } from "node:path";
import { fileURLToPath } from "node:url";
import { findVolnaDir, specPath, fileHash, localStamp, safeTaskId } from "../hooks/lib/volna-state.mjs";
import { parseSpec, checkSpec, traceSpec, specSkeleton, specFrozen, withFrozen, withThawLine, isAbsolutePlace } from "../lib/spec.mjs";

/** Разбор аргументов: команда, слова и флаги вида --имя значение. */
function parseArgs(argv) {
  const args = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = String(argv[i]);
    if (a.startsWith("--")) {
      const [k, v] = a.slice(2).split("=");
      if (v !== undefined) flags[k] = v;
      else if (argv[i + 1] !== undefined && !String(argv[i + 1]).startsWith("--")) flags[k] = String(argv[++i]);
      else flags[k] = true;
    } else args.push(a);
  }
  return { command: args.shift(), args, flags };
}

/** Путь файла от корня репозитория через `/`; абсолютный путь внутри корня - тоже. */
function relPath(root, p) {
  const s = String(p).replace(/\\/g, "/");
  const rel = isAbsolute(s) || /^[A-Za-z]:\//.test(s) ? relative(root, s).replace(/\\/g, "/") : s;
  return rel.replace(/^\.\//, "");
}

const USAGE = [
  "volna-spec init <задача> [--doc <путь> | --tests-first]  заготовка спецификации (задачи-документа; урезанная tests-first)",
  "volna-spec check <задача>                         критерии, кейсы, темы постановки, записи решения, факты и каркас",
  "volna-spec trace <задача>                         связь кейс -> тест, тест после кода, факт-чек документа",
  "volna-spec freeze <задача> <файл>...              метка red и хэши тестовых файлов",
  "volna-spec thaw <задача> <файл> --reason <текст>  снять заморозку файла с причиной",
];

/**
 * Точка входа, пригодная для тестов: чтение, запись, часы и каталог .volna инжектируются.
 * Возвращает код выхода, ничего не бросает наружу.
 */
export async function run(argv, deps = {}) {
  const log = deps.log ?? ((s) => process.stdout.write(`${s}\n`));
  const err = deps.err ?? ((s) => process.stderr.write(`${s}\n`));
  const readText = deps.readText ?? ((p) => { try { return readFileSync(p, "utf8"); } catch { return null; } });
  const writeText = deps.writeText ?? ((p, t) => { mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, t, "utf8"); });
  const now = deps.now ?? (() => new Date());

  const { command, args, flags } = parseArgs(argv);
  if (!command || command === "help" || flags.help) { USAGE.forEach((l) => log(l)); return 0; }
  if (!["init", "check", "trace", "freeze", "thaw"].includes(command)) { err(`неизвестная команда: ${command}`); return 3; }

  // Флаг без значения забирает следующий аргумент себе - вернуть его в конец позиционных ("init --tests-first <задача>")
  const tf = flags["tests-first"];
  if (typeof tf === "string") { if (tf.toLowerCase() !== "true") args.push(tf); flags["tests-first"] = true; }
  const task = args.shift();
  if (!task || !safeTaskId(task)) { err(`${command}: нужен id задачи`); return 3; }
  const volnaDir = deps.volnaDir ?? findVolnaDir(deps.cwd ?? process.cwd());
  if (!volnaDir) { err("каталог .volna не найден: «Волна» здесь не развёрнута"); return 3; }
  const root = dirname(volnaDir);
  const path = specPath(volnaDir, task);
  const shown = `.volna/journal/specs/TASK-${task}.spec.md`;

  try {
    const text = readText(path);
    if (command === "init") {
      if (text != null) { err(`${shown} уже есть - не перезаписываю`); return 1; }
      if (flags.doc === true) { err("init: --doc без пути - ожидается --doc <путь к документу>"); return 1; }
      const doc = typeof flags.doc === "string" ? relPath(root, flags.doc) : "";
      const testsFirst = flags["tests-first"] === true;
      if (testsFirst && doc) { err("init: --tests-first и --doc вместе не бывают - у задачи-документа red нет"); return 1; }
      writeText(path, specSkeleton(task, { doc, testsFirst }));
      log(`создан ${shown}: ${testsFirst ? "критерии и кейсы" : "критерии, кейсы и таблицу тем"} заполнить, затем volna-spec check ${task}`);
      return 0;
    }
    if (text == null) { err(`нет спецификации ${shown} - заготовка: volna-spec init ${task}`); return 3; }

    const findings = checkSpec(parseSpec(text), task);
    const errors = findings.filter((f) => f.level === "error");

    if (command === "check") {
      for (const f of findings) log(`  ${f.code}  ${f.level === "error" ? "ошибка" : "предупреждение"}: ${f.msg}`);
      log(`${shown}: ошибок ${errors.length}, предупреждений ${findings.length - errors.length}`);
      if (errors.length) return 1;
      return findings.length ? 2 : 0;
    }

    if (command === "trace") {
      const traced = traceSpec(parseSpec(text), task, {
        frozen: specFrozen(text),
        readFile: (rel) => readText(isAbsolutePlace(rel) ? rel : join(root, ...rel.split("/"))),
      });
      const terr = traced.filter((f) => f.level === "error");
      for (const f of traced) log(`  ${f.code}  ${f.level === "error" ? "ошибка" : "предупреждение"}: ${f.msg}`);
      log(`${shown}: трассировка - ошибок ${terr.length}, предупреждений ${traced.length - terr.length}`);
      if (terr.length) return 1;
      return traced.length ? 2 : 0;
    }

    if (command === "freeze") {
      if (errors.length) {
        for (const f of errors) err(`  ${f.code}  ${f.msg}`);
        err(`freeze: в спецификации ошибки (${errors.length}) - red по ней не замораживается`);
        return 1;
      }
      if (!args.length) { err("freeze: назови тестовые файлы"); return 1; }
      const entries = specFrozen(text);
      for (const file of args) {
        const rel = relPath(root, file);
        if (rel.startsWith("../")) { err(`freeze: ${file} вне репозитория - ничего не записано`); return 1; }
        const content = readText(join(root, ...rel.split("/")));
        if (content == null) { err(`freeze: файла ${rel} нет - ничего не записано`); return 1; }
        const sha = fileHash(content);
        const i = entries.findIndex((e) => e.path.toLowerCase() === rel.toLowerCase());
        if (i >= 0) entries[i] = { path: rel, sha };
        else entries.push({ path: rel, sha });
      }
      const next = withFrozen(text, entries, localStamp(now()));
      writeText(path, next);
      log(`заморожено файлов: ${entries.length}, red: ${String(next.match(/^red:\s*(.*)$/m)?.[1] ?? "").trim()}`);
      for (const e of entries) log(`  ${e.path}`);
      return 0;
    }

    // thaw
    const file = args[0];
    const reason = typeof flags.reason === "string" ? flags.reason.trim() : "";
    if (!file) { err("thaw: назови файл"); return 1; }
    if (!reason) { err("thaw: нужна причина --reason - правка теста после red идёт по «да» человека с причиной"); return 1; }
    const rel = relPath(root, file);
    const entries = specFrozen(text);
    const rest = entries.filter((e) => e.path.toLowerCase() !== rel.toLowerCase());
    if (rest.length === entries.length) { err(`thaw: ${rel} не заморожен`); return 1; }
    const stamp = localStamp(now());
    const next = withThawLine(withFrozen(text, rest, stamp), `- ${stamp} · ${rel} · ${reason.replace(/\s+/g, " ")}`);
    writeText(path, next);
    log(`разморожен ${rel}; после правки - снова volna-spec freeze ${task} ${rel}`);
    return 0;
  } catch (e) {
    err(`volna-spec: ${e.message}`);
    return 3;
  }
}

/** Прямой запуск, а не импорт: сравниваем сам файл, иначе CLI стартует при импорте из теста. */
if (process.argv[1] && resolvePath(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(await run(process.argv.slice(2)));
}
