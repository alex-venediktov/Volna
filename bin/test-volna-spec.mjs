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

// --- Решения: разбор и проверка записей DR и строк settled (раздел «Решения» спецификации)
const DR = (k) => `DR-${TASK}.${k}`;

// Запись решения: строка заголовка и строки полей с отступом, пропуск поля - null в fields
const drEntry = (id, title, { context = "почему встал вопрос", options = "А - одно; Б - другое",
  decision = "А - потому что проще", consequences = "что это меняет", notAgain = "«сделать Б»" } = {}) =>
  [`- ${id} · ${title}`,
    context == null ? null : `  context: ${context}`,
    options == null ? null : `  options: ${options}`,
    decision == null ? null : `  decision: ${decision}`,
    consequences == null ? null : `  consequences: ${consequences}`,
    notAgain == null ? null : `  not-again: ${notAgain}`].filter(Boolean).join("\n");

// Вставка раздела «Решения» перед «Разморозка»
const withDecisions = (text, lines) => text.replace("## Разморозка", `## Решения\n\n${lines.join("\n")}\n\n## Разморозка`);

{
  const parsed = parseSpec(withDecisions(spec(), [
    drEntry(DR(1), "где живёт запись", { context: "контекст", options: "варианты", decision: "решение",
      consequences: "последствия", notAgain: "не предлагать" }),
    "- settled: первое мелкое · причина",
    "- settled: второе мелкое"]));
  const ds = parsed.decisions || [];
  const d = ds[0] || {};
  check("решения: запись DR с пятью полями разбирается в id, заголовок и поля, not-again - в notAgain (TC-261128-decision-record-review.1)",
    ds.length === 1 && d.id === DR(1) && d.title === "где живёт запись" && d.context === "контекст" &&
      d.options === "варианты" && d.decision === "решение" && d.consequences === "последствия" && d.notAgain === "не предлагать",
    JSON.stringify(parsed.decisions));
  check("решения: две строки settled разбираются с текстом (TC-261128-decision-record-review.1)",
    JSON.stringify((parsed.settled || []).map((s) => s?.text)) === JSON.stringify(["первое мелкое · причина", "второе мелкое"]),
    JSON.stringify(parsed.settled));
}
{
  const r = await call(["check", TASK], { [SPEC]: spec() });
  check("решения: спецификация без раздела «Решения» проходит check с кодом 0 и без S007 (TC-261128-decision-record-review.2)",
    r.code === 0 && !r.text().includes("S007"), `${r.code} ${r.text()}`);
}
{
  const r = await call(["check", TASK], { [SPEC]: withDecisions(spec(), [drEntry(DR(1), "полная запись"), "- settled: мелкое решение"]) });
  const parsed = parseSpec(withDecisions(spec(), [drEntry(DR(1), "полная запись"), "- settled: мелкое решение"]));
  check("решения: полная запись DR и строка settled - check с кодом 0 (TC-261128-decision-record-review.3)",
    r.code === 0 && (parsed.decisions || []).length === 1 && (parsed.settled || []).length === 1,
    `${r.code} ${r.text()} | decisions=${JSON.stringify(parsed.decisions)} settled=${JSON.stringify(parsed.settled)}`);
}
{
  const r = await call(["check", TASK], { [SPEC]: withDecisions(spec(), [
    drEntry(DR(1), "без последствий", { consequences: null, notAgain: null })]) });
  check("решения: запись DR без consequences и not-again - отказ с кодом 1 (TC-261128-decision-record-review.4)", r.code === 1, `${r.code} ${r.text()}`);
  check("решения: отказ называет S007, id записи, consequences и not-again (TC-261128-decision-record-review.4)",
    ["S007", DR(1), "consequences", "not-again"].every((s) => r.text().includes(s)), r.text());
}
{
  const r = await call(["check", TASK], { [SPEC]: withDecisions(spec(), [
    drEntry("DR-other.1", "чужая задача"), drEntry(DR(2), "первая"), drEntry(DR(2), "повтор")]) });
  check("решения: id записи чужой задачи и повтор id - отказ с кодом 1 (TC-261128-decision-record-review.5)", r.code === 1, `${r.code} ${r.text()}`);
  const lines = r.text().split("\n");
  check("решения: S005 называет чужой id, S004 - повторённый (TC-261128-decision-record-review.5)",
    lines.some((l) => l.includes("S005") && l.includes("DR-other.1")) && lines.some((l) => l.includes("S004") && l.includes(DR(2))), r.text());
}
{
  const r = await call(["check", TASK], { [SPEC]: withDecisions(spec(), [
    drEntry(DR(1), "полная запись"), "- settled:", "- просто текст"]) });
  check("решения: пустой settled и неразобранная строка списка - отказ с кодом 1 (TC-261128-decision-record-review.6)", r.code === 1, `${r.code} ${r.text()}`);
  const s005 = r.text().split("\n").filter((l) => l.includes("S005"));
  check("решения: обе строки названы в находках S005 (TC-261128-decision-record-review.6)",
    s005.some((l) => l.includes("settled")) && s005.some((l) => l.includes("просто текст")), r.text());
}
{
  const r = await call(["trace", TASK], { [TEST_A]: TEST_A_BODY, [SPEC]: withDecisions(spec({ red: "2026-11-28 18:30", frozen: FROZEN_A,
    tcs: [tcLinked(1, AC1, { tests: ["bin/test-a.mjs · имя один"] })] }), [drEntry(DR(1), "без решения", { decision: null })]) });
  check("решения: trace при зелёной трассировке и записи DR без decision - отказ с кодом 1 (TC-261128-decision-record-review.7)", r.code === 1, `${r.code} ${r.text()}`);
  check("решения: отказ trace называет S007 и id записи (TC-261128-decision-record-review.7)",
    r.text().includes("S007") && r.text().includes(DR(1)), r.text());
}
{
  const init = await call(["init", TASK], {});
  const written = init.writes.at(-1)?.text ?? "";
  check("решения: init пишет раздел «Решения» с образцом DR, not-again и settled (TC-261128-decision-record-review.8)",
    init.code === 0 && written.includes("## Решения") && written.includes(`${DR(1)} `) &&
      written.includes("not-again:") && written.includes("settled:"),
    written || `(writeText не вызывался) ${init.code} ${init.text()}`);
  const r = await call(["check", TASK], { [SPEC]: written });
  check("решения: check на заготовке init - код 2, ошибок нет (TC-261128-decision-record-review.8)",
    r.code === 2 && r.text().includes("ошибок 0"), `${r.code} ${r.text()}`);
}

// --- Документ: реестр фактов, каркас и факт-чек задачи-документа (строка doc: спецификации)
const F = (k) => `F-${TASK}.${k}`;
const N = (k) => `N-${TASK}.${k}`;
const DOC = "/repo/docs/x.md";
const SRC = "/repo/docs/src.md";
const SRC_BODY = "Вступление. Первая цитата источника. Вторая цитата источника.\n";

// Запись факта: заголовок и строка source: с отступом; source null - строки нет, quote null - только место
const fact = (k, text, { place = "docs/src.md", quote = k === 2 ? "Вторая цитата источника" : "Первая цитата источника",
  source = true, id = F(k) } = {}) =>
  [`- ${id} · ${text}`, source ? `  source: ${place}${quote == null ? "" : ` · ${quote}`}` : null].filter(Boolean).join("\n");

// Узел каркаса: заголовок и строки thesis: и facts: с отступом, null - строки нет
const node = (k, title, { thesis = "тезис узла", facts = [F(k)], id = N(k) } = {}) =>
  [`- ${id} · ${title}`, thesis == null ? null : `  thesis: ${thesis}`,
    facts == null ? null : `  facts: ${facts.length ? facts.join(", ") : "нет"}`].filter(Boolean).join("\n");

// Спецификация-документ: строка doc: во frontmatter, разделы «Факты» и «Каркас» перед «Разморозка»
function docSpec({ doc = "docs/x.md", facts = [fact(1, "первый факт"), fact(2, "второй факт")],
  nodes = [node(1, "первый узел"), node(2, "второй узел")], factsSection = true, frameSection = true } = {}) {
  const base = spec({ tcs: [tc(1, AC1, { level: "stand" })] });
  const sections = [factsSection ? `## Факты\n\n${facts.join("\n")}\n\n` : "",
    frameSection ? `## Каркас\n\n${nodes.join("\n")}\n\n` : ""].join("");
  return base.replace(`task: ${TASK}\n`, `task: ${TASK}\ndoc: ${doc}\n`).replace("## Разморозка", `${sections}## Разморозка`);
}

// Документ: узел - метка id и абзац с названными фактами
const docText = (parts) => parts.map(([n, facts]) => `<!-- ${n} -->\n## Раздел\n\nТекст раздела: ${facts.join(", ")}.\n`).join("\n");
const DOC_OK = docText([[N(1), [F(1)]], [N(2), [F(2)]]]);

// Строки вывода с кодом находки и всеми подстроками
const hasLine = (text, code, ...parts) => text.split("\n").some((l) => l.includes(code) && parts.every((p) => l.includes(p)));

{
  const parsed = parseSpec(docSpec());
  const facts = JSON.stringify((parsed.facts || []).map((f) => ({ id: f.id, text: f.text, place: f.source?.place, quote: f.source?.quote })));
  const nodes = JSON.stringify((parsed.nodes || []).map((n) => ({ id: n.id, title: n.title, thesis: n.thesis, facts: n.facts })));
  check("документ: parseSpec разбирает doc:, факты с местом и цитатой и узел с тезисом и списком фактов (TC-261128-doc-task-flow.1)",
    parsed.fm.doc === "docs/x.md" &&
      facts === JSON.stringify([{ id: F(1), text: "первый факт", place: "docs/src.md", quote: "Первая цитата источника" },
        { id: F(2), text: "второй факт", place: "docs/src.md", quote: "Вторая цитата источника" }]) &&
      JSON.stringify((parsed.nodes || []).map((n) => n.id)) === JSON.stringify([N(1), N(2)]) &&
      parsed.nodes[0].title === "первый узел" && parsed.nodes[0].thesis === "тезис узла" &&
      JSON.stringify(parsed.nodes[0].facts) === JSON.stringify([F(1)]),
    `doc=${parsed.fm.doc} facts=${facts} nodes=${nodes}`);
  const two = parseSpec(docSpec({ nodes: [node(1, "узел", { facts: [F(1), F(2)] })] }));
  check("документ: узел со строкой facts: на два факта - список из двух id (TC-261128-doc-task-flow.1)",
    JSON.stringify(two.nodes?.[0]?.facts) === JSON.stringify([F(1), F(2)]), JSON.stringify(two.nodes));
}
{
  const text = spec({ red: "2026-11-28 18:30", frozen: FROZEN_A, tcs: [tcLinked(1, AC1, { tests: ["bin/test-a.mjs · имя один"] })] });
  const c = await call(["check", TASK], { [TEST_A]: TEST_A_BODY, [SPEC]: text });
  const t = await call(["trace", TASK], { [TEST_A]: TEST_A_BODY, [SPEC]: text });
  check("документ: спецификация без doc:, «Фактов» и «Каркаса» - check и trace с кодом 0 (TC-261128-doc-task-flow.2)",
    c.code === 0 && t.code === 0, `check ${c.code} ${c.text()} | trace ${t.code} ${t.text()}`);
}
{
  const r = await call(["check", TASK], { [SPEC]: docSpec({ facts: [fact(1, "без источника", { source: false }),
    fact(2, "без цитаты", { quote: null })] }) });
  check("документ: факт без source: и факт без цитаты - check отказывает с кодом 1 (TC-261128-doc-task-flow.3)", r.code === 1, `${r.code} ${r.text()}`);
  check("документ: S008 называет оба факта (TC-261128-doc-task-flow.3)",
    hasLine(r.text(), "S008", F(1)) && hasLine(r.text(), "S008", F(2)), r.text());
}
{
  const r = await call(["check", TASK], { [SPEC]: docSpec({ nodes: [
    node(1, "без тезиса", { thesis: null, facts: [F(1)] }),
    node(2, "без фактов", { facts: null }),
    node(3, "чужой факт", { facts: [F(2), F(9)] })] }) });
  check("документ: узел без thesis:, без facts: и со ссылкой на несуществующий факт - check с кодом 1 (TC-261128-doc-task-flow.4)",
    r.code === 1, `${r.code} ${r.text()}`);
  check("документ: S009 называет первые два узла, S010 - третий узел и F-<задача>.9 (TC-261128-doc-task-flow.4)",
    hasLine(r.text(), "S009", N(1)) && hasLine(r.text(), "S009", N(2)) && hasLine(r.text(), "S010", N(3), F(9)), r.text());
}
{
  const r = await call(["check", TASK], { [SPEC]: docSpec({
    facts: [fact(1, "свой"), fact(2, "чужой", { id: "F-zz.1" })],
    nodes: [node(1, "первый", { facts: [F(1)] }), node(1, "повтор", { facts: ["F-zz.1"] })] }) });
  check("документ: чужой id факта и повтор id узла - check с кодом 1 (TC-261128-doc-task-flow.5)", r.code === 1, `${r.code} ${r.text()}`);
  check("документ: S005 называет F-zz.1, S004 - повторённый id узла (TC-261128-doc-task-flow.5)",
    hasLine(r.text(), "S005", "F-zz.1") && hasLine(r.text(), "S004", N(1)), r.text());
}
{
  const r = await call(["check", TASK], { [SPEC]: docSpec({ frameSection: false }) });
  check("документ: doc: задан, раздела «Каркас» нет - check с кодом 1 и S011 (TC-261128-doc-task-flow.6)",
    r.code === 1 && r.text().includes("S011"), `${r.code} ${r.text()}`);
}
{
  const r = await call(["check", TASK], { [SPEC]: docSpec({ facts: [fact(1, "первый"), fact(2, "второй"), fact(3, "ничей")] }) });
  check("документ: факт, не названный ни одним узлом, - предупреждение S102 с кодом 2 и без ошибок (TC-261128-doc-task-flow.7)",
    r.code === 2 && hasLine(r.text(), "S102", F(3)) && r.text().includes("ошибок 0"), `${r.code} ${r.text()}`);
}
{
  const r = await call(["trace", TASK], { [SPEC]: docSpec(), [SRC]: SRC_BODY });
  check("документ: trace при отсутствии файла документа - код 1, T006 и путь документа (TC-261128-doc-task-flow.8)",
    r.code === 1 && hasLine(r.text(), "T006", "docs/x.md"), `${r.code} ${r.text()}`);
}
{
  const doc = docText([[N(1), [F(1), F(7)]]]) + "\nКонец без второго узла.\n";
  const r = await call(["trace", TASK], { [SPEC]: docSpec(), [SRC]: SRC_BODY, [DOC]: doc });
  check("документ: trace при документе без id узла и с лишним id факта - код 1 (TC-261128-doc-task-flow.9)", r.code === 1, `${r.code} ${r.text()}`);
  check("документ: T007 называет второй узел, T008 - F-<задача>.7 (TC-261128-doc-task-flow.9)",
    hasLine(r.text(), "T007", N(2)) && hasLine(r.text(), "T008", F(7)), r.text());
}
{
  const doc = docText([[N(1), []], [N(2), [F(1), F(2)]]]);
  const r = await call(["trace", TASK], { [SPEC]: docSpec(), [SRC]: SRC_BODY, [DOC]: doc });
  check("документ: факт узла 1 назван только в разделе узла 2 - trace с кодом 1, T009 с узлом и фактом (TC-261128-doc-task-flow.10)",
    r.code === 1 && hasLine(r.text(), "T009", N(1), F(1)), `${r.code} ${r.text()}`);
}
{
  const text = docSpec({ facts: [fact(1, "первый", { quote: "Первая   цитата\tисточника" }), fact(2, "второй")] });
  const r = await call(["trace", TASK], { [SPEC]: text, [SRC]: SRC_BODY, [DOC]: DOC_OK });
  check("документ: документ по каркасу и цитаты в источниках с точностью до пробелов - trace с кодом 0 при разобранном реестре (TC-261128-doc-task-flow.11)",
    r.code === 0 && (parseSpec(text).facts || []).length === 2, `${r.code} ${r.text()} | фактов разобрано: ${(parseSpec(text).facts || []).length}`);
}
{
  const r = await call(["trace", TASK], { [SPEC]: docSpec({ facts: [
    fact(1, "цитаты нет в файле", { quote: "такой фразы в источнике нет" }),
    fact(2, "файла нет", { place: "docs/missing.md#Заголовок" })] }), [SRC]: SRC_BODY, [DOC]: DOC_OK });
  check("документ: источник от корня без цитаты и несуществующий файл - trace с кодом 1 (TC-261128-doc-task-flow.12)", r.code === 1, `${r.code} ${r.text()}`);
  check("документ: T010 называет оба факта (TC-261128-doc-task-flow.12)",
    hasLine(r.text(), "T010", F(1)) && hasLine(r.text(), "T010", F(2)), r.text());
}
{
  const EXT = "D:/ext/src.md";
  const r = await call(["trace", TASK], { [SPEC]: docSpec({
    facts: [fact(1, "ссылка", { place: "https://example.com/page", quote: "что-то" }),
      fact(2, "нечитаемый путь", { place: "D:/ext/missing.md", quote: "что-то" }),
      fact(3, "читаемый путь", { place: EXT, quote: "Внешняя цитата" })],
    nodes: [node(1, "первый", { facts: [F(1), F(2), F(3)] })] }),
  [SRC]: SRC_BODY, [EXT]: "Здесь Внешняя цитата лежит.\n", [DOC]: docText([[N(1), [F(1), F(2), F(3)]]]) });
  const findings = r.text().split("\n").filter((l) => /^\s+[ST]\d{3}\s/.test(l));
  check("документ: ссылка и нечитаемый абсолютный путь - trace с кодом 2 и без ошибок (TC-261128-doc-task-flow.13)",
    r.code === 2 && r.text().includes("ошибок 0"), `${r.code} ${r.text()}`);
  check("документ: T102 называет первые два факта, у читаемого абсолютного пути находок нет (TC-261128-doc-task-flow.13)",
    hasLine(r.text(), "T102", F(1)) && hasLine(r.text(), "T102", F(2)) && !findings.some((l) => l.includes(F(3))), r.text());
}
{
  const init = await call(["init", TASK, "--doc", "docs/x.md"], {});
  const written = init.writes.at(-1)?.text ?? "";
  const need = ["doc: docs/x.md", "## Факты", `${F(1)} `, "source:", "## Каркас", `${N(1)} `, "thesis:", "facts:"];
  check("документ: init --doc пишет строку doc: и разделы «Факты» и «Каркас» с образцами (TC-261128-doc-task-flow.15)",
    init.code === 0 && need.every((s) => written.includes(s)),
    `нет: ${need.filter((s) => !written.includes(s)).join(", ")} | ${init.code} ${init.text()}`);
  const r = await call(["check", TASK], { [SPEC]: written });
  check("документ: check на заготовке init --doc - ошибок 0 (TC-261128-doc-task-flow.15)",
    r.code !== 1 && r.text().includes("ошибок 0") && written.includes("## Каркас"), `${r.code} ${r.text()}`);
}
{
  const init = await call(["init", TASK], {});
  const written = init.writes.at(-1)?.text ?? "";
  check("документ: init без --doc не пишет doc:, «Факты» и «Каркас» (TC-261128-doc-task-flow.16)",
    init.code === 0 && written !== "" && !written.includes("doc:") && !written.includes("## Факты") && !written.includes("## Каркас"),
    written || `(writeText не вызывался) ${init.code}`);
}
{
  const r = await call(["check", TASK], { [SPEC]: docSpec({ facts: [], nodes: [] }) });
  check("документ: doc: с пустыми разделами «Факты» и «Каркас» - check с кодом 1 и S011 «нет ни одного узла» (TC-261128-doc-task-flow.19)",
    r.code === 1 && hasLine(r.text(), "S011", "нет ни одного узла"), `${r.code} ${r.text()}`);
}
{
  const text = spec().replace("## Разморозка", "## Факты и допущения\n\n- наблюдение без id\n\n## Разморозка");
  const r = await call(["check", TASK], { [SPEC]: text });
  check("документ: без doc: раздел «Факты и допущения» со строкой без id - свободный текст, S005 нет (TC-261128-doc-task-flow.20)",
    r.code === 0 && !r.text().includes("S005"), `${r.code} ${r.text()}`);
}
{
  const r = await call(["trace", TASK], { [SPEC]: docSpec({
    facts: [fact(1, "обрамление", { place: "`docs/src.md:12-20`", quote: "«Первая цитата источника»" }),
      fact(2, "file-ссылка", { place: "file:///x/y.md", quote: "что-то" }),
      fact(3, "сетевой путь", { place: "//srv/share/a.md", quote: "что-то" })],
    nodes: [node(1, "первый", { facts: [F(1), F(2), F(3)] })] }),
  [SRC]: SRC_BODY, [DOC]: docText([[N(1), [F(1), F(2), F(3)]]]) });
  const t010 = r.text().split("\n").filter((l) => l.includes("T010"));
  check("документ: место в обратных кавычках с :12-20 и цитата в «ёлочках» сверяются без T010, file:// и //srv - T102 (TC-261128-doc-task-flow.21)",
    r.code === 2 && !t010.length && hasLine(r.text(), "T102", F(2)) && hasLine(r.text(), "T102", F(3)), `${r.code} ${r.text()}`);
}
{
  const r = await call(["init", TASK, "--doc"], {});
  check("документ: init --doc без пути - отказ с кодом 1, файл не записан (TC-261128-doc-task-flow.22)",
    r.code === 1 && r.writes.length === 0, `${r.code} записей ${r.writes.length} ${r.text()}`);
}

// --- Строгость tests-first: урезанная спецификация без таблицы тем и записи решения
// Спецификация с критерием и кейсом без раздела «Проверка постановки»; strict - строка strictness: во frontmatter
const lean = (strict) => `---
task: ${TASK}
${strict ? "strictness: tests-first\n" : ""}red:
frozen:
---

# ${TASK} - спецификация

## Критерии

- AC-${TASK}.1 · первый критерий

## Кейсы

${tc(1, `AC-${TASK}.1`)}

## Разморозка
`;
{
  const init = await call(["init", TASK, "--tests-first"], {});
  const written = init.writes.at(-1)?.text ?? "";
  const need = ["strictness: tests-first", "## Критерии", "## Кейсы", "## Разморозка"];
  const deny = ["## Проверка постановки", "## Решения"].filter((s) => written.includes(s));
  check("строгость: init --tests-first пишет strictness: tests-first, критерии, кейсы и разморозку без таблицы тем и решений (TC-261128-strictness-profile-line.14)",
    init.code === 0 && written !== "" && need.every((s) => written.includes(s)) && deny.length === 0,
    `нет: ${need.filter((s) => !written.includes(s)).join(", ")} | лишнее: ${deny.join(", ")} | ${init.code} ${init.text()}`);
}
{
  const r = await call(["check", TASK], { [SPEC]: lean(true) });
  check("строгость: check спецификации strictness: tests-first без таблицы тем - код 0, S101 нет (TC-261128-strictness-profile-line.15)",
    r.code === 0 && !r.text().includes("S101"), `${r.code} ${r.text()}`);
}
{
  const r = await call(["check", TASK], { [SPEC]: lean(false) });
  check("строгость: та же спецификация без strictness: tests-first - код 2 и S101 как раньше (TC-261128-strictness-profile-line.16)",
    r.code === 2 && r.text().includes("S101"), `${r.code} ${r.text()}`);
}
{
  const init = await call(["init", TASK], {});
  const written = init.writes.at(-1)?.text ?? "";
  check("строгость: init без флага пишет прежнюю заготовку с таблицей тем и без strictness: (TC-261128-strictness-profile-line.17)",
    init.code === 0 && written.includes("## Проверка постановки") && !written.includes("strictness:"),
    written || `(writeText не вызывался) ${init.code}`);
}
// Флаг перед id, флаг со значением true и вместе с --doc (находка ревью со стороны)
{
  const before = await call(["init", "--tests-first", TASK], {});
  const eq = await call(["init", TASK, "--tests-first=true"], {});
  const both = await call(["init", TASK, "--tests-first", "--doc", "d.md"], {});
  const ok = (r) => r.code === 0 && r.writes.length === 1 && r.writes[0].path.endsWith(`TASK-${TASK}.spec.md`)
    && r.writes[0].text.includes("strictness: tests-first");
  check("строгость: init --tests-first перед id и --tests-first=true пишут урезанную спецификацию задачи, вместе с --doc - отказ без записи (TC-261128-strictness-profile-line.23)",
    ok(before) && ok(eq) && both.code === 1 && both.writes.length === 0,
    `${before.code} ${before.writes.map((w) => w.path)} | ${eq.code} ${eq.writes.map((w) => w.path)} | ${both.code} ${both.writes.length}`);
}

console.log(failures === 0 ? "\nВСЕ ПРОВЕРКИ ПРОЙДЕНЫ" : `\nПРОВАЛОВ: ${failures}`);
process.exit(failures === 0 ? 0 : 1);
