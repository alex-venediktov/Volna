# Таймаут `spawnSync` с `shell: true` убивает шелл, а процесс команды живёт дальше

**тип:** ограничение · **предмет:** запуск команды с таймаутом · **этапы:** implement, advocate, unit-tests
**раздел:** process

**вывод:** `spawnSync(command, { shell: true, timeout })` по таймауту возвращает управление и
гасит только шелл. Процесс, который шелл запустил, остаётся жить: на Windows `node`, порождённый
через `cmd.exe`, через три секунды после таймаута в одну секунду всё ещё пишет файл в рабочее
дерево. Зависший тест переживает таймаут и портит следующий прогон. Гасить надо дерево процессов:
на Windows `taskkill /pid <pid> /T /F`, на POSIX `spawn` с `detached: true` и
`process.kill(-pid)` по группе процессов. Проверка ставится на настоящем процессе, без подстановок:
команда с отложенной записью файла и короткий таймаут, затем файла быть не должно.

**источник:**
- `bin/volna-verify.mjs#execShell` — `spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { windowsHide: true })`
- `hooks/test-hooks.mjs:1631` — `setTimeout(()=>require('fs').writeFileSync('late.txt','x'),3000)`

**проверено:** 2026-12-26

**связи:** [[test-hanging-fetch-needs-held-timer]]
