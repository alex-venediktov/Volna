/**
 * Проверка CLI спецификации задачи без файловой системы: файлы подаются объектом в памяти,
 * часы - фиксированной датой. Главное, что проверяется: check отказывает на дырах в покрытии
 * и структуре, freeze пишет метку red и хэши только на чистой спецификации, thaw требует причину,
 * trace требует у must-кейса найденный тест, написанный до кода или с подтверждением after-code.
 *
 * Запуск: node bin/test-volna-spec.mjs
 */
import { createHash } from "node:crypto";
import { run } from "./volna-spec.mjs";
import { parseSpec } from "../lib/spec.mjs";

let failures = 0;
function check(name, cond, detail = "") {
  console.log(`${cond ? "OK  " : "FAIL"} ${name}${!cond && detail ? ` -> ${detail}` : ""}`);
  if (!cond) failures++;
}

const TASK = "t1";
const VOLNA = "/repo/.volna";
const SPEC = `${VOLNA}/journal/specs/TASK-${TASK}.spec.md`;
const FILE = "/repo/bin/test-x.mjs";
const THEMES = ["отказ зависимости", "повтор", "пустой вход", "объём", "конкурентность", "перезапуск",
  "старые данные", "откат", "потребители"];

// sha256 hex от строки (node:crypto)
const sha = (text) => createHash("sha256").update(text, "utf8").digest("hex");

// Кейс спецификации: строка заголовка и строки given/when/then с отступом
const tc = (k, from, { prio = "must", level = "unit", given = true, when = true, then = true } = {}) =>
  [`- TC-${TASK}.${k} · from ${from} · ${prio} · ${level}`,
    given ? "  given: исходное состояние" : null,
    when ? "  when: `run([\"check\"])`" : null,
    then ? "  then: код 0" : null].filter(Boolean).join("\n");

// Текст спецификации из критериев, кейсов, тем постановки и frontmatter
function spec({ acs = [`- AC-${TASK}.1 · первый критерий`], tcs = [tc(1, `AC-${TASK}.1`)],
  themes = THEMES, red = "", frozen = [], thawed = [] } = {}) {
  const frozenLines = frozen.map((f) => `\n  - "${f}"`).join("");
  return `---
task: ${TASK}
red:${red ? ` ${red}` : ""}
frozen:${frozenLines}
---

# ${TASK} - спецификация

Описание задачи.

## Критерии

${acs.join("\n")}

## Кейсы

${tcs.join("\n")}

## Проверка постановки

| тема | кейс или причина |
|---|---|
${themes.map((t) => `| ${t} | TC-${TASK}.1 |`).join("\n")}

## Разморозка
${thawed.join("\n")}
`;
}

const norm = (p) => String(p).replace(/\\/g, "/");

// deps над объектом в памяти: ключ - путь, поиск по концу пути
function makeDeps(files, now = new Date(2026, 10, 28, 18, 30)) {
  const store = { ...files };
  const writes = [];
  const out = [];
  const find = (p) => {
    const n = norm(p);
    return Object.keys(store).find((k) => n === k || n.endsWith(k) || k.endsWith(`/${n}`));
  };
  const deps = {
    log: (...a) => out.push(a.join(" ")),
    err: (...a) => out.push(a.join(" ")),
    volnaDir: VOLNA,
    readText: (p) => { const k = find(p); return k === undefined ? null : store[k]; },
    writeText: (p, text) => { writes.push({ path: norm(p), text }); store[find(p) ?? norm(p)] = text; },
    now: () => now,
  };
  return { deps, store, writes, text: () => out.join("\n") };
}

async function call(argv, files, now) {
  const env = makeDeps(files, now);
  let code;
  try { code = await run(argv, env.deps); } catch (e) { code = `исключение: ${e.message}`; }
  return { code, ...env };
}

const frontmatter = (text) => (String(text).match(/^---\n([\s\S]*?)\n---/) || [, ""])[1];
const thawSection = (text) => String(text).split("## Разморозка")[1] ?? "";

// --- check: покрытие и структура
{
  const r = await call(["check", TASK], { [SPEC]: spec({
    acs: [`- AC-${TASK}.1 · первый`, `- AC-${TASK}.2 · второй`] }) });
  check("check: критерий без кейса - отказ с кодом 1", r.code === 1, String(r.code));
  check("check: критерий без кейса назван с id и словами «нет кейса»",
    r.text().includes(`AC-${TASK}.2`) && r.text().includes("нет кейса"), r.text());
}
{
  const r = await call(["check", TASK], { [SPEC]: spec({
    tcs: [tc(1, `AC-${TASK}.1`), tc(2, `AC-${TASK}.9`)] }) });
  check("check: кейс со ссылкой from на несуществующий критерий - отказ с кодом 1", r.code === 1, String(r.code));
  check("check: в отказе названы кейс и несуществующий критерий",
    r.text().includes(`TC-${TASK}.2`) && r.text().includes(`AC-${TASK}.9`), r.text());
}
{
  const r = await call(["check", TASK], { [SPEC]: spec({
    tcs: [tc(1, `AC-${TASK}.1`, { then: false })] }) });
  check("check: кейс без then - отказ с кодом 1", r.code === 1, String(r.code));
  check("check: в отказе названы кейс и слово then",
    r.text().includes(`TC-${TASK}.1`) && r.text().includes("then"), r.text());
}
{
  const r = await call(["check", TASK], { [SPEC]: spec({
    tcs: [tc(1, `AC-${TASK}.1`), tc(2, `AC-${TASK}.1`, { prio: "may" }), tc(3, `AC-${TASK}.1`, { level: "e2e" })] }) });
  check("check: приоритет may и уровень e2e - отказ с кодом 1", r.code === 1, String(r.code));
  check("check: оба кейса с неверным приоритетом и уровнем названы",
    r.text().includes(`TC-${TASK}.2`) && r.text().includes(`TC-${TASK}.3`), r.text());
}
{
  const r = await call(["check", TASK], { [SPEC]: spec({
    acs: [`- AC-${TASK}.1 · первый`, `- AC-${TASK}.1 · тот же id`] }) });
  check("check: повтор id критерия - отказ с кодом 1", r.code === 1, String(r.code));
  check("check: повторившийся id назван", r.text().includes(`AC-${TASK}.1`), r.text());

  const f = await call(["check", TASK], { [SPEC]: spec({
    acs: [`- AC-${TASK}.1 · свой`, "- AC-zz.2 · чужой задачи"] }) });
  check("check: id критерия чужой задачи - отказ с кодом 1", f.code === 1, String(f.code));
  check("check: чужой id назван", f.text().includes("AC-zz.2"), f.text());
}
{
  const r = await call(["check", TASK], { [SPEC]: spec({ acs: [], tcs: [] }) });
  check("check: спецификация без критериев - отказ с кодом 1", r.code === 1, String(r.code));
  check("check: сказано, что критериев нет", /критери/i.test(r.text()) && /нет/i.test(r.text()), r.text());
}
{
  const r = await call(["check", TASK], { [SPEC]: spec() });
  check("check: правильная спецификация с девятью темами - код 0", r.code === 0, `${r.code} ${r.text()}`);

  const w = await call(["check", TASK], { [SPEC]: spec({ themes: THEMES.filter((t) => t !== "откат") }) });
  check("check: неразобранная тема постановки - предупреждение с кодом 2, не отказ", w.code === 2, `${w.code} ${w.text()}`);
  check("check: в предупреждении названа тема «откат»", w.text().includes("откат"), w.text());
}

// --- freeze: метка red и хэши
const BODY = "export const x = 1;\n";
{
  const r = await call(["freeze", TASK, "bin/test-x.mjs"], { [SPEC]: spec(), [FILE]: BODY });
  const written = r.writes.at(-1)?.text ?? "";
  check("freeze на чистой спецификации - код 0", r.code === 0, `${r.code} ${r.text()}`);
  check("freeze пишет метку red по часам", written.includes("red: 2026-11-28 18:30"), written ? written.slice(0, 300) : "(writeText не вызывался)");
  check("freeze пишет строку «путь sha256» на файл", written.includes(`bin/test-x.mjs ${sha(BODY)}`), written ? written.slice(0, 300) : "(writeText не вызывался)");
}
{
  const r = await call(["freeze", TASK, "bin/test-x.mjs"], { [SPEC]: spec({
    acs: [`- AC-${TASK}.1 · первый`, `- AC-${TASK}.2 · без кейса`] }), [FILE]: BODY });
  check("freeze на спецификации с ошибками - отказ с кодом 1", r.code === 1, String(r.code));
  check("freeze на спецификации с ошибками ничего не пишет", r.writes.length === 0, r.writes.map((w) => w.path).join(","));
}
{
  const r = await call(["freeze", TASK, "bin/nope.mjs"], { [SPEC]: spec(), [FILE]: BODY });
  check("freeze несуществующего файла - отказ с кодом 1", r.code === 1, String(r.code));
  check("freeze несуществующего файла ничего не пишет", r.writes.length === 0, r.writes.map((w) => w.path).join(","));
}
{
  const NEW = "export const x = 2;\n";
  const first = await call(["freeze", TASK, "bin/test-x.mjs"], { [SPEC]: spec(), [FILE]: BODY });
  const once = first.store[SPEC];
  const r = await call(["freeze", TASK, "bin/test-x.mjs"], { [SPEC]: once, [FILE]: NEW },
    new Date(2026, 10, 28, 19, 45));
  const written = r.writes.at(-1)?.text ?? "";
  const lines = written.split("\n").filter((l) => /bin\/test-x\.mjs [0-9a-f]{64}/.test(l));
  check("повторная заморозка - код 0", r.code === 0, `${r.code} ${r.text()}`);
  check("повторная заморозка: строка файла одна, хэш нового содержимого",
    lines.length === 1 && lines[0].includes(sha(NEW)), lines.join(" | ") || "(строк с хэшем нет)");
  check("повторная заморозка: метка red прежняя",
    written.includes("red: 2026-11-28 18:30") && !written.includes("19:45"), frontmatter(written) || "(writeText не вызывался)");
}

// --- thaw: разморозка только с причиной
const FROZEN = spec({ red: "2026-11-28 18:30", frozen: [`bin/test-x.mjs ${sha(BODY)}`] });
{
  const r = await call(["thaw", TASK, "bin/test-x.mjs"], { [SPEC]: FROZEN, [FILE]: BODY });
  check("thaw без --reason - отказ с кодом 1", r.code === 1, String(r.code));
  check("thaw без --reason: файл остаётся в frozen",
    frontmatter(r.store[SPEC]).includes(`bin/test-x.mjs ${sha(BODY)}`), frontmatter(r.store[SPEC]));
}
{
  const reason = "ожидание в тесте неверно";
  const r = await call(["thaw", TASK, "bin/test-x.mjs", "--reason", reason], { [SPEC]: FROZEN, [FILE]: BODY });
  const written = r.writes.at(-1)?.text ?? "";
  check("thaw с причиной - код 0", r.code === 0, `${r.code} ${r.text()}`);
  check("thaw с причиной убирает файл из frozen",
    written !== "" && !frontmatter(written).includes("bin/test-x.mjs"), frontmatter(written) || "(writeText не вызывался)");
  check("thaw с причиной дописывает в «Разморозка» строку с путём и причиной",
    thawSection(written).split("\n").some((l) => l.includes("bin/test-x.mjs") && l.includes(reason)),
    thawSection(written) || "(writeText не вызывался)");
}

// --- trace: связь кейса с тестом
const TEST_A = "/repo/bin/test-a.mjs";
const TEST_A_BODY = "check(\"имя один\", true);\ncheck(\"имя два\", true);\n";
const FROZEN_A = [`bin/test-a.mjs ${sha(TEST_A_BODY)}`];
const AC1 = `AC-${TASK}.1`;

// Кейс со строками test: и необязательной строкой after-code:
const tcLinked = (k, from, { prio = "must", level = "unit", tests = [], after = null } = {}) =>
  [tc(k, from, { prio, level }), ...tests.map((t) => `  test: ${t}`),
    ...(after == null ? [] : [`  after-code: ${after}`])].join("\n");

// Связи кейса в виде [{path, name}] для сравнения
const links = (c) => JSON.stringify((c?.tests ?? []).map((t) => ({ path: t.path, name: t.name })));

{
  const parsed = parseSpec(spec({ tcs: [tcLinked(1, AC1, { tests: ["bin/t.mjs · имя один", "bin/u.mjs · имя два"] })] }));
  check("parseSpec: две строки test: кейса - две связи с путём и именем проверки (TC-261128-traceability-gate.1)",
    links(parsed.cases[0]) === JSON.stringify([{ path: "bin/t.mjs", name: "имя один" }, { path: "bin/u.mjs", name: "имя два" }]),
    links(parsed.cases[0]));
}
{
  const r = await call(["check", TASK], { [SPEC]: spec() });
  check("check: спецификация без строк test: проходит с кодом 0 (TC-261128-traceability-gate.2)", r.code === 0, `${r.code} ${r.text()}`);
}
{
  const r = await call(["trace", TASK], { [TEST_A]: TEST_A_BODY, [SPEC]: spec({ red: "2026-11-28 18:30", frozen: FROZEN_A,
    tcs: [tcLinked(1, AC1, { tests: ["bin/test-a.mjs · имя один"] }), tcLinked(2, AC1)] }) });
  check("trace: must-кейс уровня unit без строки test: - отказ с кодом 1 (TC-261128-traceability-gate.3)", r.code === 1, `${r.code} ${r.text()}`);
  check("trace: отказ называет кейс без строки test: (TC-261128-traceability-gate.3)", r.text().includes(`TC-${TASK}.2`), r.text());
}
{
  const r = await call(["trace", TASK], { [TEST_A]: TEST_A_BODY, [SPEC]: spec({ red: "2026-11-28 18:30", frozen: FROZEN_A,
    tcs: [tcLinked(1, AC1, { tests: ["bin/missing.mjs · имя один"] })] }) });
  check("trace: строка test: на несуществующий файл - отказ с кодом 1 (TC-261128-traceability-gate.4)", r.code === 1, `${r.code} ${r.text()}`);
  check("trace: отказ называет кейс и путь несуществующего файла (TC-261128-traceability-gate.4)",
    r.text().includes(`TC-${TASK}.1`) && r.text().includes("bin/missing.mjs"), r.text());
}
{
  const r = await call(["trace", TASK], { [TEST_A]: TEST_A_BODY, [SPEC]: spec({ red: "2026-11-28 18:30", frozen: FROZEN_A,
    tcs: [tcLinked(1, AC1, { tests: ["bin/test-a.mjs · имя три"] })] }) });
  check("trace: имя проверки не найдено в тексте файла - отказ с кодом 1 (TC-261128-traceability-gate.5)", r.code === 1, `${r.code} ${r.text()}`);
  check("trace: отказ называет кейс и ненайденное имя проверки (TC-261128-traceability-gate.5)",
    r.text().includes(`TC-${TASK}.1`) && r.text().includes("имя три"), r.text());
}
{
  const r = await call(["trace", TASK], { [TEST_A]: TEST_A_BODY, [SPEC]: spec({
    tcs: [tcLinked(1, AC1, { tests: ["bin/test-a.mjs · имя один"] })] }) });
  check("trace: тест не заморожен и подтверждения after-code нет - отказ с кодом 1 (TC-261128-traceability-gate.6)", r.code === 1, `${r.code} ${r.text()}`);
  check("trace: отказ называет кейс и слова «тест после кода» (TC-261128-traceability-gate.6)",
    r.text().includes(`TC-${TASK}.1`) && r.text().includes("тест после кода"), r.text());
}
{
  const text = spec({ tcs: [
    tcLinked(1, AC1, { tests: ["bin/test-a.mjs · имя один"], after: "mutation условие инвертировано -> red" }),
    tcLinked(2, AC1, { tests: ["bin/test-a.mjs · имя два"], after: "reason тест на уже существующее поведение" })] });
  const parsed = parseSpec(text);
  check("parseSpec: строки after-code: mutation и reason разбираются в вид и текст (TC-261128-traceability-gate.15)",
    JSON.stringify(parsed.cases.map((c) => c.afterCode && { kind: c.afterCode.kind, text: c.afterCode.text })) ===
      JSON.stringify([{ kind: "mutation", text: "условие инвертировано -> red" }, { kind: "reason", text: "тест на уже существующее поведение" }]),
    JSON.stringify(parsed.cases.map((c) => c.afterCode)));
  const r = await call(["trace", TASK], { [TEST_A]: TEST_A_BODY, [SPEC]: text });
  check("trace: тест после кода с подтверждением mutation или reason - код 0 (TC-261128-traceability-gate.15)", r.code === 0, `${r.code} ${r.text()}`);
}
{
  const r = await call(["trace", TASK], { [TEST_A]: TEST_A_BODY, [SPEC]: spec({ tcs: [
    tcLinked(1, AC1, { tests: ["bin/test-a.mjs · имя один"], after: "guess что-то" }),
    tcLinked(2, AC1, { tests: ["bin/test-a.mjs · имя два"], after: "reason" })] }) });
  check("trace: after-code неизвестного вида или без текста - отказ с кодом 1 (TC-261128-traceability-gate.16)", r.code === 1, `${r.code} ${r.text()}`);
  check("trace: отказ называет оба кейса с негодным after-code (TC-261128-traceability-gate.16)",
    r.text().includes(`TC-${TASK}.1`) && r.text().includes(`TC-${TASK}.2`), r.text());
}
{
  const r = await call(["trace", TASK], { [TEST_A]: TEST_A_BODY, [SPEC]: spec({ red: "2026-11-28 18:30", frozen: FROZEN_A, tcs: [
    tcLinked(1, AC1, { tests: ["bin/test-a.mjs · имя один"] }),
    tcLinked(2, AC1, { tests: ["bin/test-a.mjs · имя два"] })] }) });
  check("trace: все must-кейсы связаны с замороженными файлами и имена найдены - код 0 (TC-261128-traceability-gate.7)", r.code === 0, `${r.code} ${r.text()}`);
}
{
  const r = await call(["trace", TASK], { [TEST_A]: TEST_A_BODY, [SPEC]: spec({ red: "2026-11-28 18:30", frozen: FROZEN_A, tcs: [
    tcLinked(1, AC1, { tests: ["bin/test-a.mjs · имя один"] }),
    tcLinked(2, AC1, { prio: "should" }),
    tcLinked(3, AC1, { level: "stand" })] }) });
  check("trace: should-кейс без теста - предупреждение с кодом 2 (TC-261128-traceability-gate.8)", r.code === 2, `${r.code} ${r.text()}`);
  check("trace: предупреждение называет should-кейс и не называет must-кейс уровня stand (TC-261128-traceability-gate.8)",
    r.text().includes(`TC-${TASK}.2`) && !r.text().includes(`TC-${TASK}.3`), r.text());
}
{
  const r = await call(["trace", TASK], { [TEST_A]: TEST_A_BODY, [SPEC]: spec({ red: "2026-11-28 18:30", frozen: FROZEN_A,
    acs: [`- ${AC1} · первый`, `- AC-${TASK}.2 · без кейса`],
    tcs: [tcLinked(1, AC1, { tests: ["bin/test-a.mjs · имя один"] })] }) });
  check("trace: критерий без кейса - отказ с кодом 1, как у check (TC-261128-traceability-gate.9)", r.code === 1, `${r.code} ${r.text()}`);
  check("trace: отказ называет критерий без кейса (TC-261128-traceability-gate.9)", r.text().includes(`AC-${TASK}.2`), r.text());
}

console.log(failures === 0 ? "\nВСЕ ПРОВЕРКИ ПРОЙДЕНЫ" : `\nПРОВАЛОВ: ${failures}`);
process.exit(failures === 0 ? 0 : 1);
