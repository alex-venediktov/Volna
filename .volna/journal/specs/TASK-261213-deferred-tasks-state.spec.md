---
task: 261213-deferred-tasks-state
red:
frozen:
---

# 261213-deferred-tasks-state - спецификация

Задача, заведённая по просьбе человека во время другой работы, получает свой журнал-заготовку со
статусом `новая` и переживает закрытие той работы и `/clear`; `/volna:task` без аргумента её
предлагает. В `open[]` остаются только вопросы.

## Критерии

- AC-261213-deferred-tasks-state.1 · `volna-task add` без родителя (`--slug`, `--title`, `--goal`, необязательный `--from <задача>`) заводит журнал-заготовку со статусом `новая`, без `parent`, с постановкой в «цели»; `state.json` и активная задача не меняются, журнал задачи `--from` не меняется
- AC-261213-deferred-tasks-state.2 · заготовку видят `volna-task list` и начало сессии: она незакрыта по `openTasks`
- AC-261213-deferred-tasks-state.3 · `volna-task start <заготовка>` при пустой активной задаче снимает статус `новая` и делает её активной; при другой активной задаче отказывает, ничего не записав; закрытую или снятую не начинает
- AC-261213-deferred-tasks-state.4 · `/volna:task` без аргумента и без активной задачи показывает незакрытые задачи (`volna-task list`) и предлагает взять отложенную вариантами; взятая идёт `intake` по шагу заготовки: журнал не пересоздаётся, «цель» - в `вход:` дословно
- AC-261213-deferred-tasks-state.5 · правила журнала говорят: `open[]` - только вопросы и ожидание внешних данных; работа вне предмета задачи и просьба человека «заведи задачу» по ходу другой - `volna-task add` без родителя, активная задача не переключается; `close` ветки Г кладёт в `open[]` вопросы, а отдельную работу предлагает завести заготовкой
- AC-261213-deferred-tasks-state.6 · решение записано пунктом `docs/DECISIONS.md`, версия поднята в обоих манифестах

## Кейсы

- TC-261213-deferred-tasks-state.1 · from AC-261213-deferred-tasks-state.1 · must · unit
  given: активна задача 260929-root
  when: volna-task add --slug later-fix --title t --goal g --from 260929-root
  then: код 0; журнал <дата>-later-fix со статусом «новая», пустым parent, «цель» = g, строка о задаче-источнике в «сделано»; state.json и журнал корня не записаны
  test: bin/test-volna-task.mjs · add без родителя заводит заготовку
  after-code: mutation --from не передан в журнал заготовки -> red
- TC-261213-deferred-tasks-state.2 · from AC-261213-deferred-tasks-state.1 · must · unit
  given: --from называет задачу без журнала
  when: volna-task add --slug x --title t --goal g --from nope
  then: код 1, ничего не записано
  test: bin/test-volna-task.mjs · add без родителя: --from без журнала
  after-code: mutation проверка журнала задачи-источника выключена -> red
- TC-261213-deferred-tasks-state.3 · from AC-261213-deferred-tasks-state.2 · must · unit
  given: заведённая заготовка
  when: volna-task list
  then: строка заготовки со статусом «новая»
  test: bin/test-volna-task.mjs · list показывает заготовку
  after-code: mutation заготовка заводится с пустым статусом -> red
- TC-261213-deferred-tasks-state.4 · from AC-261213-deferred-tasks-state.3 · must · unit
  given: заготовка, активной задачи нет
  when: volna-task start <заготовка>
  then: код 0; статус пуст, state.active = заготовка
  test: bin/test-volna-task.mjs · start заготовки при пустой активной
  after-code: mutation start без родителя не пишет state.json -> red
- TC-261213-deferred-tasks-state.5 · from AC-261213-deferred-tasks-state.3 · must · unit
  given: заготовка, активна другая задача
  when: volna-task start <заготовка>
  then: код 1, ничего не записано
  test: bin/test-volna-task.mjs · start заготовки при другой активной
  after-code: mutation проверка чужой активной задачи выключена -> red
- TC-261213-deferred-tasks-state.6 · from AC-261213-deferred-tasks-state.3 · should · unit
  given: задача без родителя со статусом «закрыта»
  when: volna-task start <задача>
  then: код 1, ничего не записано
  test: bin/test-volna-task.mjs · start закрытой задачи без родителя
- TC-261213-deferred-tasks-state.7 · from AC-261213-deferred-tasks-state.4, AC-261213-deferred-tasks-state.5 · should · stand
  given: тексты commands/task.md, stages/intake.md, stages/close.md, volna-journal/SKILL.md, references/state.md
  when: чтение глазами на advocate
  then: путь «пусто без активной -> list -> вариант -> start -> intake заготовки» описан; правило open[] и «заведи по ходу» одинаковы во всех местах
- TC-261213-deferred-tasks-state.8 · from AC-261213-deferred-tasks-state.6 · must · stand
  given: рабочее дерево перед deliver
  when: git diff по docs/DECISIONS.md и манифестам
  then: новый пункт решения и одинаковая новая версия в plugin.json и marketplace.json

## Проверка постановки

| тема | кейс или причина |
|---|---|
| отказ зависимости | TC-261213-deferred-tasks-state.2 - задача-источник без журнала |
| повтор | не применимо: повторный add с тем же slug - прежний отказ «id занят», проверка уже есть |
| пустой вход | не применимо: пустые slug, title, goal - прежние отказы add |
| объём | не применимо: заготовки читаются тем же openTasks, что и дети |
| конкурентность | TC-261213-deferred-tasks-state.5 - start при другой активной |
| перезапуск | TC-261213-deferred-tasks-state.4 - заготовка берётся после /clear по журналу |
| старые данные | не применимо: прежние пункты open[] в закрытых журналах не переносятся - допущение в журнале |
| откат | TC-261213-deferred-tasks-state.6 - закрытую не начать |
| потребители | TC-261213-deferred-tasks-state.3, TC-261213-deferred-tasks-state.7 - list, начало сессии, /volna:task |

## Решения

- DR-261213-deferred-tasks-state.1 · где живёт задача, заведённая по ходу чужой работы
  context: пункт open[] закрытого журнала никто не читает; state.json - закрытый список ключей, лишний ключ выключает сопровождение; незакрытые журналы уже показывают начало сессии и volna-task list
  options: А - ключ deferred в state.json; Б - журнал-заготовка со статусом новая; В - заготовка плюс очередь id в state.json
  decision: Б (выбор человека) - постановка лежит дословно в журнале, видимость уже есть в начале сессии и в list, state.json не растёт
  consequences: volna-task add и start работают без родителя; /volna:task без аргумента предлагает незакрытые журналы
  not-again: не предлагать хранить отложенные задачи в state.json
- settled: связь с задачей-источником - строкой в «сделано», а не новым полем frontmatter · поле никто бы не читал, а parent занят деревом

## Разморозка
