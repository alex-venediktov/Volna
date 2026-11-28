/**
 * Символы источника для якорей вики `путь#Символ`: определения по правилам языка и их тела.
 *
 * Правила встроенные, без внешних инструментов: вердикт сверки обязан совпадать на всех машинах
 * команды, а universal-ctags есть не у всех. Разбор грубый намеренно - тело символа тянется до
 * следующего определения с отступом не больше своего, и на вложенных конструкциях это даёт
 * предупреждение «вне символа», а не ложное «точно».
 */
import { slug } from "./wiki.mjs";

const MOD_CS = "public|private|protected|internal|static|virtual|override|abstract|async|sealed|extern|new|final|synchronized|readonly|partial|unsafe";
const NOT_NAME = new Set(["if", "for", "foreach", "while", "switch", "catch", "function", "return", "with", "do", "else", "using", "lock", "fixed", "typeof", "sizeof", "nameof", "new"]);

/** Правило языка: строка -> имя определения или null. */
const RULES = {
  js: [
    /^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)/,
    /^\s*(?:export\s+)?(?:default\s+)?(?:abstract\s+)?class\s+([A-Za-z_$][\w$]*)/,
    /^\s*(?:export\s+)?(?:interface|enum|type)\s+([A-Za-z_$][\w$]*)/,
    // Только экспорт: обычный const скрипта забрал бы телом все операторы до следующего определения
    /^export\s+(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=/,
    /^\s+(?:(?:static|async|get|set|public|private|protected|readonly|override)\s+)*\*?([A-Za-z_$][\w$]*)\s*\([^)]*\)\s*(?::\s*[^{]+)?\{\s*$/,
  ],
  cs: [
    new RegExp(`^\\s*(?:(?:${MOD_CS})\\s+)*(?:class|interface|struct|enum|record)\\s+(\\w+)`),
    new RegExp(`^\\s*(?:(?:${MOD_CS})\\s+)+[\\w<>\\[\\],.?]+(?:\\s+[\\w<>\\[\\],.?]+)*?\\s+(\\w+)\\s*(?:<[^>]*>)?\\s*\\(`),
    new RegExp(`^\\s*(?:(?:${MOD_CS})\\s+)+[\\w<>\\[\\],.?]+\\s+(\\w+)\\s*(?:\\{|=>)`),
    // Конструктор: модификаторы и сразу имя, без типа
    new RegExp(`^\\s*(?:(?:${MOD_CS})\\s+)+(\\w+)\\s*\\(`),
  ],
  pas: [
    /^\s*(?:class\s+)?(?:procedure|function|constructor|destructor)\s+([\w.]+)/i,
    /^\s*(\w+)\s*=\s*(?:packed\s+)?(?:class|record|interface|object)\b/i,
  ],
  py: [/^\s*(?:async\s+)?def\s+(\w+)/, /^\s*class\s+(\w+)/],
  sh: [/^\s*function\s+([\w.-]+)/, /^\s*([\w.-]+)\s*\(\)\s*\{?\s*$/],
};

const EXT = {
  js: "js", mjs: "js", cjs: "js", ts: "js", tsx: "js", jsx: "js",
  cs: "cs", java: "cs",
  pas: "pas", dpr: "pas", inc: "pas",
  py: "py",
  sh: "sh", bash: "sh",
  md: "md", markdown: "md",
};

/** Язык файла по расширению или null, если правил для него нет. */
export function languageOf(path) {
  const m = /\.([A-Za-z0-9]+)$/.exec(String(path));
  return m ? EXT[m[1].toLowerCase()] ?? null : null;
}

/** Определения файла в порядке строк: имя, строка, отступ (у заголовка - уровень). */
function definitions(lines, lang) {
  const out = [];
  if (lang === "md") {
    let fence = false;
    lines.forEach((l, k) => {
      if (/^\s*(```|~~~)/.test(l)) { fence = !fence; return; }
      const m = !fence && /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(l);
      if (m) out.push({ name: slug(m[2]), line: k + 1, indent: m[1].length });
    });
    return out;
  }
  const rules = RULES[lang] ?? [];
  lines.forEach((l, k) => {
    for (const re of rules) {
      const m = re.exec(l);
      if (m && !NOT_NAME.has(m[1])) {
        out.push({ name: m[1], line: k + 1, indent: l.match(/^\s*/)[0].length });
        break;
      }
    }
  });
  return out;
}

/** Символы файла: имя, составное имя, первая и последняя строка тела. */
export function symbolsOf(text, path) {
  const lang = languageOf(path);
  if (!lang) return [];
  const lines = String(text).split(/\r?\n/);
  const defs = definitions(lines, lang);
  const out = [];
  const braces = lang === "js" || lang === "cs";
  defs.forEach((d, i) => {
    const next = defs.slice(i + 1).find((n) => n.indent <= d.indent);
    let end = next ? next.line - 1 : lines.length;
    // В языках со скобками тело кончается закрывающей скобкой своего отступа, а не следующим определением
    if (braces) {
      const own = lines[d.line - 1];
      const count = (s, c) => s.split(c).length - 1;
      if (own.trim().endsWith("}") && count(own, "{") === count(own, "}")) end = d.line;
      else {
        for (let k = d.line; k < end; k++) {
          const l = lines[k];
          if (l.trim().startsWith("}") && l.match(/^\s*/)[0].length === d.indent) { end = k + 1; break; }
        }
      }
    }
    // Родитель - ближайший объемлющий символ с меньшим отступом; у заголовков имя не составное
    let qname = d.name;
    if (lang !== "md") {
      const parent = [...out].reverse().find((p) => p.indent < d.indent && p.end >= d.line);
      if (parent) qname = `${parent.qname}.${d.name}`;
    }
    out.push({ name: d.name, qname, line: d.line, end, indent: d.indent });
  });
  return out.map(({ name, qname, line, end }) => ({ name, qname, line, end }));
}

/** Символы, подходящие под имя из якоря: полное имя, его хвост после точки или простое имя. */
export function findSymbol(text, path, name) {
  return symbolsOf(text, path).filter((s) => s.qname === name || s.qname.endsWith(`.${name}`) || s.name === name);
}

/** Составное имя самого внутреннего символа, содержащего строку. */
export function enclosingSymbol(text, path, line) {
  const hit = symbolsOf(text, path).filter((s) => s.line <= line && line <= s.end);
  return hit.length ? hit[hit.length - 1].qname : null;
}
