/**
 * Гейт-команда проверки: команда из строки «проверка перед доставкой» таблицы `## Команды`,
 * отпечаток рабочего дерева и вердикт гейта по записи прогона (`bin/volna-verify.mjs`, `hooks/gate.mjs`).
 */
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

// Имя строки таблицы команд проекта (`templates/project.template.md`)
export const VERIFY_ROW = "проверка перед доставкой";
// Сколько последних строк вывода хранит запись и лог
export const TAIL_LINES = 40;
// Таймаут команды по умолчанию, мс (`VOLNA_VERIFY_TIMEOUT_MS`)
export const DEFAULT_TIMEOUT_MS = 600000;
// После стольких провалов подряд работа останавливается вопросом человеку
export const STOP_AFTER = 3;

/** Команда проверки из текста project.md; нет раздела, строки, пустая ячейка или плейсхолдер - null. */
export function verifyCommand(projectText) {
  const text = String(projectText ?? "").replace(/\r\n/g, "\n");
  const start = text.search(/^##[ \t]+Команды[ \t]*$/m);
  if (start < 0) return null;
  const rest = text.slice(start).split("\n").slice(1);
  const end = rest.findIndex((l) => /^##[ \t]/.test(l));
  for (const line of end < 0 ? rest : rest.slice(0, end)) {
    const cells = line.split("|").map((c) => c.trim());
    if (cells.length < 4 || cells[1].toLowerCase() !== VERIFY_ROW) continue;
    const cmd = cells.slice(2, -1).join("|").trim().replace(/^`+|`+$/g, "").trim();
    if (!cmd || /^<.*>$/.test(cmd)) return null;
    return cmd;
  }
  return null;
}

/** Последние n строк вывода без хвостового перевода строки. */
export function tailLines(output, n = TAIL_LINES) {
  const lines = String(output ?? "").replace(/\r\n/g, "\n").replace(/\n+$/, "").split("\n");
  return lines.length === 1 && lines[0] === "" ? [] : lines.slice(-n);
}

/** Путь записи прогона задачи: каталог журнала, он в .gitignore. */
export function recordPath(volnaDir, task) {
  return join(volnaDir, "journal", "verify", `TASK-${task}.json`);
}

/** Запуск git в корне репозитория; env дополняет окружение процесса. */
export function gitIn(root) {
  return (args, env = {}) => execFileSync("git", args, {
    cwd: root, encoding: "utf8", env: { ...process.env, ...env },
    stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024,
  });
}

/** Хэш дерева рабочей копии во временном индексе (копия настоящего, add -A без журнала, write-tree); сбой - null. */
export function treeFingerprint(root, git = gitIn(root)) {
  const tmp = join(tmpdir(), `volna-verify-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}.index`);
  try {
    const index = resolve(root, git(["rev-parse", "--git-path", "index"]).trim());
    if (existsSync(index)) copyFileSync(index, tmp);
    const env = { GIT_INDEX_FILE: tmp };
    git(["add", "-A"], env);
    git(["rm", "-r", "-q", "--cached", "--ignore-unmatch", "--", ".volna/journal"], env);
    return git(["write-tree"], env).trim() || null;
  } catch {
    return null;
  } finally {
    try { rmSync(tmp, { force: true }); } catch { /* временный файл не мешает */ }
  }
}

/** Прошла ли проверка для текущего дерева и команды: { ok, reason } по записи прогона и отпечатку. */
export function verifyVerdict(record, fingerprint, command = null) {
  if (!record || !record.fingerprint) {
    return { ok: false, reason: "проверка перед доставкой не запускалась: volna-verify run." };
  }
  if (record.fingerprint !== fingerprint) {
    return { ok: false, reason: `дерево изменилось после проверки ${record.at || ""}: повтори volna-verify run.` };
  }
  if (record.skipped) return { ok: true, reason: `проверка пропущена: ${record.skipped}` };
  if (command && record.command !== command) {
    return { ok: false, reason: `команда проверки сменилась после прогона ${record.at || ""}: повтори volna-verify run.` };
  }
  if (record.code === 0 && !record.timedOut) return { ok: true, reason: "проверка прошла" };
  const tail = (record.tail || []).slice(-5).join(" | ");
  const why = record.timedOut ? "таймаут" : `код ${record.code}`;
  return {
    ok: false,
    reason: `проверка не прошла (${why}, ${record.at || ""})${tail ? `: ${tail}` : ""}. Исправь и повтори volna-verify run.`,
  };
}
