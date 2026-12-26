#!/usr/bin/env node
/**
 * Сквозная проверка репозитория «Волны» - строка «проверка перед доставкой» `.volna/project.md`:
 * hooks, все наборы `bin/test-volna-*.mjs` (по имени, новый набор попадает сам) и линт документации.
 * Набор засчитан, только если вышел с 0 и напечатал «ВСЕ ПРОВЕРКИ ПРОЙДЕНЫ»: тишина с кодом 0 - провал.
 *
 * Запуск: node bin/test-all.mjs
 */
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const PASSED = "ВСЕ ПРОВЕРКИ ПРОЙДЕНЫ";

const suites = [
  { name: "hooks/test-hooks.mjs", args: [join(root, "hooks", "test-hooks.mjs"), root], marker: PASSED, codes: [0] },
  ...readdirSync(join(root, "bin"))
    .filter((f) => /^test-volna-.+\.mjs$/.test(f))
    .sort()
    .map((f) => ({ name: `bin/${f}`, args: [join(root, "bin", f)], marker: PASSED, codes: [0] })),
  { name: "bin/volna-doc.mjs lint", args: [join(root, "bin", "volna-doc.mjs"), "lint"], marker: null, codes: [0, 2] },
];

let failed = 0;
for (const s of suites) {
  const res = spawnSync(process.execPath, s.args, { cwd: root, encoding: "utf8", timeout: 300000, maxBuffer: 64 * 1024 * 1024 });
  const out = `${res.stdout || ""}${res.stderr || ""}`;
  const ok = s.codes.includes(res.status) && (!s.marker || out.toLowerCase().includes(s.marker.toLowerCase()));
  if (!ok) {
    failed++;
    const lines = out.split(/\r?\n/).filter((l) => !/^OK/.test(l) && /^FAIL|Error|ошиб/i.test(l)).slice(0, 15);
    console.log(`FAIL ${s.name} (код ${res.status ?? "таймаут"}${s.codes.includes(res.status) ? `, нет строки «${s.marker}»` : ""})`);
    for (const l of lines) console.log(`     ${l}`);
  } else {
    console.log(`OK   ${s.name}`);
  }
}

console.log(`\nнаборов: ${suites.length}`);
console.log(failed ? `ПРОВАЛЕНО: ${failed}` : PASSED);
process.exit(failed ? 1 : 0);
