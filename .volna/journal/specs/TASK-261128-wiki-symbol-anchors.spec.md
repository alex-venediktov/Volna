---
task: 261128-wiki-symbol-anchors
red: 2026-11-28 18:52
frozen:
  - "bin/test-volna-wiki.mjs 68a50a7431a234b5ca25d52ac05c25f50801d9d9857e3326a023ee27688d0f29"
---

# 261128-wiki-symbol-anchors - спецификация

Якоря вики по символу и заголовку, признак `frozen` у корней сверки, пометка «проверить» и
указатели без счётчиков. Код - `lib/wiki.mjs`, `bin/volna-wiki.mjs`, `lib/wiki-index.mjs`, новый
`lib/wiki-symbol.mjs`; тест - `bin/test-volna-wiki.mjs` (харнес `check`, заглушки `fakeDeps`, без ФС).

Интерфейс, по которому пишутся тесты:

- локатор `` - `путь#Символ` - «цитата» `` (разделитель и кавычки - как у `путь:строка`);
  `parseAnchors` отдаёт `{path, line, symbol, quote}`: `symbol` - текст после первого `#` или
  `null`, у `путь:строка` `line` - число, у `путь` без строки и без `#` - `line: null, symbol: null`;
- `lib/wiki-symbol.mjs`: `symbolsOf(text, path)` -> `[{name, qname, line, end}]` (строки с 1,
  `end` включительно), `findSymbol(text, path, name)` -> совпадения по `qname`, по хвосту
  `qname` после точки или по `name`, `enclosingSymbol(text, path, line)` -> `qname` самого
  внутреннего символа, содержащего строку, или `null`. Язык - по расширению: `.js .mjs .cjs .ts
  .tsx .jsx` (function, class, метод класса, const/let/var), `.cs .java` (class, interface,
  struct, enum, record, метод, свойство), `.pas .dpr .inc` (procedure, function, constructor,
  destructor с именем `TКласс.Метод` целиком, `Имя = class`), `.py` (def, class), `.sh .bash`
  (`имя()`, `function имя`), `.md .markdown` (заголовок, имя - `slug` его текста). Тело символа -
  до строки перед следующим символом с отступом не больше своего (у заголовка - уровнем не
  глубже) или до конца файла; вложенный символ получает `qname` «внешний.внутренний»;
- корень `reference_roots` со строкой `frozen: false` - живой; `frozen: true` или строки нет -
  замороженный (сверка как раньше). `resolveReferencePath` отдаёт ещё `frozen` (boolean);
- `verifyAnchor(anchor, schema, deps)` отдаёт `{verdict, line?, live, symbol?, ...}`: `line` -
  где цитата сейчас, `live` - корень живой. Новые вердикты: `точно, по файлу` (локатор без
  строки и символа, цитата в файле), `вне символа` (цитата в файле, но не в теле символа),
  `символ не найден` (символа нет, цитата в файле). Цитата найдена на строке, если строка
  целиком равна ей (после trim) либо цитата не короче `quote_min_chars` и входит в строку;
- `run(["verify", "--root", R, "--fix"], deps)`; дата пометки - `deps.now()` (Date), формат
  строки - `**проверить:** ГГГГ-ММ-ДД` отдельной строкой сразу после локатора;
- `run(["where", <запись или локатор>, "--root", R], deps)`: запись - путь от корня вики
  (`раздел/файл.md`) или имя файла; локатор - `путь#Символ` или `путь`;
- строка узла указателя: `| [имя](путь) | узел | предметы | типы | этапы | описание |`.

## Критерии

- AC-261128-wiki-symbol-anchors.1 · `parseAnchors` разбирает локатор `путь#Символ` в путь, символ и цитату, локатор без строки - в путь без строки и символа; разбор `путь:строка` не меняется
- AC-261128-wiki-symbol-anchors.2 · символ находится по имени в JS/mjs, C#, Pascal, Python и markdown-заголовке, вложенный - по составному имени; цитата в теле символа даёт `точно` и текущую строку цитаты
- AC-261128-wiki-symbol-anchors.3 · якорь по символу без точного попадания: символа нет, цитата в файле - `символ не найден`; цитата в файле вне тела - `вне символа`; цитаты в файле нет - `не найдено`; файла нет - `файла нет`
- AC-261128-wiki-symbol-anchors.4 · локатор без номера строки на путь к файлу сверяется поиском цитаты по файлу (`точно, по файлу` или `не найдено`) и входит в счёт якорей `verify`
- AC-261128-wiki-symbol-anchors.5 · на корне `frozen: false` сдвиг якоря `путь:строка` `verify --fix` не правит номером, а переписывает локатор в `путь#<объемлющий символ>` (символа нет - в `путь`); на корне без признака или с `frozen: true` `--fix` правит номер, как раньше
- AC-261128-wiki-symbol-anchors.6 · `не найдено` на живом корне - предупреждение (код 2), `--fix` ставит записи строку `**проверить:** <дата>` один раз; на замороженном корне `не найдено` - ошибка (код 1), запись не трогается
- AC-261128-wiki-symbol-anchors.7 · `verify` называет корни без признака `frozen` строкой вывода; все корни с признаком - строки нет
- AC-261128-wiki-symbol-anchors.8 · `volna-wiki where` печатает вычисленное `путь:строка` для каждого якоря записи и для локатора `путь#Символ`; ненайденное - код 1; номера строк нигде не кэшируются и в указатели не пишутся
- AC-261128-wiki-symbol-anchors.9 · `volna-wiki route` называет записи с пометкой «проверить» первыми, с самой пометкой
- AC-261128-wiki-symbol-anchors.10 · строки узлов указателя без счётчиков («узел · N», «тип ×N»); новая запись с одним этапом, чьи предмет и тип не входят в первые три, меняет в плане указателей один файл
- AC-261128-wiki-symbol-anchors.11 · тексты: `capture` и `volna-journal` (формы якоря по корню, что делает `--fix`), `analyze` (записи «проверить» первыми), `wiki-verify` (новые вердикты), шаблон `SCHEMA.md` в `volna-wiki init` и `SCHEMA.md` репозитория - `frozen: false` у корня `.`
- AC-261128-wiki-symbol-anchors.12 · выпуск: версия 0.1.81 в обоих манифестах, решение 104 в `docs/DECISIONS.md` (с судьбой `verify --fix --changed`), замечания 2026-10-11 и 2026-11-27 учтены в `.volna/feedback.md`, `volna-doc lint` без ошибок, десять наборов тестов зелёные

## Кейсы

- TC-261128-wiki-symbol-anchors.1 · from AC-261128-wiki-symbol-anchors.1 · must · unit
  given: строки `` - `lib/a.mjs#Job.run` - «return total;» `` и `` - `docs/X.md` - «Текст абзаца целиком» `` и `` - `Ref/Unit.pas:3` - `x:=1;` ``
  when: `parseAnchors` по каждой
  then: первая - `{path: "lib/a.mjs", symbol: "Job.run", line: null}`, вторая - `{path: "docs/X.md", symbol: null, line: null}`, третья - `line: 3, symbol: null`
  test: bin/test-volna-wiki.mjs · якорь путь#Символ разобран в путь и символ без строки
  test: bin/test-volna-wiki.mjs · локатор без строки и символа разобран в путь с line и symbol null
  test: bin/test-volna-wiki.mjs · локатор путь:строка по-прежнему даёт номер строки и symbol null
- TC-261128-wiki-symbol-anchors.2 · from AC-261128-wiki-symbol-anchors.2 · must · unit
  given: mjs-файл с `export function total(a)` и классом `class Job` с методом `run()`, внутри метода строка `return this.sum + 1;`
  when: `symbolsOf` и `verifyAnchor({path, symbol: "Job.run", quote: "return this.sum + 1;"})`
  then: символы `total`, `Job`, `Job.run` с началом на своих строках; вердикт `точно`, `line` - строка цитаты
  test: bin/test-volna-wiki.mjs · symbolsOf в mjs находит функцию, класс и метод на своих строках
  test: bin/test-volna-wiki.mjs · цитата в теле метода по якорю Job.run - точно с текущей строкой цитаты
- TC-261128-wiki-symbol-anchors.3 · from AC-261128-wiki-symbol-anchors.2 · must · unit
  given: C#-файл `namespace N { public class ExportJob { public void Run() { ... } } }` построчно; Pascal-файл с `procedure TDrawingDM.SetItemError(...)`; Python-файл с `class A:` и `def go(self):`; markdown с заголовками `## Раздел один` и `### Подраздел`
  when: `findSymbol` по `ExportJob.Run`, `TDrawingDM.SetItemError`, `A.go`, `раздел-один`
  then: каждый найден ровно один раз, начало - строка определения, конец - перед следующим символом того же или меньшего отступа (у заголовка `## Раздел один` тело включает `### Подраздел`)
  test: bin/test-volna-wiki.mjs · C#: метод ExportJob.Run найден один раз, тело до следующего члена класса
  test: bin/test-volna-wiki.mjs · Pascal: процедура TDrawingDM.SetItemError найдена один раз, тело до следующей процедуры
  test: bin/test-volna-wiki.mjs · Python: метод A.go найден один раз, тело до следующего def того же отступа
  test: bin/test-volna-wiki.mjs · markdown: заголовок раздел-один найден один раз, тело включает подраздел
- TC-261128-wiki-symbol-anchors.4 · from AC-261128-wiki-symbol-anchors.3 · must · unit
  given: mjs-файл, где цитата есть в функции `other`, а якорь называет `total`; якорь на символ `gone`, которого нет, а цитата в файле есть; якорь с цитатой, которой нет в файле; якорь на несуществующий файл
  when: `verifyAnchor` по каждому
  then: `вне символа`, `символ не найден`, `не найдено`, `файла нет` соответственно
  test: bin/test-volna-wiki.mjs · цитата в файле, но вне тела названного символа - вне символа
  test: bin/test-volna-wiki.mjs · символа нет, цитата в файле есть - символ не найден
  test: bin/test-volna-wiki.mjs · якорь по символу с цитатой, которой нет в файле - не найдено
  test: bin/test-volna-wiki.mjs · якорь по символу на несуществующий файл - файла нет
- TC-261128-wiki-symbol-anchors.5 · from AC-261128-wiki-symbol-anchors.4 · must · unit
  given: запись с локатором `` - `Ref/Unit.pas` - `MLeftView:=KompDicke/50;` `` и с локатором на ту же форму, но с цитатой, которой в файле нет
  when: `verifyAnchor` по обоим и `run(["verify", ...])` по корпусу с первым
  then: `точно, по файлу` с номером строки цитаты и `не найдено`; в выводе `verify` число якорей кода учитывает локатор без строки
  test: bin/test-volna-wiki.mjs · локатор без строки - точно, по файлу с номером строки цитаты
  test: bin/test-volna-wiki.mjs · локатор без строки с цитатой, которой нет в файле - не найдено
  test: bin/test-volna-wiki.mjs · verify считает локатор без строки якорем кода
- TC-261128-wiki-symbol-anchors.6 · from AC-261128-wiki-symbol-anchors.5 · must · unit
  given: корень `Ref/` с `frozen: false`, исходник Pascal, где строка цитаты якоря `Ref/Unit.pas:3` уехала на две строки ниже и стоит в теле `procedure TA.Calc`
  when: `run(["verify", "--root", R, "--fix"])`
  then: в записи локатор `` `Ref/Unit.pas#TA.Calc` `` вместо номера, цитата прежняя; номера `:5` в записи нет
  test: bin/test-volna-wiki.mjs · resolveReferencePath отдаёт frozen false у корня с frozen: false
  test: bin/test-volna-wiki.mjs · enclosingSymbol называет процедуру, в теле которой стоит строка
  test: bin/test-volna-wiki.mjs · на живом корне --fix переписывает сдвиг в путь#символ с прежней цитатой
  test: bin/test-volna-wiki.mjs · на живом корне --fix не пишет новый номер строки
- TC-261128-wiki-symbol-anchors.7 · from AC-261128-wiki-symbol-anchors.5 · must · unit
  given: корень `frozen: false`, цитата уехала в строку вне всякого символа
  when: `run(["verify", "--root", R, "--fix"])`
  then: локатор переписан в `` `Ref/Unit.pas` `` без номера и символа
  test: bin/test-volna-wiki.mjs · на живом корне без объемлющего символа --fix пишет путь без номера и символа
- TC-261128-wiki-symbol-anchors.8 · from AC-261128-wiki-symbol-anchors.5 · must · unit
  given: тот же сдвиг на корне с `frozen: true`
  when: `run(["verify", "--root", R, "--fix"])`
  then: в записи новый номер строки `:5`, символа нет
  test: bin/test-volna-wiki.mjs · resolveReferencePath отдаёт frozen true у корня с frozen: true и без признака
  test: bin/test-volna-wiki.mjs · на замороженном корне --fix пишет новый номер строки без символа
- TC-261128-wiki-symbol-anchors.9 · from AC-261128-wiki-symbol-anchors.6 · must · unit
  given: корень `frozen: false`, цитаты якоря нет в файле; `deps.now` даёт 2026-11-28
  when: `run(["verify", ...])`, затем `--fix` дважды подряд по записанному
  then: код без `--fix` - 2; после `--fix` в записи ровно одна строка `**проверить:** 2026-11-28`
  test: bin/test-volna-wiki.mjs · не найдено на живом корне - предупреждение, код 2, без --fix ничего не записано
  test: bin/test-volna-wiki.mjs · два --fix подряд ставят ровно одну пометку проверить с датой
  test: bin/test-volna-wiki.mjs · пометка проверить стоит отдельной строкой сразу после локатора
- TC-261128-wiki-symbol-anchors.10 · from AC-261128-wiki-symbol-anchors.6 · must · unit
  given: корень без признака, цитаты нет в файле
  when: `run(["verify", ...])` и `run(["verify", ..., "--fix"])`
  then: код 1; запись не записана
  test: bin/test-volna-wiki.mjs · не найдено на корне без признака - ошибка, код 1 с --fix и без
  test: bin/test-volna-wiki.mjs · на корне без признака --fix запись с ненайденной цитатой не пишет
- TC-261128-wiki-symbol-anchors.11 · from AC-261128-wiki-symbol-anchors.7 · must · unit
  given: корень без строки `frozen`; затем тот же корень с `frozen: false`
  when: `run(["verify", ...])`, вывод собирается
  then: в первом выводе есть строка со словом `frozen` и префиксом корня, во втором её нет
  test: bin/test-volna-wiki.mjs · verify называет корень без frozen строкой вывода, а корень с признаком - нет
- TC-261128-wiki-symbol-anchors.12 · from AC-261128-wiki-symbol-anchors.8 · must · unit
  given: запись с якорем `Ref/Unit.pas#TA.Calc` на живом корне, цитата на строке 5
  when: `run(["where", "reference/left-view/scale.md", "--root", R])` и `run(["where", "Ref/Unit.pas#TA.Calc", ...])`
  then: код 0, в выводе `Ref/Unit.pas:5`; для локатора - строка начала процедуры; `where Ref/Unit.pas#Нет` - код 1; ни один файл не записан
  test: bin/test-volna-wiki.mjs · where по записи печатает путь:строка цитаты, код 0
  test: bin/test-volna-wiki.mjs · where по локатору путь#Символ печатает строку начала процедуры, код 0
  test: bin/test-volna-wiki.mjs · where по несуществующему символу - код 1
  test: bin/test-volna-wiki.mjs · where отвечает по записи и локатору, не записав ни одного файла
- TC-261128-wiki-symbol-anchors.13 · from AC-261128-wiki-symbol-anchors.9 · must · unit
  given: две записи по одной теме, у второй строка `**проверить:** 2026-11-28`
  when: `run(["route", <слова темы>])`
  then: строка с адресом второй записи и словом «проверить» стоит в выводе раньше адреса первой
  test: bin/test-volna-wiki.mjs · route называет запись с пометкой проверить раньше остальных и с пометкой
- TC-261128-wiki-symbol-anchors.14 · from AC-261128-wiki-symbol-anchors.10 · must · unit
  given: корпус, раздел которого шардирован по этапам, у узлов есть повторяющиеся предметы и типы
  when: `planIndexes` до и после добавления записи с одним этапом, новым предметом и редким типом
  then: ни в одном файле нет `узел · ` с числом и `×`; различается ровно один файл - лист этапа новой записи
  test: bin/test-volna-wiki.mjs · новая запись одного этапа с редкими предметом и типом меняет только лист своего этапа
- TC-261128-wiki-symbol-anchors.15 · from AC-261128-wiki-symbol-anchors.11 · must · stand
  given: правленые `capture.md`, `analyze.md`, `commands/wiki-verify.md`, `volna-journal/references/wiki.md`, шаблон в `bin/volna-wiki.mjs`, `.volna/wiki/SCHEMA.md`
  when: чтение и `volna-doc lint`
  then: формы якоря по корню, поведение `--fix`, вердикты и пометка «проверить» названы; у корня `.` строка `frozen: false`; lint без ошибок
- TC-261128-wiki-symbol-anchors.16 · from AC-261128-wiki-symbol-anchors.12 · must · stand
  given: рабочее дерево после implement
  when: десять наборов тестов, `volna-doc lint`, чтение манифестов, `DECISIONS.md`, `feedback.md`
  then: везде «ВСЕ ПРОВЕРКИ ПРОЙДЕНЫ», версия 0.1.81, решение 104 называет судьбу `--changed`, двух замечаний нет среди открытых
- TC-261128-wiki-symbol-anchors.17 · from AC-261128-wiki-symbol-anchors.1 · should · unit
  given: запись кодового раздела с локатором `A.cs#Job.Run` и цитатой
  when: `lint` по ней
  then: находки K009 нет; локатор `src/C#/Foo.cs:12` разбирается как путь `src/C#/Foo.cs` и строка 12; строка `путь#Символ` с неверной цитатой попадает в `unparsedLocators`
  test: bin/test-volna-wiki.mjs · lint не требует номера строки у локатора путь#Символ в кодовом разделе (TC.17)
  test: bin/test-volna-wiki.mjs · каталог с # в пути остаётся путём, номер строки разобран (TC.17)
  test: bin/test-volna-wiki.mjs · битый локатор путь#Символ назван неразобранным (TC.17)
  after-code: mutation в lib/wiki-lint.mjs условие K009 без `a.symbol == null` -> red
- TC-261128-wiki-symbol-anchors.18 · from AC-261128-wiki-symbol-anchors.2 · should · unit
  given: C#-класс с конструктором `public Job(int x)` и свойством в одну строку; mjs-скрипт с верхним `const` без export
  when: `symbolsOf`, `enclosingSymbol` по строке тела конструктора
  then: конструктор - символ `Job.Job` со своим телом, свойство - тело в одну строку; `const` скрипта символом не становится
  test: bin/test-volna-wiki.mjs · конструктор C# - символ со своим телом, свойство - тело в одну строку (TC.18)
  test: bin/test-volna-wiki.mjs · const скрипта без export символом не становится, экспорт - становится (TC.18)
  after-code: mutation в lib/wiki-symbol.mjs убрано правило конструктора C# -> red
- TC-261128-wiki-symbol-anchors.19 · from AC-261128-wiki-symbol-anchors.6 · should · unit
  given: живой корень, цитата якоря `путь:строка` за окном стоит в файле дважды
  when: `run(["verify", "--fix"])`
  then: вывод называет строки-кандидаты, пометки «проверить» нет, код 2
  test: bin/test-volna-wiki.mjs · неоднозначная цитата на живом корне: кандидаты названы, код 2, пометки нет (TC.19)
  after-code: mutation в bin/volna-wiki.mjs ветка ПРОВЕРИТЬ без условия `!v.candidates?.length` -> red
- TC-261128-wiki-symbol-anchors.20 · from AC-261128-wiki-symbol-anchors.4 · should · unit
  given: локатор без строки `node bin/x.mjs verify` с цитатой
  when: `verifyAnchor`
  then: вердикт «не код», в счёт якорей не входит
  test: bin/test-volna-wiki.mjs · локатор-команда со слэшем - не код и вне счёта якорей (TC.20)
  after-code: mutation в lib/wiki.mjs pathLike считает путём любую строку со слэшем -> red

## Проверка постановки

| тема | кейс или причина |
|---|---|
| отказ зависимости | TC-261128-wiki-symbol-anchors.4 (файла нет); внешнего инструмента нет по решению DR-261128-wiki-symbol-anchors.1 |
| повтор | TC-261128-wiki-symbol-anchors.9 (повторный --fix не дублирует пометку) |
| пустой вход | TC-261128-wiki-symbol-anchors.7 (символа вокруг цитаты нет); файл без символов - откат на поиск по файлу, TC-261128-wiki-symbol-anchors.5 |
| объём | не применимо: сверка и так читает каждый файл источника один раз на якорь, разбор символов линейный; кэш не нужен (DR-261128-wiki-symbol-anchors.2) |
| конкурентность | не применимо: CLI однопроходный, пишет только по --fix |
| перезапуск | не применимо: состояния между запусками нет, номера вычисляются заново |
| старые данные | TC-261128-wiki-symbol-anchors.8, TC-261128-wiki-symbol-anchors.10, TC-261128-wiki-symbol-anchors.1 (старые корни и локаторы ведут себя как раньше) |
| откат | не применимо: правки записей видны в git-диффе и откатываются им; без --fix ничего не пишется |
| потребители | TC-261128-wiki-symbol-anchors.15 (тексты этапов), TC-261128-wiki-symbol-anchors.14 (указатели, их читают этапы) |

## Решения

- DR-261128-wiki-symbol-anchors.1 · чем искать символ в источнике
  context: у плагина нет зависимостей; universal-ctags на машине может не быть, tree-sitter требует грамматику на язык; откат на поиск цитаты по файлу нужен в любом варианте; вердикт verify и правка --fix должны совпадать на всех машинах команды
  options: А - регулярные выражения по языкам в lib/wiki-symbol.mjs и откат на цитату по файлу; Б - universal-ctags при наличии, иначе А (рекомендация документа); В - tree-sitter
  decision: А - вердикт не зависит от того, установлен ли ctags: при Б один и тот же корпус даёт на двух машинах разные вердикты и разные правки --fix, и шум в git возвращается другим путём; В - зависимость
  consequences: на вложенных конструкциях разбор груб (тело - до следующего символа того же отступа), отсюда предупреждения «вне символа» и «символ не найден», а не ошибки; язык вне списка ищется только цитатой по файлу; новый язык - строка правила в lib/wiki-symbol.mjs
  not-again: «почему не ctags» и «regex хрупок на вложенных конструкциях» - выбор сделан с этим знанием
- DR-261128-wiki-symbol-anchors.2 · хранить ли вычисленные номера строк
  context: корпуса проектов - до 2,5 тыс. якорей, verify и так читает каждый источник; номер нужен человеку для перехода и вычисляется за один проход файла
  options: А - не хранить, вычислять в where и verify; Б - кэш отдельным файлом вне git; В - номера в указателях
  decision: А - кэш без замера медленности - лишний файл с правилами инвалидации; В возвращает шум в git, который задача убирает
  consequences: указатели и route ссылаются на запись, а не на строку; номер строки - только через where
  not-again: «нужен кэш для скорости» без замера
- DR-261128-wiki-symbol-anchors.3 · как читается корень без признака frozen
  context: в проектах (MELT, Hanna Pulse) корни объявлены без признака; часть из них - замороженный эталон, где «не найдено» обязано быть ошибкой
  options: А - нет признака = замороженный, сверка как раньше, verify называет такие корни строкой; Б - нет признака = живой; В - по наличию prefix
  decision: А - вердикты существующих проектов не меняются молча, эталон не теряет ошибку «не найдено»; переход - одна строка frozen: false у живого корня, её подсказывает verify
  consequences: шум в проекте уходит только после объявления живого корня; шаблон init и SCHEMA.md этого репозитория пишут frozen: false у корня «.»
  not-again: «по умолчанию стоило сделать живым»
- DR-261128-wiki-symbol-anchors.4 · нужен ли verify --fix --changed при якорях по символу
  context: владелец принял --changed 2026-11-28 (docs/research/extension-recommendations.md, раздел 2) против шума от чужих сдвигов; на живом корне --fix больше не переписывает номер, а на замороженном сдвигов не бывает
  options: А - сделать --changed, как принято; Б - не делать: шум убран у источника; В - --changed только как фильтр отчёта
  decision: Б - чужая запись меняется теперь только при переводе старого якоря в символ (один раз на якорь) и при пометке «проверить» (изменение знания, а не цифр), фильтру нечего отсекать; полный verify --fix на cleanup родителя тоже теряет смысл. Решено моделью по поручению задачи, человек видит это в решении 104 и может вернуть А
  consequences: в проекте, который не объявил живой корень, шум остаётся до объявления; строка решения в extension-recommendations.md помечается снятой со ссылкой на решение 104
  not-again: «принятое владельцем не сделано» - пересмотр записан здесь и в решении 104
- DR-261128-wiki-symbol-anchors.5 · как убрать шум указателей
  context: новая запись меняет корень INDEX.md и оглавление раздела счётчиками «узел · N» и «×N»; в листе каждого своего этапа она появляется как содержание
  options: А - убрать числа из строк узлов; Б - вынести счётчики в незакоммиченный файл; В - перейти на шардирование по темам
  decision: А - число записей в строке узла маршруту не нужно (выбор идёт по предмету и типу), а меняется на каждой записи; Б - второй файл ради ненужного числа; В - смена оси дробления не в объёме задачи и свойство корпуса
  consequences: запись с несколькими этапами по-прежнему меняет лист каждого этапа - это содержание; все закоммиченные указатели перепишутся один раз при первом index --fix
  not-again: «запись с тремя этапами меняет три листа»
- settled: сдвиг на живом корне без объемлющего символа переводится в локатор без строки `путь` · он сверяется цитатой по файлу и больше не уезжает
- settled: пометка «проверить» - отдельной строкой сразу после локатора · поле видно у источника, к которому относится, field() находит его в теле записи
- settled: форма `путь:строка@sha` вне объёма · в цели задачи её нет, локатор с @ остаётся неразобранным, как сейчас
- settled: имя заголовка markdown в якоре - slug() вики · та же функция, что у связей [[файл#якорь]]

## Разморозка
- 2026-11-28 19:18 · bin/test-volna-wiki.mjs · находки ревью со стороны: should-кейсы TC.17-20 без теста
