---
task: 261128-context-before-implement
red: 2026-11-28 19:26
frozen:
  - "bin/test-volna-cost.mjs 906e0a3a3cc949667c86065b3d96a190e9285707d2088eb5572cbdfbabd9232d"
---

# 261128-context-before-implement - спецификация

Контекст подагента на входе в `implement` измеряемой задачи - в таблице подагентов
`volna-cost` и в `--json`. Код - `bin/volna-cost.mjs`; тест - `bin/test-volna-cost.mjs` (харнес
`check`, журнал и логи сессий в карте в памяти, `run([id, "--json"], deps)`).

Интерфейс, по которому пишутся тесты:

- `agents[]` в `--json` получает поле `beforeImplement`: самый большой контекст (ввод + запись +
  чтение кэша) среди ходов подагента, отнесённых к строкам таблицы секций раньше первой строки, где
  есть секция `implement` (по метке, не по порядку файла); строк раньше неё нет, ходов подагента
  в них нет или секции `implement` в логе нет - `null`;
- секции одной минуты сливаются в одну строку, как и раньше: строка `plan·1 + implement·1` - уже
  строка implement, её ходы в `beforeImplement` не входят;
- поля `start` (ввод первого хода) и `context` (максимум) не меняются;
- текстовая таблица подагентов: колонки `первый ход`, `до implement`, `контекст макс` вместо
  `контекст старт`, `контекст макс`; `null` печатается `-`; строка пояснения под таблицей называет,
  что `до implement` - контекст на входе в первую секцию implement журнала измеряемой задачи.

## Критерии

- AC-261128-context-before-implement.1 · `volna-cost --json` отдаёт у каждого подагента `beforeImplement` - самый большой контекст его ходов в секциях раньше первой секции implement журнала задачи
- AC-261128-context-before-implement.2 · `beforeImplement` - `null`, когда секции implement в логе нет, когда до неё нет строк и когда подагент начал на implement или позже; секция implement одной минуты с предыдущей забирает её ходы
- AC-261128-context-before-implement.3 · текстовая таблица подагентов печатает колонки «первый ход», «до implement», «контекст макс»; `null` - «-»; пояснение под таблицей называет, что значит «до implement»
- AC-261128-context-before-implement.4 · вывод 0.1.77 поправлен: решение 100 (состояние словом в пункте), `docs/COST.md`, запись вики `project/cost-fresh-subagent-starts-small`, пункт 2026-11-27 `.volna/feedback.md` называют контекст до implement по пересчёту логов машины, а не первый ход; несопоставимое - открытым вопросом
- AC-261128-context-before-implement.5 · выпуск: версия 0.1.82 в обоих манифестах, `volna-doc lint` без ошибок, десять наборов тестов зелёные

## Кейсы

- TC-261128-context-before-implement.1 · from AC-261128-context-before-implement.1 · must · unit
  given: лог с секциями intake·1 10:05, analyze·1 10:20, plan·1 10:30, implement·1 10:40, implement·2 10:50; подагент с ходами 10:02 (контекст 27k), 10:15 (90k), 10:25 (120k), 10:28 (110k), 10:35 (150k), 10:45 (200k)
  when: `volna-cost <задача> --json`
  then: у подагента `beforeImplement` = 120k (максимум ходов до конца минуты 10:30), `start` = 27k, `context` = 200k
  test: bin/test-volna-cost.mjs · до implement - самый большой контекст подагента в строках раньше первой implement, первый ход и максимум прежние
- TC-261128-context-before-implement.2 · from AC-261128-context-before-implement.2 · must · unit
  given: тот же лог без секций implement; второй прогон - лог с implement, подагент, чей первый ход на 10:35
  when: `volna-cost <задача> --json`
  then: в первом прогоне `beforeImplement` = `null`, во втором - `null` у подагента, начавшего на implement, и число у подагента, начавшего раньше
  test: bin/test-volna-cost.mjs · нет секции implement в логе - до implement null
  test: bin/test-volna-cost.mjs · подагент, начавший на implement, - до implement null, начавший раньше - число
- TC-261128-context-before-implement.3 · from AC-261128-context-before-implement.2 · must · unit
  given: лог, где plan·1 и implement·1 стоят одной минутой 10:30, перед ними analyze·1 10:20; подагент с ходами 10:15 (90k) и 10:29 (130k)
  when: `volna-cost <задача> --json`
  then: `beforeImplement` = 90k - ход 10:29 лежит в строке `plan·1 + implement·1`
  test: bin/test-volna-cost.mjs · implement одной минутой с plan забирает её ходы - до implement только строки раньше
- TC-261128-context-before-implement.4 · from AC-261128-context-before-implement.2 · should · unit
  given: лог, где первая по метке секция - implement·1 (журнал начат с implement), подагент с ходом до неё
  when: `volna-cost <задача> --json`
  then: `beforeImplement` = `null` - строк раньше implement нет
  test: bin/test-volna-cost.mjs · журнал начат с implement - строк раньше нет, до implement null
- TC-261128-context-before-implement.5 · from AC-261128-context-before-implement.3 · must · unit
  given: два подагента - начавший до implement и начавший на implement
  when: `volna-cost <задача>` без `--json`
  then: заголовок таблицы подагентов содержит «первый ход», «до implement», «контекст макс» и не содержит «контекст старт»; у первого в строке число, у второго «-»; есть строка пояснения со словами «до implement»
  test: bin/test-volna-cost.mjs · текстовый вывод: колонки «первый ход», «до implement», «контекст макс» вместо «контекст старт»
  test: bin/test-volna-cost.mjs · текстовый вывод: до implement - число у начавшего раньше, «-» у начавшего на implement
  test: bin/test-volna-cost.mjs · текстовый вывод: пояснение под таблицей называет «до implement»
- TC-261128-context-before-implement.6 · from AC-261128-context-before-implement.4 · must · stand
  given: правленые `docs/DECISIONS.md` (пункт 100), `docs/COST.md`, `.volna/wiki/project/cost-fresh-subagent-starts-small.md`, `.volna/feedback.md`
  when: чтение и `volna-doc lint`
  then: везде контекст до implement с числами пересчёта и способом замера; «300 тыс. не подтвердился» не осталось; сравнение с форком и заходами, состав контекста и проект без журналов названы неизмеренными; lint без ошибок
- TC-261128-context-before-implement.7 · from AC-261128-context-before-implement.5 · must · stand
  given: рабочее дерево после implement
  when: десять наборов тестов, `volna-doc lint`, чтение манифестов
  then: везде «ВСЕ ПРОВЕРКИ ПРОЙДЕНЫ», версия 0.1.82 в `plugin.json` и `marketplace.json`, ошибок lint нет

## Проверка постановки

| тема | кейс или причина |
|---|---|
| отказ зависимости | не применимо: нет meta.json или каталога логов - прежнее поведение, мера считается по ходам |
| повтор | не применимо: повтор одного `message.id` уже считается один раз прежней проверкой |
| пустой вход | TC-261128-context-before-implement.2, TC-261128-context-before-implement.4 |
| объём | не применимо: мера - один проход по уже отобранным ходам |
| конкурентность | не применимо: параллельная сессия окна видна в списке сессий, мера считается на подагента отдельно |
| перезапуск | не применимо: состояния нет, всё читается из логов при каждом запуске |
| старые данные | TC-261128-context-before-implement.2 - журнал без секций implement (research, задача без кода) |
| откат | не применимо: инструмент только читает |
| потребители | TC-261128-context-before-implement.5 (текст), TC-261128-context-before-implement.1 (`--json`); тексты правил, ссылающиеся на «контекст старт», - TC-261128-context-before-implement.6 |

## Решения

- DR-261128-context-before-implement.1 · что считать контекстом до implement
  context: метка секции закрывает её интервал (секция пишется, когда этап сделан; решение 94); оркестратор мерил до самой метки implement (116.1k), а эта метка ставится после работы implement
  options: А - максимум ходов в строках раньше первой строки implement (вход в implement); Б - максимум ходов до самой метки implement; В - обе колонки
  decision: А - по тому же правилу отнесения, что и таблица секций; Б включает работу implement до её метки и на этом прогоне завышает вход на 11k, на логах машины медиану - со 148k до 178k
  consequences: при слиянии plan и implement одной минутой ходы plan уходят в implement и мера занижена; журнал, начатый с implement, даёт `null`; 116.1k оркестратора в документах не повторяется как вход
  not-again: «мерить до самой метки implement», «печатать обе меры»
- DR-261128-context-before-implement.2 · где искать implement - в журнале измеряемой задачи или в журнале ребёнка подагента
  context: `volna-cost <задача>` знает один журнал; подагент прогона детей - исполнитель ребёнка, его меряют `volna-cost <ребёнок>`; на родителе тот же подагент лежит в секциях родителя
  options: А - журнал измеряемой задачи; Б - искать журнал ребёнка по описанию подагента
  decision: А - описание подагента пишет оркестратор свободным текстом, сопоставление по нему - догадка; мера ребёнка - запуском на ребёнке
  consequences: на родителе колонка «до implement» говорит о секциях родителя; дети, заведённые одной минутой, начинают окно с одного `started`, и исполнители прежних детей попадают в окно следующего со своим числом по его секциям - своя строка ищется по описанию; пересчёт по логам машины сопоставляет исполнителя с ребёнком по метке implement внутри времени его работы - временным скриптом, не инструментом
  not-again: «сопоставлять подагента с ребёнком по описанию»
- settled: колонка «контекст старт» переименована в «первый ход», поле `start` в `--json` не меняется · слово «старт» и породило неверный вывод; JSON читают скрипты
- settled: пересчёт по логам других проектов в репозиторий не попадает, только числа с датой и способом · логи и журналы чужих проектов не публикуются

## Разморозка
