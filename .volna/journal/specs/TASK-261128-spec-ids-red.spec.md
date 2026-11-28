---
task: 261128-spec-ids-red
red: 2026-11-28 18:07
frozen:
  - "bin/test-volna-spec.mjs a38faf96a5fd988014104610da375e60322237a7a060e945732e08bd2c6d2aa2"
  - "hooks/test-hooks.mjs 93bae9f1cf9b293c8dddb0b54e740a05d08ccd941450aa9f95ee3bce4fd13c6b"
---

# 261128-spec-ids-red - спецификация

Спецификация с id и шаг red до implement. CLI: `node bin/volna-spec.mjs <команда> <задача>`,
точка входа для тестов - `run(argv, deps)` из `bin/volna-spec.mjs` (deps: `log`, `err`, `volnaDir`,
`readText(путь) -> строка | null`, `writeText(путь, текст)`, `now() -> Date`). Спецификация задачи -
`<volnaDir>/journal/specs/TASK-<задача>.spec.md`, пути замороженных файлов - от корня репозитория
(каталог над `.volna`), через `/`. Коды возврата: 0 чисто, 1 отказ или ошибки, 2 только
предупреждения, 3 сбой (нет спецификации, нет `.volna`).

## Критерии

- AC-261128-spec-ids-red.1 · `volna-spec check` отказывает (код 1), если у критерия нет ни одного кейса, и называет этот критерий
- AC-261128-spec-ids-red.2 · `volna-spec check` отказывает (код 1) на нарушении структуры: кейс ссылается `from` на несуществующий критерий; у кейса нет given, when или then; приоритет не must|should; уровень не unit|integration|stand; id чужой задачи; id повторяется; критериев нет вовсе
- AC-261128-spec-ids-red.3 · `volna-spec check` на правильной спецификации - код 0; неразобранная тема таблицы «Проверка постановки» - предупреждение и код 2, не отказ
- AC-261128-spec-ids-red.4 · `volna-spec freeze <задача> <файл>...` пишет в frontmatter спецификации метку `red` и строку `<путь> <sha256>` на каждый файл; на спецификации с ошибками и на несуществующем файле отказывает и ничего не пишет; повторная заморозка того же файла обновляет хэш, а не дублирует строку
- AC-261128-spec-ids-red.5 · `volna-spec thaw <задача> <файл> --reason <причина>` без причины или для незамороженного файла отказывает; с причиной убирает файл из `frozen` и дописывает строку `- <метка> · <путь> · <причина>` в раздел «Разморозка»
- AC-261128-spec-ids-red.6 · hook `gate.mjs` отклоняет Write, Edit и MultiEdit замороженного файла активной задачи и называет в причине `volna-spec thaw`; незамороженный файл, задача без спецификации и отсутствие активной задачи - гейт молчит; глушение (`muted`) заморозку не снимает
- AC-261128-spec-ids-red.7 · hook `gate.mjs` отклоняет `git commit`, если замороженный файл изменён после red (хэш разошёлся), и называет файл; хэши совпали - коммит проходит прежние проверки как раньше
- AC-261128-spec-ids-red.8 · тексты флоу: spec пишет файл спецификации и прогоняет `volna-spec check`; implement до первой итерации делает red свежим подагентом той же модели и замораживает тесты; этапов по-прежнему 13, `STAGES` не меняется
- AC-261128-spec-ids-red.9 · файл спецификации коммитится: `.gitignore` репозитория, `/volna:init` и `install.ps1` не игнорируют `.volna/journal/specs/`, журналы и логи по-прежнему игнорируются
- AC-261128-spec-ids-red.10 · выпуск: версия 0.1.78 в `plugin.json` и `marketplace.json`, решение в `docs/DECISIONS.md`, `volna-doc lint` без ошибок, все наборы тестов зелёные

## Кейсы

- TC-261128-spec-ids-red.1 · from AC-261128-spec-ids-red.1 · must · unit
  given: спецификация с критериями AC.1 и AC.2, кейс есть только у AC.1
  when: `run(["check", <задача>])`
  then: код 1, в выводе ошибок есть id AC.2 и слова «нет кейса»
- TC-261128-spec-ids-red.2 · from AC-261128-spec-ids-red.2 · must · unit
  given: кейс с `from` на AC, которого в спецификации нет
  when: `run(["check", <задача>])`
  then: код 1, в выводе есть id кейса и несуществующего критерия
- TC-261128-spec-ids-red.3 · from AC-261128-spec-ids-red.2 · must · unit
  given: кейс без строки then
  when: `run(["check", <задача>])`
  then: код 1, в выводе есть id кейса и слово then
- TC-261128-spec-ids-red.4 · from AC-261128-spec-ids-red.2 · must · unit
  given: кейс с приоритетом `may` и кейс с уровнем `e2e`
  when: `run(["check", <задача>])`
  then: код 1, оба кейса названы в выводе
- TC-261128-spec-ids-red.5 · from AC-261128-spec-ids-red.2 · must · unit
  given: два критерия с одинаковым id; отдельно - критерий с id другой задачи
  when: `run(["check", <задача>])`
  then: код 1, повтор и чужой id названы
- TC-261128-spec-ids-red.6 · from AC-261128-spec-ids-red.2 · must · unit
  given: спецификация без единого критерия
  when: `run(["check", <задача>])`
  then: код 1, вывод говорит, что критериев нет
- TC-261128-spec-ids-red.7 · from AC-261128-spec-ids-red.3 · must · unit
  given: правильная спецификация с полной таблицей «Проверка постановки» (девять тем)
  when: `run(["check", <задача>])`
  then: код 0
- TC-261128-spec-ids-red.8 · from AC-261128-spec-ids-red.3 · must · unit
  given: правильная спецификация, в таблице «Проверка постановки» нет темы «откат»
  when: `run(["check", <задача>])`
  then: код 2, в выводе есть слово «откат»
- TC-261128-spec-ids-red.9 · from AC-261128-spec-ids-red.3 · should · unit
  given: в `volnaDir` нет файла спецификации задачи
  when: `run(["check", <задача>])`
  then: код 3, путь спецификации назван
- TC-261128-spec-ids-red.10 · from AC-261128-spec-ids-red.4 · must · unit
  given: правильная спецификация с пустым `red`, файл `bin/test-x.mjs` существует
  when: `run(["freeze", <задача>, "bin/test-x.mjs"])` с `now()` = 2026-11-28 18:30
  then: код 0; записанная спецификация содержит `red: 2026-11-28 18:30` и строку `bin/test-x.mjs <sha256 содержимого>`
- TC-261128-spec-ids-red.11 · from AC-261128-spec-ids-red.4 · must · unit
  given: спецификация с критерием без кейса
  when: `run(["freeze", <задача>, "bin/test-x.mjs"])`
  then: код 1, `writeText` не вызывался
- TC-261128-spec-ids-red.12 · from AC-261128-spec-ids-red.4 · must · unit
  given: файл `bin/nope.mjs` не существует
  when: `run(["freeze", <задача>, "bin/nope.mjs"])`
  then: код 1, `writeText` не вызывался
- TC-261128-spec-ids-red.13 · from AC-261128-spec-ids-red.4 · must · unit
  given: файл уже заморожен, затем его содержимое изменилось
  when: второй `run(["freeze", <задача>, "bin/test-x.mjs"])`
  then: код 0; строка файла в `frozen` одна, хэш - нового содержимого, метка `red` - прежняя
- TC-261128-spec-ids-red.14 · from AC-261128-spec-ids-red.5 · must · unit
  given: файл заморожен
  when: `run(["thaw", <задача>, "bin/test-x.mjs"])` без `--reason`
  then: код 1, файл остаётся в `frozen`
- TC-261128-spec-ids-red.15 · from AC-261128-spec-ids-red.5 · must · unit
  given: файл заморожен
  when: `run(["thaw", <задача>, "bin/test-x.mjs", "--reason", "ожидание в тесте неверно"])`
  then: код 0; строки файла в `frozen` нет; в разделе «Разморозка» строка с путём и причиной
- TC-261128-spec-ids-red.16 · from AC-261128-spec-ids-red.5 · should · unit
  given: файл не заморожен
  when: `run(["thaw", <задача>, "bin/other.mjs", "--reason", "x"])`
  then: код 1
- TC-261128-spec-ids-red.17 · from AC-261128-spec-ids-red.6 · must · integration
  given: активная задача, спецификация с замороженным `tests/a.test.mjs`
  when: hook `gate.mjs`, PreToolUse, `tool_name` Edit (и отдельно Write, MultiEdit), `file_path` - абсолютный путь этого файла
  then: `permissionDecision: deny`, в причине есть `volna-spec thaw`
- TC-261128-spec-ids-red.18 · from AC-261128-spec-ids-red.6 · must · integration
  given: та же задача
  when: Edit файла, которого нет в `frozen`; отдельно - Edit при задаче без файла спецификации
  then: вывод hook пуст
- TC-261128-spec-ids-red.19 · from AC-261128-spec-ids-red.6 · must · integration
  given: активная задача заглушена (`muted: true`), файл заморожен
  when: Edit замороженного файла
  then: `permissionDecision: deny`
- TC-261128-spec-ids-red.20 · from AC-261128-spec-ids-red.7 · must · integration
  given: этап с записью в логе (коммит прошёл бы), замороженный файл изменён после заморозки
  when: hook `gate.mjs`, Bash `git commit -m x`
  then: `permissionDecision: deny`, в причине путь изменённого файла
- TC-261128-spec-ids-red.21 · from AC-261128-spec-ids-red.7 · must · integration
  given: этап с записью в логе, замороженный файл не менялся
  when: Bash `git commit -m x`
  then: вывод hook пуст
- TC-261128-spec-ids-red.22 · from AC-261128-spec-ids-red.8 · should · stand
  given: рабочая копия после правки
  when: прочитать `stages/spec.md`, `stages/implement.md` и справку red; `STAGES` в `hooks/lib/volna-state.mjs`
  then: spec называет файл и `volna-spec check`, implement - шаг red до первой итерации свежим подагентом той же модели; `STAGES` - 13 этапов, как было
- TC-261128-spec-ids-red.23 · from AC-261128-spec-ids-red.9 · should · integration
  given: рабочая копия после правки
  when: `git check-ignore -q .volna/journal/specs/TASK-x.spec.md` и `git check-ignore -q .volna/journal/TASK-x.md`
  then: первый - не игнорируется (код 1), второй - игнорируется (код 0)
- TC-261128-spec-ids-red.24 · from AC-261128-spec-ids-red.10 · should · integration
  given: рабочая копия после правки
  when: `node bin/volna-doc.mjs lint` и все наборы тестов из `.volna/project.md`
  then: линт без ошибок, каждый набор кончается строкой «ВСЕ ПРОВЕРКИ ПРОЙДЕНЫ»

## Проверка постановки

| тема | кейс или причина |
|---|---|
| отказ зависимости | TC-261128-spec-ids-red.9 (нет спецификации), TC-261128-spec-ids-red.18 (гейт без спецификации) |
| повтор | TC-261128-spec-ids-red.13 |
| пустой вход | TC-261128-spec-ids-red.6 |
| объём | не применимо: спецификация - десятки строк, разбор линейный |
| конкурентность | не применимо: активная задача одна, спецификацию пишет один контекст |
| перезапуск | не применимо в тестах: hooks подхватываются перезапуском сессии, проверка - прямым прогоном |
| старые данные | TC-261128-spec-ids-red.23 (старое правило .gitignore), TC-261128-spec-ids-red.18 (задача без спецификации) |
| откат | TC-261128-spec-ids-red.15 (разморозка с причиной) |
| потребители | TC-261128-spec-ids-red.21 (прежний гейт на commit не сломан) |

## Разморозка
