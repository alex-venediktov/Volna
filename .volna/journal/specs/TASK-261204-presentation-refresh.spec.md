---
task: 261204-presentation-refresh
doc: Volna_Presentation.html
red:
frozen:
---

# 261204-presentation-refresh - спецификация

## Критерии

- AC-261204-presentation-refresh.1 · презентация описывает флоу версии 0.1.86: дети задачи вместо частей, строгость разработки и спецификация, проверка решения на spec, plan и advocate, общий CLI трекера с тремя трекерами, приём по ссылке; убранные в 0.1.85 команды не упоминаются
- AC-261204-presentation-refresh.2 · ни один слайд не посвящён одному проекту: цифры одного проекта не стоят итоговыми, порт по эталону - одна карточка среди примеров профиля
- AC-261204-presentation-refresh.3 · презентация показывает общую статистику использования по всем репозиториям с `.volna`, источник - `docs/research/usage-stats.md`, проекты обезличены
- AC-261204-presentation-refresh.4 · печать в PDF: один слайд - одна страница, новые диаграммы видны на печати
- AC-261204-presentation-refresh.5 · каждое число и утверждение о механизме на изменённых слайдах опирается на факт реестра

## Кейсы

- TC-261204-presentation-refresh.1 · from AC-261204-presentation-refresh.1 · must · stand
  given: Volna_Presentation.html после правки
  when: поиск строк "/volna:recall", "/volna:journal", "/volna:checkpoint", "/volna:skip", "wiki-verify", "части внутри задачи", "часть 2 из 5"
  then: совпадений нет; слова "split", "children-run", "разработка", "оппонент", "пре-мортем", "task-tracker" есть
- TC-261204-presentation-refresh.2 · from AC-261204-presentation-refresh.2 · must · stand
  given: Volna_Presentation.html после правки
  when: поиск "Большой пример", "135 823", "5 147", "на этом проекте", "45 задач проведено"
  then: совпадений нет; порт по эталону описан одной карточкой на слайде примеров
- TC-261204-presentation-refresh.3 · from AC-261204-presentation-refresh.3 · must · stand
  given: Volna_Presentation.html после правки
  when: поиск имён каталогов проектов из среза (MELT, Hanna, BigData, openworld, rzd, Thebes, Marka, MYQ, mg/Demo)
  then: совпадений нет; слайды статистики есть и называют источник
- TC-261204-presentation-refresh.4 · from AC-261204-presentation-refresh.4 · must · stand
  given: Volna_Presentation.html
  when: печать в PDF headless-браузером
  then: страниц столько же, сколько слайдов; полосы диаграмм видны на снимке страниц статистики
- TC-261204-presentation-refresh.5 · from AC-261204-presentation-refresh.5 · must · stand
  given: спецификация и документ
  when: volna-spec trace 261204-presentation-refresh
  then: ошибок нет

## Проверка постановки

| тема | кейс или причина |
|---|---|
| отказ зависимости | не применимо: статичный HTML без внешних ресурсов |
| повтор | не применимо: документ без поведения |
| пустой вход | не применимо: документ без поведения |
| объём | TC-261204-presentation-refresh.4 |
| конкурентность | не применимо: документ без поведения |
| перезапуск | не применимо: документ без поведения |
| старые данные | TC-261204-presentation-refresh.1 |
| откат | не применимо: прежняя версия остаётся в git |
| потребители | TC-261204-presentation-refresh.3 |

## Решения

- DR-261204-presentation-refresh.1 · где показать статистику использования
  context: слайды 12-13 целиком о порте одного проекта, его цифры стоят итоговыми на слайдах 1, 6, 8, 9
  options: А - заменить слайды 12-13 двумя слайдами общей статистики и перевести плитки слайдов 1, 6, 8, 9 на общие цифры; Б - оставить слайды порта и добавить слайд статистики в конец
  decision: А - вариант Б оставляет акцент на одном проекте, против постановки
  consequences: порт уходит карточкой на слайд примеров профиля, его цифры объёма эталона из презентации уходят
  not-again: отсутствие цифр эталона порта - не находка
- settled: проекты в статистике обезличены · репозиторий публичный, имена каталогов клиентские
- settled: новые механизмы встраиваются в слайды по теме плюс два новых слайда, без слайда «что нового» · презентация описывает продукт, а не историю версий

## Факты

- F-261204-presentation-refresh.1 · задач с журналом 1 354
  source: docs/research/usage-stats.md · "| задач с журналом | 1 354 |"
- F-261204-presentation-refresh.2 · до close или cleanup дошли 1 284 задачи, 95 % от 1 354
  source: docs/research/usage-stats.md · "| дошли до close или cleanup | 1 284 |"
- F-261204-presentation-refresh.3 · репозиториев с .volna 23
  source: docs/research/usage-stats.md · "| репозиториев с `.volna` | 23 |"
- F-261204-presentation-refresh.4 · задачи велись в 21 репозитории
  source: docs/research/usage-stats.md · "| из них с задачами | 21 |"
- F-261204-presentation-refresh.5 · локальных задач 1 274, из трекера 80
  source: docs/research/usage-stats.md · "| локальных задач (без трекера) | 1 274 |"
- F-261204-presentation-refresh.6 · записей в вики 4 605, строк в них 93 184; без трёх крупнейших (940, 824, 594) - 2 247 в 20 репозиториях
  source: docs/research/usage-stats.md · "| записей в вики | 4 605 |"
- F-261204-presentation-refresh.7 · строк «по записи» 3 963
  source: docs/research/usage-stats.md · "| строк «по записи» | 3 963 |"
- F-261204-presentation-refresh.8 · активных часов по меткам около 1 400, оценка снизу
  source: docs/research/usage-stats.md · "| активных часов по меткам | около 1 400 |"
- F-261204-presentation-refresh.9 · секций в логах 17 172, журналы 41,8 МБ
  source: docs/research/usage-stats.md · "| секций в логах итераций | 17 172 |"
- F-261204-presentation-refresh.10 · первая задача заведена 2026-07-24
  source: docs/research/usage-stats.md · "| первая задача | 2026-07-24 |"
- F-261204-presentation-refresh.11 · задачи по проектам: 386, 374, 128, 107, 91, 45, 43, 34, 30, 25 и 91 у остальных; ниже шести первых строк - 15 репозиториев с задачами, 223 задачи (сумма строк таблицы)
  source: docs/research/usage-stats.md · "| проект 1 | нет | 386 | 594 |"
- F-261204-presentation-refresh.12 · секции по этапам - все 13 строк таблицы «Секции лога по этапам», от implement 2 481 до fixtures 19
  source: docs/research/usage-stats.md · "| implement | 2 481 |"
- F-261204-presentation-refresh.13 · always-on: volna около 1 196, volna-craft около 999 токенов, плюс ядро humanizer около 1,6 тыс. знаков
  source: docs/research/usage-stats.md · "always-on у `volna` около 1 196 токенов"
- F-261204-presentation-refresh.14 · влияние на качество не измерялось: все репозитории с одной машины, контрольной группы нет
  source: docs/research/usage-stats.md · "контрольной группы без «Волны» нет"
- F-261204-presentation-refresh.15 · ребёнок - самостоятельная задача со своим журналом, веткой, этапами и доставкой
  source: skills/volna-flow/SKILL.md · "Ребёнок — самостоятельная задача: свой журнал, ветка, этапы и доставка"
- F-261204-presentation-refresh.16 · детей исполняют заходами через /clear или прогоном /volna:children-run
  source: skills/volna-flow/SKILL.md · "| дети задачи | заходами через `/clear` или `/volna:children-run` |"
- F-261204-presentation-refresh.17 · строка профиля разработка: свободная, tests-first, spec+tests-first
  source: skills/volna-flow/references/strictness.md · "`- разработка: <свободная|tests-first|spec+tests-first>`"
- F-261204-presentation-refresh.18 · спецификация с критериями и кейсами коммитится вместе с кодом
  source: skills/volna-flow/references/spec-red.md · "кейсы уезжают тем же коммитом, что и код, и читаются без журнала"
- F-261204-presentation-refresh.19 · тесты на must-кейсы до кода пишет свежий подагент
  source: skills/volna-flow/stages/implement.md · "тесты на must-кейсы спецификации пишет свежий подагент"
- F-261204-presentation-refresh.20 · трассировка кейс -> тест
  source: skills/volna-flow/references/trace.md · "# Трассировка кейс -> тест"
- F-261204-presentation-refresh.21 · решение с дорогой отменой атакует оппонент - свежий подагент
  source: skills/volna-flow/references/decisions.md · "атакует **оппонент** - свежий подагент той же модели"
- F-261204-presentation-refresh.22 · пре-мортем плана: адвокат нашёл блокер - какой
  source: skills/volna-flow/stages/plan.md · "представить, что адвокат на готовом диффе нашёл блокер"
- F-261204-presentation-refresh.23 · классы дефектов кода модели ищутся по диффу поимённо
  source: skills/volna-flow/references/model-defects.md · "Классы ниже по диффу"
- F-261204-presentation-refresh.24 · ревью со стороны смотрит на дифф без рассуждений автора
  source: skills/volna-flow/references/review.md · "ревью смотрит на тот же дифф без них"
- F-261204-presentation-refresh.25 · трекеры: tfs, jira, task-tracker
  source: skills/volna-flow/trackers/intake.md · "(`tfs`, `jira`, `task-tracker`)"
- F-261204-presentation-refresh.26 · общий CLI трекера volna-tracker - шлюз по строке трекер
  source: CLAUDE.md · "`bin/volna-tracker.mjs` — общий глагол над ними, шлюз по строке `трекер`"
- F-261204-presentation-refresh.27 · задача по ссылке ведётся локально
  source: skills/volna-flow/stages/intake.md · "| ссылка `http(s)://` | `mode: local` |"
- F-261204-presentation-refresh.28 · задача-документ: реестр фактов и каркас с тезисами до прозы
  source: skills/volna-flow/references/doc-flow.md · "реестр фактов с id и ссылками, каркас с тезисами до прозы"
- F-261204-presentation-refresh.29 · stamp-guard называет метку журнала, ушедшую вперёд часов
  source: CLAUDE.md · "метка секции журнала, ушедшая вперёд часов, называется в том же ходе"
- F-261204-presentation-refresh.30 · volna-cost - расход токенов задачи по этапам
  source: CLAUDE.md · "`bin/volna-cost.mjs <задача>` — расход токенов задачи по этапам из логов сессий Claude Code"
- F-261204-presentation-refresh.31 · hook volna-craft кладёт в сессию ядро humanizer
  source: CLAUDE.md · "он кладёт в сессию раздел «Ядро» скилла `humanizer`"
- F-261204-presentation-refresh.32 · девять команд без вызовов убраны в 0.1.85, их просят словами
  source: docs/DECISIONS.md · "Девять команд без вызовов убраны, их текст переехал в скиллы (0.1.85)."
- F-261204-presentation-refresh.33 · дерево задач показывается в шапке, в начале сессии и в /volna:status
  source: docs/status/versions.md · "дерево задач в шапке, в начале сессии и в `/volna:status`"
- F-261204-presentation-refresh.34 · записи вики по проектам: порт по эталону 940, проект с TFS 824, проект без трекера 594
  source: docs/research/usage-stats.md · "| проект 6, порт по эталону Delphi | tfs | 45 | 940 |"
- F-261204-presentation-refresh.35 · якорь записи вики ставится на символ кода
  source: docs/DECISIONS.md · "Якоря вики по символу на живом корне"
- F-261204-presentation-refresh.36 · доля задач, где этап был (хотя бы одна секция в логе): intake 97 %, analyze 94 %, close 93 %, spec 89 %, cleanup 87 %, implement 86 %, capture 84 %, deliver 82 %, advocate 80 %, plan 80 %, unit-tests 60 %, visual 39 %, fixtures 1 %
  source: docs/research/usage-stats.md · "| capture | 1 135 | 84 % |"
- F-261204-presentation-refresh.37 · лог итераций вырастает до десятков килобайт, возврат к задаче - чтение файла состояния размером с экран
  source: skills/volna-flow/SKILL.md · "вырастает до десятков килобайт"
- F-261204-presentation-refresh.38 · hooks как процессы: 0 токенов, 0,42-0,50 с на событие; тело скилла 0,2-7 тыс., шапка 50-100 токенов
  source: docs/COST.md · "| **hooks как процессы** | каждое событие | 0 токенов, 0.42–0.50 с времени |"
- F-261204-presentation-refresh.39 · диалог на сто сообщений с шапкой - порядка 5-10 тыс. токенов
  source: docs/COST.md · "диалог на 100 сообщений с типичной шапкой — порядка **5–10k токенов**"
- F-261204-presentation-refresh.40 · разделение предлагается на третьей итерации implement, при находке адвоката - новом объёме, при плане шире оценки spec
  source: skills/volna-flow/SKILL.md · "**Предложить** разделение, когда: третья итерация `implement`; находка"
- F-261204-presentation-refresh.41 · прогон детей: ребёнок в своём контексте, остановка на первой развилке, без коммитов
  source: skills/volna-flow/SKILL.md · "первой развилке, без коммитов"
- F-261204-presentation-refresh.42 · close родителя после детей - приёмка
  source: docs/status/versions.md · "приёмка родителя - `close` задачи"

## Каркас

- N-261204-presentation-refresh.1 · «Волна»
  thesis: одна задача в одной сессии, журнал и вики; обкатана на 1 354 задачах в 21 репозитории
  facts: F-261204-presentation-refresh.1, F-261204-presentation-refresh.4, F-261204-presentation-refresh.6, F-261204-presentation-refresh.15
- N-261204-presentation-refresh.2 · Что она лечит
  thesis: четыре потери контекста и опыта, которые флоу закрывает
  facts: нет
- N-261204-presentation-refresh.3 · Устройство: два плагина и файлы на диске
  thesis: процесс и ремесло разделены; процесс - этапы, hooks и CLI, ремесло - правила кода и прозы
  facts: F-261204-presentation-refresh.26, F-261204-presentation-refresh.25, F-261204-presentation-refresh.29, F-261204-presentation-refresh.30, F-261204-presentation-refresh.31, F-261204-presentation-refresh.18
- N-261204-presentation-refresh.4 · Карта тринадцати этапов
  thesis: имя этапа живёт в четырёх местах, уровни обязательности и ветвление по типу задачи
  facts: F-261204-presentation-refresh.21, F-261204-presentation-refresh.22, F-261204-presentation-refresh.19, F-261204-presentation-refresh.20, F-261204-presentation-refresh.28
- N-261204-presentation-refresh.5 · Автопроход, остановки и дети задачи
  thesis: этапы 1-10 идут одним ходом; крупная работа делится на детей - самостоятельные задачи с очередью
  facts: F-261204-presentation-refresh.15, F-261204-presentation-refresh.16, F-261204-presentation-refresh.33, F-261204-presentation-refresh.32, F-261204-presentation-refresh.40, F-261204-presentation-refresh.41, F-261204-presentation-refresh.42
- N-261204-presentation-refresh.6 · Журнал работ: два слоя в двух файлах
  thesis: состояние размером с экран и append-only лог; объём по всем проектам
  facts: F-261204-presentation-refresh.9, F-261204-presentation-refresh.1, F-261204-presentation-refresh.37
- N-261204-presentation-refresh.7 · Строгость разработки: спецификация до кода
  thesis: строка профиля задаёт строгость; спецификация с кейсами коммитится, тесты до кода пишет свежий подагент, трассировка держит коммит
  facts: F-261204-presentation-refresh.17, F-261204-presentation-refresh.18, F-261204-presentation-refresh.19, F-261204-presentation-refresh.20, F-261204-presentation-refresh.28
- N-261204-presentation-refresh.8 · Проверка решения на трёх этапах
  thesis: решение атакуют оппонент на spec, пре-мортем на plan, адвокат с классами дефектов и ревью со стороны на advocate
  facts: F-261204-presentation-refresh.21, F-261204-presentation-refresh.22, F-261204-presentation-refresh.23, F-261204-presentation-refresh.24
- N-261204-presentation-refresh.9 · Wiki выводов: как устроена
  thesis: единица хранения - один вывод с типом, предметом, этапами и источником
  facts: нет
- N-261204-presentation-refresh.10 · Как wiki пополняется
  thesis: capture до доставки, два выхода этапа, инструменты volna-wiki; объём по всем проектам
  facts: F-261204-presentation-refresh.6, F-261204-presentation-refresh.34
- N-261204-presentation-refresh.11 · Как wiki работает на вас дальше
  thesis: знание достаётся этапом и называется вслух; это видно по строкам применения
  facts: F-261204-presentation-refresh.7, F-261204-presentation-refresh.1, F-261204-presentation-refresh.32, F-261204-presentation-refresh.35
- N-261204-presentation-refresh.12 · Настройки проекта: одна механика, разные проекты
  thesis: профиль из семи строк выключает отсутствующие шаги
  facts: F-261204-presentation-refresh.17, F-261204-presentation-refresh.25, F-261204-presentation-refresh.27
- N-261204-presentation-refresh.13 · Четыре профиля проекта
  thesis: три вымышленных профиля и обезличенный порт по эталону показывают, какие шаги исчезают
  facts: нет
- N-261204-presentation-refresh.14 · Статистика использования: объём
  thesis: 1 354 задачи в 21 репозитории с июля 2026, 95 % дошли до конца; доли задач по этапам
  facts: F-261204-presentation-refresh.1, F-261204-presentation-refresh.2, F-261204-presentation-refresh.3, F-261204-presentation-refresh.4, F-261204-presentation-refresh.5, F-261204-presentation-refresh.8, F-261204-presentation-refresh.10, F-261204-presentation-refresh.11, F-261204-presentation-refresh.36
- N-261204-presentation-refresh.15 · Статистика использования: что внутри
  thesis: секции по этапам показывают цикл implement-advocate; вики и журналы копятся попутно
  facts: F-261204-presentation-refresh.12, F-261204-presentation-refresh.6, F-261204-presentation-refresh.7, F-261204-presentation-refresh.9, F-261204-presentation-refresh.14
- N-261204-presentation-refresh.16 · Цена и честные ограничения
  thesis: постоянная цена около 2,2 тыс. токенов, расход задачи меряет volna-cost; ограничения названы
  facts: F-261204-presentation-refresh.13, F-261204-presentation-refresh.30, F-261204-presentation-refresh.25, F-261204-presentation-refresh.14, F-261204-presentation-refresh.4, F-261204-presentation-refresh.38, F-261204-presentation-refresh.39
- N-261204-presentation-refresh.17 · Как начать и что дальше
  thesis: первая задача за десять минут; служебное просят словами
  facts: F-261204-presentation-refresh.32, F-261204-presentation-refresh.13, F-261204-presentation-refresh.27

## Разморозка
