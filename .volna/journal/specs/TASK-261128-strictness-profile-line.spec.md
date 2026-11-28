---
task: 261128-strictness-profile-line
red: 2026-11-28 20:13
frozen:
  - "hooks/test-hooks.mjs 047e9c6b2664ed3a30cee0e892f4e9a886587c234b87cf3ef22a3780aa4b837c"
  - "bin/test-volna-spec.mjs 741161dd0501d21a2038c663483e7c5edd60c6deab177ed9626e7b8a5d71d4e6"
---

# 261128-strictness-profile-line - спецификация

Строка профиля `разработка: свободная | tests-first | spec+tests-first` в секции `## Профиль`
`.volna/project.md` и понижение строгости отдельной задачи ключом `strictness:` во frontmatter
журнала с причиной строкой `**строгость:** <уровень> - <причина>` в логе. Уровень вычисляет
`strictnessOf(profile, fm)` из `hooks/lib/volna-state.mjs` (profile - результат `readProfile`, fm -
frontmatter журнала): ответ `{ level, from }`, `level` - одно из `STRICTNESS_LEVELS` или `null`,
`from` - `task` | `profile` | `placeholder` | `unknown` | `absent`. Гейт - `hooks/gate.mjs` на
`git commit` активной задачи (проверки - `hooks/test-hooks.mjs`, запуск hook с подставным `.volna`).
Урезанная спецификация уровня tests-first - `volna-spec init <задача> --tests-first`, проверка -
`run(argv, deps)` из `bin/volna-spec.mjs` (проверки - `bin/test-volna-spec.mjs`). Спецификация
уже есть - механика red, заморозки и трассировки прежняя, по файлу.

## Критерии

- AC-261128-strictness-profile-line.1 · `strictnessOf` отдаёт уровень и его источник: ключ `strictness` журнала с допустимым значением - `from: task`; иначе строка `разработка` профиля с допустимым значением - `from: profile`; плейсхолдер - `level: null, from: placeholder`; неизвестное значение - `level: null, from: unknown`; строки или секции нет - `level: null, from: absent`; регистр значения не важен
- AC-261128-strictness-profile-line.2 · гейт отклоняет `git commit` активной задачи типа task или bug на этапе `plan` и дальше, если уровень `tests-first` или `spec+tests-first` (из профиля или из журнала), а файла спецификации нет; причина называет уровень, его источник, `volna-spec init` и понижение через `strictness:` с причиной
- AC-261128-strictness-profile-line.3 · проект без строки не тяжелеет: гейт по отсутствию спецификации молчит, когда строки нет, секции или `project.md` нет, стоит плейсхолдер или неизвестное значение, уровень `свободная`, тип задачи research или story, этап раньше `plan`; спецификация есть - работают прежние проверки трассировки
- AC-261128-strictness-profile-line.4 · понижение требует причины: ключ `strictness` журнала ниже уровня профиля (строки нет, плейсхолдер или неизвестное значение считаются `spec+tests-first`), а в логе нет строки `**строгость:**` - гейт отклоняет commit и называет строку; строка есть - понижение проходит; повышение причины не требует
- AC-261128-strictness-profile-line.5 · уровень tests-first: `volna-spec init <задача> --tests-first` пишет заготовку с `strictness: tests-first` во frontmatter, разделами «Критерии», «Кейсы», «Разморозка», без «Проверки постановки» и «Решений»; `check` такой спецификации не даёт S101; без `strictness: tests-first` S101 как раньше; `init` без флага пишет прежнюю заготовку
- AC-261128-strictness-profile-line.6 · тексты: шаблон профиля - строка `разработка` с плейсхолдером, строки таблицы и смысл отсутствия; `/volna:init` спрашивает её; `/volna:doctor` называет уровень в строке профиля, плейсхолдер и неизвестное значение - красным; `intake` - чтение строки, понижение с ключом и причиной, строка в карточке; `spec` - что пишется по уровню; `SKILL.md` - строка в таблице профиля; подробности - новый `references/strictness.md` с бюджетом; этапов 13, `STAGES` не меняется
- AC-261128-strictness-profile-line.7 · выпуск: версия 0.1.84 в `plugin.json` и `marketplace.json`, решение в `docs/DECISIONS.md`, `volna-doc lint` без ошибок, все десять наборов тестов зелёные

## Кейсы

- TC-261128-strictness-profile-line.1 · from AC-261128-strictness-profile-line.1 · must · unit
  given: профиль `{ "разработка": "spec+tests-first" }`, frontmatter без `strictness`
  when: `strictnessOf(profile, fm)`
  then: `{ level: "spec+tests-first", from: "profile" }`
  test: hooks/test-hooks.mjs · строгость: строка профиля spec+tests-first без ключа журнала - уровень из профиля
- TC-261128-strictness-profile-line.2 · from AC-261128-strictness-profile-line.1 · must · unit
  given: профиль `{ "разработка": "spec+tests-first" }`, frontmatter `strictness: свободная`
  when: `strictnessOf(profile, fm)`
  then: `{ level: "свободная", from: "task" }`
  test: hooks/test-hooks.mjs · строгость: ключ strictness журнала важнее профиля - уровень из задачи
- TC-261128-strictness-profile-line.3 · from AC-261128-strictness-profile-line.1 · must · unit
  given: три профиля - `{ "разработка": "<свободная|tests-first|spec+tests-first>" }`, `{ "разработка": "tdd" }`, `{}`; frontmatter без `strictness`
  when: `strictnessOf(profile, fm)` для каждого
  then: `level: null` и `from` соответственно `placeholder`, `unknown`, `absent`
  test: hooks/test-hooks.mjs · строгость: плейсхолдер строки - level null, from placeholder
  test: hooks/test-hooks.mjs · строгость: неизвестное значение строки - level null, from unknown
  test: hooks/test-hooks.mjs · строгость: строки нет - level null, from absent
- TC-261128-strictness-profile-line.4 · from AC-261128-strictness-profile-line.1 · should · unit
  given: `project.md` со строкой `- разработка: Tests-First` в секции «Профиль»; frontmatter `strictness: lite`
  when: `strictnessOf(readProfile(volnaDir), fm)`
  then: `{ level: "tests-first", from: "profile" }` - регистр не мешает, неизвестный ключ журнала не берётся
  test: hooks/test-hooks.mjs · строгость: регистр строки профиля не мешает, неизвестный ключ журнала не берётся
- TC-261128-strictness-profile-line.5 · from AC-261128-strictness-profile-line.2 · must · integration
  given: профиль `разработка: spec+tests-first`, активная задача типа bug на `implement` с записью этапа в логе, файла спецификации нет
  when: hook `gate.mjs` на `git commit -m x`
  then: `deny`, в причине `spec+tests-first`, `volna-spec init` и `strictness`
  test: hooks/test-hooks.mjs · строгость: профиль spec+tests-first, задача bug без спецификации - commit deny
  test: hooks/test-hooks.mjs · строгость: отказ называет уровень, volna-spec init и понижение через strictness
- TC-261128-strictness-profile-line.6 · from AC-261128-strictness-profile-line.2 · must · integration
  given: профиль `разработка: tests-first`, задача типа task на `implement`, спецификации нет
  when: hook `gate.mjs` на `git commit -m x`
  then: `deny`, в причине `tests-first`
  test: hooks/test-hooks.mjs · строгость: профиль tests-first, задача task без спецификации - commit deny с уровнем в причине
- TC-261128-strictness-profile-line.7 · from AC-261128-strictness-profile-line.3 · must · integration
  given: задача типа bug на `implement` без спецификации; по очереди - профиль без строки `разработка`, нет `project.md`, `разработка: <свободная|tests-first|spec+tests-first>`, `разработка: tdd`, `разработка: свободная`
  when: hook `gate.mjs` на `git commit -m x` в каждом варианте
  then: гейт молчит - вывод пуст, код 0
  test: hooks/test-hooks.mjs · задача bug без спецификации - гейт молчит
- TC-261128-strictness-profile-line.8 · from AC-261128-strictness-profile-line.3 · must · integration
  given: профиль `разработка: spec+tests-first`, спецификации нет; по очереди - тип research на `implement`, тип story на `implement`, тип bug на `analyze` с записью `analyze` в логе
  when: hook `gate.mjs` на `git commit -m x`
  then: гейт молчит
  test: hooks/test-hooks.mjs · на implement без спецификации - гейт молчит
  test: hooks/test-hooks.mjs · задача bug на analyze без спецификации - гейт молчит
- TC-261128-strictness-profile-line.9 · from AC-261128-strictness-profile-line.3 · must · integration
  given: профиль `разработка: spec+tests-first`, задача bug на `implement`, спецификация с must-кейсом и зелёной трассировкой
  when: hook `gate.mjs` на `git commit -m x`
  then: гейт молчит
  test: hooks/test-hooks.mjs · строгость: профиль spec+tests-first, спецификация с зелёной трассировкой - гейт молчит
- TC-261128-strictness-profile-line.10 · from AC-261128-strictness-profile-line.4 · must · integration
  given: профиль `разработка: spec+tests-first`, журнал задачи bug на `implement` с `strictness: свободная`, спецификации нет; в логе нет строки `**строгость:**`
  when: hook `gate.mjs` на `git commit -m x`
  then: `deny`, в причине `**строгость:**`
  test: hooks/test-hooks.mjs · строгость: понижение до свободная без строки причины - commit deny с названием строки
- TC-261128-strictness-profile-line.11 · from AC-261128-strictness-profile-line.4 · must · integration
  given: то же, в логе строка `**строгость:** свободная - правка одной строки текста`
  when: hook `gate.mjs` на `git commit -m x`
  then: гейт молчит
  test: hooks/test-hooks.mjs · строгость: понижение до свободная со строкой причины в логе - гейт молчит
- TC-261128-strictness-profile-line.12 · from AC-261128-strictness-profile-line.4 · should · integration
  given: профиль без строки `разработка`, журнал с `strictness: свободная`, в логе нет строки `**строгость:**`
  when: hook `gate.mjs` на `git commit -m x`
  then: `deny`, в причине `**строгость:**` - понижение от прежнего уровня тоже с причиной
  test: hooks/test-hooks.mjs · строгость: профиль без строки, понижение до свободная без причины - commit deny с названием строки
- TC-261128-strictness-profile-line.13 · from AC-261128-strictness-profile-line.4 · should · integration
  given: профиль `разработка: свободная`, журнал с `strictness: spec+tests-first`, строки `**строгость:**` нет, спецификации нет
  when: hook `gate.mjs` на `git commit -m x`
  then: `deny` за отсутствие спецификации (источник - журнал), о причине понижения в отказе ни слова
  test: hooks/test-hooks.mjs · строгость: повышение ключом журнала без спецификации - commit deny за спецификацию
- TC-261128-strictness-profile-line.14 · from AC-261128-strictness-profile-line.5 · must · unit
  given: спецификации задачи нет
  when: `run(["init", <задача>, "--tests-first"])`
  then: код 0; записанный текст содержит `strictness: tests-first`, `## Критерии`, `## Кейсы`, `## Разморозка` и не содержит `## Проверка постановки` и `## Решения`
  test: bin/test-volna-spec.mjs · строгость: init --tests-first пишет strictness: tests-first, критерии, кейсы и разморозку без таблицы тем и решений
- TC-261128-strictness-profile-line.15 · from AC-261128-strictness-profile-line.5 · must · unit
  given: правильная спецификация с критерием и кейсом без таблицы тем, во frontmatter `strictness: tests-first`
  when: `run(["check", <задача>])`
  then: код 0, в выводе нет S101
  test: bin/test-volna-spec.mjs · строгость: check спецификации strictness: tests-first без таблицы тем - код 0, S101 нет
- TC-261128-strictness-profile-line.16 · from AC-261128-strictness-profile-line.5 · must · unit
  given: та же спецификация без строки `strictness: tests-first`
  when: `run(["check", <задача>])`
  then: код 2, в выводе S101
  test: bin/test-volna-spec.mjs · строгость: та же спецификация без strictness: tests-first - код 2 и S101 как раньше
- TC-261128-strictness-profile-line.17 · from AC-261128-strictness-profile-line.5 · must · unit
  given: спецификации задачи нет
  when: `run(["init", <задача>])`
  then: код 0; записанный текст содержит `## Проверка постановки` и не содержит `strictness:`
  test: bin/test-volna-spec.mjs · строгость: init без флага пишет прежнюю заготовку с таблицей тем и без strictness:
- TC-261128-strictness-profile-line.18 · from AC-261128-strictness-profile-line.6 · must · stand
  given: рабочая копия после implement
  when: чтение шаблона профиля, `commands/init.md`, `commands/doctor.md`, `stages/intake.md`, `stages/spec.md`, `SKILL.md`, `references/strictness.md`, `.volna/doc-budgets.json`, `STAGES`
  then: в каждом есть то, что называет AC-.6; `STAGES` - 13 этапов
- TC-261128-strictness-profile-line.19 · from AC-261128-strictness-profile-line.7 · must · stand
  given: рабочая копия после implement
  when: десять наборов тестов, `volna-doc lint`, чтение манифестов и `docs/DECISIONS.md`
  then: все наборы «ВСЕ ПРОВЕРКИ ПРОЙДЕНЫ», ошибок lint 0, версия 0.1.84 в обоих манифестах, решение записано
- TC-261128-strictness-profile-line.20 · from AC-261128-strictness-profile-line.4 · should · integration
  given: профиль `разработка: spec+tests-first`, журнал задачи story на `intake` с `strictness: свободная`, строки `**строгость:**` в логе нет
  when: hook `gate.mjs` на `git commit -m x`
  then: гейт молчит - story спецификации не требует, понижать ей нечего
  test: hooks/test-hooks.mjs · строгость: story с понижением без причины на intake - гейт молчит
  after-code: mutation убран фильтр типа task|bug в начале strictnessDenial (hooks/gate.mjs) -> red
- TC-261128-strictness-profile-line.21 · from AC-261128-strictness-profile-line.4 · should · integration
  given: профиль `разработка: spec+tests-first`, задача bug на `implement` с `strictness: свободная`, спецификации нет; в логе по очереди - `**Строгость:** свободная - правка текста` и `**строгость:** tests-first - правка текста`
  when: hook `gate.mjs` на `git commit -m x`
  then: с первой строкой гейт молчит (регистр не важен), со второй - `deny`: уровень в строке причины не тот
  test: hooks/test-hooks.mjs · строгость: строка причины с заглавной буквы засчитана
  test: hooks/test-hooks.mjs · строгость: строка причины с другим уровнем не засчитана - commit deny
  after-code: mutation у регулярки причины снят флаг i -> red; из регулярки убран уровень -> red
- TC-261128-strictness-profile-line.22 · from AC-261128-strictness-profile-line.2 · should · integration
  given: профиль `разработка: tests-first`, журнал с `type: Bug` на `implement`, спецификации нет
  when: hook `gate.mjs` на `git commit -m x`
  then: `deny` - регистр типа не важен
  test: hooks/test-hooks.mjs · строгость: тип Bug с заглавной, tests-first без спецификации - commit deny
  after-code: mutation тип без toLowerCase в strictnessDenial -> red
- TC-261128-strictness-profile-line.23 · from AC-261128-strictness-profile-line.5 · should · unit
  given: спецификаций нет
  when: `run(["init", "--tests-first", <задача>])`, `run(["init", <задача>, "--tests-first=true"])`, `run(["init", <задача>, "--tests-first", "--doc", "d.md"])`
  then: первые два - код 0 и `strictness: tests-first` в файле задачи `<задача>`; третий - код 1, файл не записан
  test: bin/test-volna-spec.mjs · строгость: init --tests-first перед id и --tests-first=true пишут урезанную спецификацию задачи, вместе с --doc - отказ без записи
  after-code: mutation снят отказ --tests-first с --doc (bin/volna-spec.mjs) -> red; значение флага возвращается в начало позиционных (unshift) -> red

## Проверка постановки

| тема | кейс или причина |
|---|---|
| отказ зависимости | TC-261128-strictness-profile-line.7 (нет `project.md` - гейт молчит) |
| повтор | не применимо: hook без состояния, повторный commit проверяется заново тем же правилом |
| пустой вход | TC-261128-strictness-profile-line.3 (секции нет - absent); пустое значение `разработка:` `readSection` не заносит - тот же absent |
| объём | не применимо: читаются `project.md`, журнал и лог активной задачи, как и раньше |
| конкурентность | не применимо: одна активная задача, hook читает файлы на каждый вызов |
| перезапуск | не применимо: состояния между вызовами нет |
| старые данные | TC-261128-strictness-profile-line.7, TC-261128-strictness-profile-line.9, TC-261128-strictness-profile-line.17 (проект без строки, журнал без ключа, прежняя заготовка) |
| откат | TC-261128-strictness-profile-line.7 (строку убрали - поведение как без неё) |
| потребители | TC-261128-strictness-profile-line.18 (intake, spec, init, doctor, шаблон, SKILL.md) |

## Решения

- DR-261128-strictness-profile-line.1 · название строки и значения
  context: строки профиля - русские существительные о том, из чего проект состоит (репозитории, трекер, доставка, закрытие, эталон); значения, где это термины, латиницей (`commit+push`, `delphi`); постановка предлагает «разработка: свободная | tests-first | spec+tests-first»
  options: А - `разработка: свободная | tests-first | spec+tests-first`, как в постановке; Б - `строгость: низкая | средняя | высокая`; В - два значения без tests-first
  decision: А - ключ в ряду остальных строк профиля, значения называют, что делается (тесты до кода, спецификация и тесты до кода), а не степень; Б требует расшифровки при каждом чтении; В теряет уровень «TDD без спецификации», который постановка называет отдельно
  consequences: значение `spec+tests-first` длинное; ключ журнала другой (`strictness`), потому что frontmatter журнала разбирает только ASCII-ключи
  not-again: переименование строки или значений, русский ключ во frontmatter журнала
- DR-261128-strictness-profile-line.2 · что значит отсутствие строки и значение по умолчанию
  context: строгость сейчас - наличие файла спецификации, текст spec.md велит писать его задаче с кодом; соглашение профиля - строки нет = проект работает как работал, плейсхолдер = спросить, секции нет = всё на месте; проект без строки не должен молча потяжелеть
  options: А - строки нет = как сейчас: по тексту spec+tests-first, механика по файлу, гейт файла не требует; Б - строки нет = свободная: существующие проекты молча возвращаются к тестам после кода; В - строки нет = spec+tests-first с гейтом, требующим файл: существующие проекты молча тяжелеют
  decision: А - единственный вариант, при котором проект без строки не меняет поведения ни в одну сторону, как требует соглашение профиля; Б снимает защиту по догадке (запись flow-profile-placeholder), В добавляет отказы без слова человека. В шаблоне - плейсхолдер, `/volna:init` спрашивает, первым вариантом `spec+tests-first`
  consequences: гейт по отсутствию спецификации работает только у проекта, назвавшего уровень явно; у проекта без строки пропуск спецификации по-прежнему держится текстом, а не hook'ом
  not-again: «по умолчанию должна быть свободная» и «по умолчанию гейт должен требовать спецификацию»
- DR-261128-strictness-profile-line.3 · где живёт понижение задачи и как проверяется причина
  context: `state.json` - закрытый список ключей; спецификации у свободной задачи нет; причина «в журнале» без проверки не отличается от молчаливого пропуска
  options: А - ключ `strictness` во frontmatter журнала и строка `**строгость:**` в логе, гейт проверяет строку при понижении; Б - только строка в логе, без ключа; В - ключ без проверки причины
  decision: А - ключ читают гейт и doctor без разбора прозы, строку причины гейт находит подстрокой, понижение без причины не проходит commit
  consequences: понижение, записанное после коммита, гейт не увидит - коммит раньше понижения прошёл по уровню профиля; проверяется наличие строки, а не качество причины (его смотрит адвокат)
  not-again: требование проверять смысл причины скриптом
- DR-261128-strictness-profile-line.4 · что такое tests-first механически
  context: метка red и хэши заморозки живут во frontmatter спецификации, trace читает её же; таблица тем без строк даёт 9 предупреждений S101
  options: А - урезанная спецификация (критерии и кейсы) с `strictness: tests-first` во frontmatter, S101 у неё не считается; Б - отдельный файл со списком тестов; В - tests-first без файла, заморозка только текстом
  decision: А - один формат и одна механика red, заморозки и трассировки; Б заводит второй формат, В снимает гейт заморозки
  consequences: tests-first тоже пишет файл спецификации, но без таблицы тем и записи решения; уровень спецификации и уровень журнала - два места, расхождение ловит адвокат
  not-again: «tests-first не должен писать файл»
- settled: требование спецификации - только у типов task и bug · story и research по spec.md кода не оставляют или держат критерии в журнале
- settled: требование - с этапа `plan` · spec.md: `check` без ошибок до `plan`, раньше файла может не быть законно
- settled: неизвестное значение строки гейт читает как отсутствие строки, doctor - красной строкой · защиту по догадке не добавляют и не снимают

## Разморозка
- 2026-11-28 20:19 · hooks/test-hooks.mjs · находки ревью со стороны: should-кейсы TC-.20-.22 (Q1, Q2, Q4)
- 2026-11-28 20:19 · bin/test-volna-spec.mjs · находки ревью со стороны: should-кейс TC-.23 (Q5, Q10)
