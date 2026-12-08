/**
 * Проверка записей-ответов на развилки без файловой системы и без сети: вика подаётся заглушками
 * чтения. Главное, что проверяется: `volna-wiki answers` печатает только записи с полем «вопрос»,
 * вопрос и вывод целиком, отбирает по этапу и словам развилки, а линт ловит вопрос не у
 * договорённости (K025) и два ответа на один вопрос (K026).
 *
 * Запуск: node bin/test-volna-wiki-answers.mjs
 */
import { run } from "./volna-wiki.mjs";
import { readRecords } from "../lib/wiki.mjs";
import { lint, WARN } from "../lib/wiki-lint.mjs";

const TC = "TC-261208-answers-as-defaults";

let failures = 0;
function check(name, cond, detail = "") {
  console.log(`${cond ? "OK  " : "FAIL"} ${name}${!cond && detail ? ` -> ${detail}` : ""}`);
  if (!cond) failures++;
}

// Путь в единой форме со слешами (test-volna-wiki.mjs)
const nrm = (p) => String(p).replace(/\\/g, "/");

// Вика из заданных файлов: соглашений нет, поэтому действуют умолчания
function wikiDeps(files) {
  const out = [];
  return {
    out,
    cwd: "/w",
    exists: (p) => nrm(p).includes("/w/wiki"),
    listFiles: () => Object.keys(files),
    readFile: (p) => {
      const n = nrm(p);
      if (n in files) return files[n];
      throw new Error(`нет файла ${n}`);
    },
    write: () => { throw new Error("answers и lint ничего не пишут"); },
    log: (s) => out.push(String(s)),
    err: (s) => out.push(String(s)),
  };
}

// Прогон CLI: код выхода и весь вывод одним текстом
async function answers(files, argv = []) {
  const d = wikiDeps(files);
  let code;
  try { code = await run(["answers", ...argv], d); } catch (e) { code = `исключение: ${e.message}`; }
  return { code, text: d.out.join("\n") };
}

// Линт над той же викой, что видит CLI
function lintOf(files) {
  const { records, files: list } = readRecords("/w/wiki", wikiDeps(files));
  return lint({ records, files: list });
}

const QUESTION = "Какой формат у сообщения коммита · с трейлерами или без?";
const OUT_1 = "**вывод:** одна строка `версия плагина <X.Y.Z>: <что сделано>`, без трейлеров;";
const OUT_2 = "исключение - коммит презентации идёт без номера версии.";
const ANCHOR_Q = "сообщение-коммита-одна-строка-без-трейлеров";
const ANCHOR_AGREE = "версия-правится-в-двух-манифестах";
const ANCHOR_LIMIT = "порог-файла-вики-двести-строк";

const BODY_Q = `**тип:** договорённость · **предмет:** сообщение коммита · **этапы:** deliver

**вопрос:** ${QUESTION}

${OUT_1}
${OUT_2}
`;
const BODY_AGREE = `**тип:** договорённость · **предмет:** версия плагина · **этапы:** deliver

**вывод:** версия правится в plugin.json и marketplace.json одним заходом с правкой.
`;
const BODY_LIMIT = `**тип:** ограничение · **предмет:** объём файла вики · **этапы:** capture

**вывод:** файл длиннее двухсот строк линт помечает предупреждением.
`;

// Раскладка «файл на запись»
const SPLIT = {
  "/w/wiki/project/commit-message.md": `# Сообщение коммита - одна строка без трейлеров\n\n${BODY_Q}`,
  "/w/wiki/project/version.md": `# Версия правится в двух манифестах\n\n${BODY_AGREE}`,
  "/w/wiki/process/wiki-size.md": `# Порог файла вики двести строк\n\n${BODY_LIMIT}`,
};
// Раскладка «файл с секциями»
const SECTIONED = {
  "/w/wiki/project/conventions.md": `# Конвенции проекта

**раздел:** project · **тема:** конвенции

## Сообщение коммита - одна строка без трейлеров

${BODY_Q}
## Версия правится в двух манифестах

${BODY_AGREE}
## Порог файла вики двести строк

${BODY_LIMIT}`,
};

// TC.1: печатается только запись с вопросом, вопрос и все строки вывода целиком
for (const [layout, files, rel] of [
  ["файл на запись", SPLIT, "project/commit-message.md"],
  ["файл с секциями", SECTIONED, "project/conventions.md"],
]) {
  const r = await answers(files);
  check(`answers печатает ссылку на запись с вопросом, вопрос целиком и код 0 (${layout}) (${TC}.1)`,
    r.code === 0 && r.text.includes(`${rel}#${ANCHOR_Q}`) && r.text.includes(QUESTION), `код ${r.code}: ${r.text}`);
  check(`answers печатает обе строки многострочного вывода (${layout}) (${TC}.1)`,
    r.text.includes("без трейлеров;") && r.text.includes(OUT_2), r.text);
  check(`договорённость и ограничение без вопроса answers не печатает (${layout}) (${TC}.1)`,
    r.text.includes(ANCHOR_Q) && !r.text.includes(ANCHOR_AGREE) && !r.text.includes(ANCHOR_LIMIT), r.text);
}

// TC.2: вика без записей-ответов - сообщение и код 0
{
  const files = { ...SPLIT };
  delete files["/w/wiki/project/commit-message.md"];
  const r = await answers(files);
  check(`вика без поля вопрос: answers пишет «записей-ответов нет» и выходит с кодом 0 (${TC}.2)`,
    r.code === 0 && r.text.includes("записей-ответов нет"), `код ${r.code}: ${r.text}`);
}

const QUESTION_SPEC = "Писать ли кейсы уровня stand в спецификацию?";
const QUESTION_IMPL = "Какой временный каталог брать для скриптов?";
const ANCHOR_SPEC = "кейсы-stand-пишутся-в-спецификацию";
const ANCHOR_IMPL = "временные-файлы-скриптов-лежат-в-temp-пользователя";
const STAGED = {
  "/w/wiki/process/stand-cases.md": `# Кейсы stand пишутся в спецификацию

**тип:** договорённость · **предмет:** кейсы спецификации · **этапы:** spec

**вопрос:** ${QUESTION_SPEC}

**вывод:** да, кейсы stand пишутся в спецификацию и проверяются глазами на advocate.
`,
  "/w/wiki/process/temp-files.md": `# Временные файлы скриптов лежат в Temp пользователя

**тип:** договорённость · **предмет:** временные файлы · **этапы:** implement

**вопрос:** ${QUESTION_IMPL}

**вывод:** только каталог Temp пользователя, корень диска не трогать.
`,
};

// TC.3: --stage оставляет записи своего этапа
{
  const r = await answers(STAGED, ["--stage", "spec"]);
  check(`answers --stage spec печатает запись с этапом spec и не печатает запись с этапом implement (${TC}.3)`,
    r.text.includes(`process/stand-cases.md#${ANCHOR_SPEC}`) && !r.text.includes(ANCHOR_IMPL), r.text);
}

// TC.4: слова только из вопроса второй записи отсекают первую
{
  const r = await answers(STAGED, ["каталог", "скриптов"]);
  check(`answers со словами из вопроса второй записи печатает только вторую (${TC}.4)`,
    r.text.includes(`process/temp-files.md#${ANCHOR_IMPL}`) && r.text.includes(QUESTION_IMPL) && !r.text.includes(ANCHOR_SPEC), r.text);
}

// TC.5: запись без этапов годится на любом этапе
{
  const files = {
    "/w/wiki/process/any-stage.md": `# Ответ годится на любом этапе

**тип:** договорённость · **предмет:** язык комментариев

**вопрос:** На каком языке писать комментарии в коде?

**вывод:** на русском, одной строкой, с ASCII-пунктуацией.
`,
  };
  const r = await answers(files, ["--stage", "spec"]);
  check(`answers --stage spec печатает запись с вопросом без поля этапы (${TC}.5)`,
    r.text.includes("process/any-stage.md#ответ-годится-на-любом-этапе"), r.text);
}

// TC.6: вопрос у записи не договорённость - K025 у этой записи (файл с секциями)
{
  const files = {
    "/w/wiki/process/wiki-rules.md": `# Правила вики

**раздел:** process · **тема:** вика

## Порог файла вики двести строк

**тип:** ограничение · **предмет:** объём файла вики · **этапы:** capture

**вопрос:** Сколько строк допускается в файле вики?

**вывод:** файл длиннее двухсот строк линт помечает предупреждением.
`,
  };
  const k025 = lintOf(files).filter((f) => f.code === "K025");
  check(`вопрос у записи типа ограничение даёт предупреждение K025 у этой записи (${TC}.6)`,
    k025.length === 1 && k025[0].level === WARN && k025[0].at === `process/wiki-rules.md#${ANCHOR_LIMIT}`, JSON.stringify(k025));
}

// TC.7: одинаковый вопрос с разницей в регистре, пробелах и конечном знаке - K026 у второй
{
  const rec = (heading, question) => `# ${heading}

**тип:** договорённость · **предмет:** сообщение коммита · **этапы:** deliver

**вопрос:** ${question}

**вывод:** одна строка без трейлеров.
`;
  const files = {
    "/w/wiki/project/commit-a.md": rec("Сообщение коммита - одна строка без трейлеров", "Нужны ли трейлеры в сообщении коммита?"),
    "/w/wiki/project/commit-b.md": rec("Трейлеры в коммит не пишутся", "нужны  ЛИ трейлеры в  сообщении коммита"),
  };
  const k026 = lintOf(files).filter((f) => f.code === "K026");
  check(`одинаковый вопрос двух договорённостей даёт предупреждение K026 у второй (${TC}.7)`,
    k026.length === 1 && k026[0].level === WARN && k026[0].at === "project/commit-b.md#трейлеры-в-коммит-не-пишутся", JSON.stringify(k026));
  check(`находка K026 называет первую запись с тем же вопросом (${TC}.7)`,
    k026.length === 1 && String(k026[0].what).includes("commit-a"), JSON.stringify(k026));
}

// TC.8: чистая договорённость с уникальным вопросом - ни K025, ни K026 (зелёный и до реализации)
{
  const found = lintOf(SPLIT).filter((f) => f.code === "K025" || f.code === "K026");
  check(`договорённость с уникальным вопросом не даёт ни K025, ни K026 (${TC}.8)`, found.length === 0, JSON.stringify(found));
}

if (failures) {
  console.log(`\nпровалов: ${failures}`);
  process.exit(1);
}
console.log("\nВСЕ ПРОВЕРКИ ПРОЙДЕНЫ");
