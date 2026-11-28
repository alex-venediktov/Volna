---
task: 261128-traceability-gate
red: 2026-11-28 18:24
frozen:
  - "bin/test-volna-spec.mjs d344ddaba054e8e9188355a2fdc14451dedb9b3338a959adba6bd3c11af9c22c"
  - "hooks/test-hooks.mjs 4b9051db336c6f71b58b71dbbb2db9a5fb24dee558f766b5f0a75d94624c38ac"
---

# 261128-traceability-gate - спецификация

Трассировка «кейс -> тест» в файле спецификации и гейт на неё. Связь кейса с тестом - строка кейса
`test: <путь от корня репозитория> · <имя проверки>` (аналог колонки implementation в списочном
формате спецификации, строк может быть несколько). Проверка - `node bin/volna-spec.mjs trace <задача>`,
точка входа для тестов - `run(argv, deps)` из `bin/volna-spec.mjs` (deps как у `check`). Коды:
0 чисто, 1 ошибки, 2 только предупреждения, 3 сбой. Имя проверки ищется подстрокой в тексте
файла; файл читается `readText(<корень>/<путь>)`. Тест «написан раньше кода» - его файл есть
в `frozen` спецификации (заморожен на red); иначе тест написан после кода, и кейс требует строки
`after-code: mutation <что сломано> -> red` либо `after-code: reason <почему>`. `parseSpec` -
из `lib/spec.mjs`, связи кейса - `tc.tests` (`[{path, name}]`), подтверждение - `tc.afterCode`
(`{kind: "mutation"|"reason", text}` или `null`).

## Критерии

- AC-261128-traceability-gate.1 · строка `test:` кейса разбирается в путь и имя проверки; спецификация без строк `test:` проходит `volna-spec check` как раньше (старые спецификации не ломаются)
- AC-261128-traceability-gate.2 · `volna-spec trace` отказывает (код 1) и называет кейс, если у must-кейса уровня unit или integration нет строки `test:`
- AC-261128-traceability-gate.3 · `volna-spec trace` отказывает (код 1), если файла из строки `test:` нет или в его тексте не найдено имя проверки, и называет кейс и файл
- AC-261128-traceability-gate.4 · must-кейс, у которого ни один тестовый файл связи не заморожен на red (тест написан после кода), требует строки `after-code: mutation <что сломано> -> red` либо `after-code: reason <почему тест не мог быть до кода>`; нет ни одной или строка без текста - ошибка `volna-spec trace`
- AC-261128-traceability-gate.5 · `volna-spec trace` на полностью связанной спецификации - код 0; should-кейс без теста - предупреждение и код 2; must-кейс уровня stand теста не требует (его закрывает `visual`); ошибки `check` входят в ошибки `trace`
- AC-261128-traceability-gate.6 · hook `gate.mjs` отклоняет `git commit` активной задачи, у которой есть спецификация с ошибками трассировки, и называет в причине `volna-spec trace`; трассировка зелёная (или только предупреждения) - коммит проходит прежние проверки; спецификации нет - гейт по трассировке молчит
- AC-261128-traceability-gate.7 · тексты флоу: этап `unit-tests` при наличии спецификации - трассировка (тесты should-кейсов, строки `test:`, подтверждение кода раньше теста, `volna-spec trace` зелёный), без спецификации - как раньше; `advocate` проверяет смысл связи (тест проверяет then кейса); этапов по-прежнему 13, имя `unit-tests` и `STAGES` не меняются
- AC-261128-traceability-gate.8 · выпуск: версия 0.1.79 в `plugin.json` и `marketplace.json`, решение в `docs/DECISIONS.md`, `volna-doc lint` без ошибок, все десять наборов тестов зелёные

## Кейсы

- TC-261128-traceability-gate.1 · from AC-261128-traceability-gate.1 · must · unit
  given: кейс со строками `test: bin/t.mjs · имя один` и `test: bin/u.mjs · имя два`
  when: `parseSpec(текст)`
  then: у кейса две связи с путями `bin/t.mjs`, `bin/u.mjs` и именами «имя один», «имя два»
  test: bin/test-volna-spec.mjs · (TC-261128-traceability-gate.1)
- TC-261128-traceability-gate.2 · from AC-261128-traceability-gate.1 · must · unit
  given: правильная спецификация без строк `test:`
  when: `run(["check", <задача>])`
  then: код 0, как до трассировки
  test: bin/test-volna-spec.mjs · (TC-261128-traceability-gate.2)
- TC-261128-traceability-gate.3 · from AC-261128-traceability-gate.2 · must · unit
  given: must-кейс уровня unit без строки `test:`
  when: `run(["trace", <задача>])`
  then: код 1, в выводе id кейса
  test: bin/test-volna-spec.mjs · (TC-261128-traceability-gate.3)
- TC-261128-traceability-gate.4 · from AC-261128-traceability-gate.3 · must · unit
  given: must-кейс со строкой `test:` на файл, которого нет
  when: `run(["trace", <задача>])`
  then: код 1, в выводе id кейса и путь файла
  test: bin/test-volna-spec.mjs · (TC-261128-traceability-gate.4)
- TC-261128-traceability-gate.5 · from AC-261128-traceability-gate.3 · must · unit
  given: must-кейс со строкой `test:` на существующий файл, в тексте которого нет имени проверки
  when: `run(["trace", <задача>])`
  then: код 1, в выводе id кейса и имя проверки
  test: bin/test-volna-spec.mjs · (TC-261128-traceability-gate.5)
- TC-261128-traceability-gate.6 · from AC-261128-traceability-gate.4 · must · unit
  given: must-кейс со связью на существующий файл с найденным именем, файл не в `frozen`, подтверждения нет
  when: `run(["trace", <задача>])`
  then: код 1, в выводе id кейса и слова «тест после кода»
  test: bin/test-volna-spec.mjs · (TC-261128-traceability-gate.6)
- TC-261128-traceability-gate.15 · from AC-261128-traceability-gate.4 · must · unit
  given: тот же кейс со строкой `after-code: mutation условие инвертировано -> red`; второй такой кейс со строкой `after-code: reason тест на уже существующее поведение`
  when: `run(["trace", <задача>])`
  then: код 0, ошибок нет
  test: bin/test-volna-spec.mjs · (TC-261128-traceability-gate.15)
- TC-261128-traceability-gate.16 · from AC-261128-traceability-gate.4 · must · unit
  given: тот же кейс со строкой `after-code: guess что-то` и кейс со строкой `after-code: reason` без текста
  when: `run(["trace", <задача>])`
  then: код 1, оба кейса названы
  test: bin/test-volna-spec.mjs · (TC-261128-traceability-gate.16)
- TC-261128-traceability-gate.7 · from AC-261128-traceability-gate.5 · must · unit
  given: все must-кейсы связаны с замороженными файлами, имена найдены
  when: `run(["trace", <задача>])`
  then: код 0
  test: bin/test-volna-spec.mjs · (TC-261128-traceability-gate.7)
- TC-261128-traceability-gate.8 · from AC-261128-traceability-gate.5 · must · unit
  given: связанная спецификация плюс should-кейс без теста и must-кейс уровня stand без теста
  when: `run(["trace", <задача>])`
  then: код 2, should-кейс назван в предупреждении, stand-кейс не назван
  test: bin/test-volna-spec.mjs · (TC-261128-traceability-gate.8)
- TC-261128-traceability-gate.9 · from AC-261128-traceability-gate.5 · must · unit
  given: спецификация с критерием без кейса, остальное связано
  when: `run(["trace", <задача>])`
  then: код 1, в выводе критерий без кейса
  test: bin/test-volna-spec.mjs · (TC-261128-traceability-gate.9)
- TC-261128-traceability-gate.10 · from AC-261128-traceability-gate.6 · must · integration
  given: активная задача в песочнице с секцией этапа в логе и спецификацией, у must-кейса которой нет теста
  when: hook `gate.mjs` получает `git commit`
  then: deny, в причине `volna-spec trace` и id кейса
  test: hooks/test-hooks.mjs · (TC-261128-traceability-gate.10)
- TC-261128-traceability-gate.11 · from AC-261128-traceability-gate.6 · must · integration
  given: та же песочница, трассировка зелёная
  when: hook `gate.mjs` получает `git commit`
  then: вывод hook пуст, код 0
  test: hooks/test-hooks.mjs · (TC-261128-traceability-gate.11)
- TC-261128-traceability-gate.12 · from AC-261128-traceability-gate.6 · must · integration
  given: активная задача без файла спецификации, секция этапа в логе есть
  when: hook `gate.mjs` получает `git commit`
  then: вывод hook пуст, код 0
  test: hooks/test-hooks.mjs · (TC-261128-traceability-gate.12)
- TC-261128-traceability-gate.13 · from AC-261128-traceability-gate.7 · must · stand
  given: рабочая копия после правки текстов
  when: чтение `stages/unit-tests.md`, `stages/advocate.md`, `references/` и `STAGES`
  then: unit-tests ведёт трассировку при спецификации и прежний путь без неё, advocate проверяет смысл связи, этапов 13, имена прежние
- TC-261128-traceability-gate.14 · from AC-261128-traceability-gate.8 · must · stand
  given: рабочая копия перед deliver
  when: прогон десяти наборов тестов, `volna-doc lint`, `claude plugin validate .`
  then: везде «ВСЕ ПРОВЕРКИ ПРОЙДЕНЫ», ошибок lint 0, версия 0.1.79 в обоих манифестах, решение в DECISIONS.md

## Проверка постановки

| тема | кейс или причина |
|---|---|
| отказ зависимости | TC-261128-traceability-gate.4; сбой чтения спецификации в hook - тихий выход (правило тишины), как у заморозки |
| повтор | не применимо: trace только читает, повторный прогон даёт тот же ответ |
| пустой вход | TC-261128-traceability-gate.2, TC-261128-traceability-gate.12 |
| объём | не применимо: спецификация задачи - десятки кейсов, тестовые файлы читаются по одному разу |
| конкурентность | не применимо: одна активная задача, файлы читаются без записи |
| перезапуск | не применимо: состояния у trace нет, всё в файле спецификации |
| старые данные | TC-261128-traceability-gate.2, TC-261128-traceability-gate.12 |
| откат | не применимо: trace ничего не пишет; снять отказ гейта - заполнить связь, не откатывать |
| потребители | TC-261128-traceability-gate.10, TC-261128-traceability-gate.13 |

## Разморозка
