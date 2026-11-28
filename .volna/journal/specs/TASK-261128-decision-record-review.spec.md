---
task: 261128-decision-record-review
red: 2026-11-28 18:33
frozen:
  - "bin/test-volna-spec.mjs 0a99c5d8bb5840510bb3e8356964f2cae1beaa4f995fde561b8a7c8e58ee0e44"
---

# 261128-decision-record-review - спецификация

Запись решения до `plan` и ревью со стороны на `advocate`. Запись решения - раздел `## Решения`
файла спецификации: записи `- DR-<id>.k · <что решается>` со строками `context:`, `options:`,
`decision:`, `consequences:`, `not-again:` с отступом и строки мелких решений `- settled: <текст>`.
Разбор - `parseSpec` из `lib/spec.mjs` (поля `decisions` - `[{id, title, context, options,
decision, consequences, notAgain}]` и `settled` - `[{text}]`), проверка - `checkSpec` (а с ней
`volna-spec check` и `trace`). Точка входа для тестов - `run(argv, deps)` из `bin/volna-spec.mjs`.
Коды: 0 чисто, 1 ошибки, 2 только предупреждения, 3 сбой. Ревью со стороны - шаг этапа `advocate`
текстом (`references/review.md`), запись решения - `references/decisions.md`.

## Критерии

- AC-261128-decision-record-review.1 · раздел «Решения» спецификации разбирается: запись DR с пятью полями и строки settled; спецификация без раздела проходит `volna-spec check` как раньше
- AC-261128-decision-record-review.2 · `volna-spec check` отказывает (код 1) и называет запись, если у DR нет любого из пяти полей (S007), id записи чужой или без номера (S005), id повторяется (S004), строка settled без текста или неразобранная строка списка в разделе (S005)
- AC-261128-decision-record-review.3 · ошибки записи решения входят в `volna-spec trace`, а значит держат коммит через гейт трассировки
- AC-261128-decision-record-review.4 · `volna-spec init` пишет заготовку с разделом «Решения» и образцом записи DR и строки settled; на заготовке ошибок нет
- AC-261128-decision-record-review.5 · тексты флоу: на `spec` запись решения до `plan`; `advocate` записанное не перерешивает и не называет то, что в `not-again` и `settled`; при спецификации после «чисто» своего прохода - ревью свежим подагентом той же модели (вход - спецификация и дифф, без журнала и плана), два вердикта - соответствие спецификации и качество, для блокера - скептик с пробой; на `capture` устойчивые решения уходят в вику типом «договорённость»; в SKILL.md ревью со стороны - действующий шаг со ссылкой; этапов 13, имена и `STAGES` прежние
- AC-261128-decision-record-review.6 · выпуск: версия 0.1.80 в `plugin.json` и `marketplace.json`, решение в `docs/DECISIONS.md`, `volna-doc lint` без ошибок, все десять наборов тестов зелёные

## Кейсы

- TC-261128-decision-record-review.1 · from AC-261128-decision-record-review.1 · must · unit
  given: раздел «Решения» с записью DR-<задача>.1, у которой заполнены context, options, decision, consequences, not-again, и двумя строками settled
  when: `parseSpec(текст)`
  then: одна запись решения с id, заголовком и пятью полями (not-again - в notAgain), две строки settled с текстом
  test: bin/test-volna-spec.mjs · (TC-261128-decision-record-review.1)
- TC-261128-decision-record-review.2 · from AC-261128-decision-record-review.1 · must · unit
  given: правильная спецификация без раздела «Решения»
  when: `run(["check", <задача>])`
  then: код 0, находок S007 нет
  test: bin/test-volna-spec.mjs · (TC-261128-decision-record-review.2)
- TC-261128-decision-record-review.3 · from AC-261128-decision-record-review.1 · must · unit
  given: правильная спецификация с полной записью DR и строкой settled
  when: `run(["check", <задача>])`
  then: код 0
  test: bin/test-volna-spec.mjs · (TC-261128-decision-record-review.3)
- TC-261128-decision-record-review.4 · from AC-261128-decision-record-review.2 · must · unit
  given: запись DR без строк consequences и not-again
  when: `run(["check", <задача>])`
  then: код 1, в выводе S007, id записи, consequences и not-again
  test: bin/test-volna-spec.mjs · (TC-261128-decision-record-review.4)
- TC-261128-decision-record-review.5 · from AC-261128-decision-record-review.2 · must · unit
  given: запись с id чужой задачи `DR-other.1` и две записи с одинаковым id
  when: `run(["check", <задача>])`
  then: код 1, в выводе S005 с id чужой записи и S004 с повторённым id
  test: bin/test-volna-spec.mjs · (TC-261128-decision-record-review.5)
- TC-261128-decision-record-review.6 · from AC-261128-decision-record-review.2 · must · unit
  given: в разделе «Решения» строка `- settled:` без текста и строка `- просто текст`
  when: `run(["check", <задача>])`
  then: код 1, обе строки названы в находках S005
  test: bin/test-volna-spec.mjs · (TC-261128-decision-record-review.6)
- TC-261128-decision-record-review.7 · from AC-261128-decision-record-review.3 · must · unit
  given: спецификация с зелёной трассировкой (must-кейс связан с замороженным файлом) и записью DR без decision
  when: `run(["trace", <задача>])`
  then: код 1, в выводе S007 и id записи
  test: bin/test-volna-spec.mjs · (TC-261128-decision-record-review.7)
- TC-261128-decision-record-review.8 · from AC-261128-decision-record-review.4 · must · unit
  given: спецификации задачи нет
  when: `run(["init", <задача>])`, затем `run(["check", <задача>])` по записанному тексту
  then: в тексте раздел «Решения», `DR-<задача>.1`, `not-again:` и `settled:`; check - код 2, ошибок нет
  test: bin/test-volna-spec.mjs · (TC-261128-decision-record-review.8)
- TC-261128-decision-record-review.9 · from AC-261128-decision-record-review.5 · must · stand
  given: рабочая копия после правки текстов
  when: чтение `stages/spec.md`, `stages/advocate.md`, `stages/capture.md`, `references/decisions.md`, `references/review.md`, раздела «Контекст и модель» SKILL.md и `STAGES`
  then: каждое требование AC-261128-decision-record-review.5 найдено своими словами в своём файле, этапов 13, имена прежние
- TC-261128-decision-record-review.10 · from AC-261128-decision-record-review.6 · must · stand
  given: рабочая копия перед deliver
  when: прогон десяти наборов тестов, `volna-doc lint`, `claude plugin validate .`
  then: везде «ВСЕ ПРОВЕРКИ ПРОЙДЕНЫ», ошибок lint 0, версия 0.1.80 в обоих манифестах, решение в DECISIONS.md

## Проверка постановки

| тема | кейс или причина |
|---|---|
| отказ зависимости | не применимо: разбор текста без внешних зависимостей; сбой чтения файла спецификации - прежний код 3 |
| повтор | не применимо: check и trace только читают, повторный прогон даёт тот же ответ |
| пустой вход | TC-261128-decision-record-review.2, TC-261128-decision-record-review.6 |
| объём | не применимо: записей решения в задаче - единицы |
| конкурентность | не применимо: одна активная задача, файл читается без записи |
| перезапуск | не применимо: состояния нет, всё в файле спецификации |
| старые данные | TC-261128-decision-record-review.2 - спецификации 0.1.78-0.1.79 без раздела |
| откат | не применимо: check ничего не пишет; снять отказ - дописать запись |
| потребители | TC-261128-decision-record-review.7 (trace и гейт), TC-261128-decision-record-review.9 (тексты этапов) |

## Решения

- DR-261128-decision-record-review.1 · где живёт запись решения
  context: запись читают адвокат и свежий ревьюер; ревьюер получает спецификацию и дифф без журнала, а журнал не коммитится
  options: А - раздел «Решения» файла спецификации; Б - отдельный файл `.volna/journal/specs/TASK-<id>.decisions.md`; В - «Состояние» журнала
  decision: А - вход ревью и так спецификация, строка not-again адресована именно ему; один файл, один разбор, тот же коммит, что и код
  consequences: запись решения есть у задачи со спецификацией (оставляет код); research без кода держит решения в журнале; ошибка структуры записи держит коммит через гейт трассировки
  not-again: «вынести решения в отдельный файл», «держать решения в журнале»
- DR-261128-decision-record-review.2 · где идёт ревью со стороны
  context: этапов 13, имя этапа живёт в четырёх местах и в `STAGES`; адвокат уже проходит полный дифф в контексте автора
  options: А - новый этап review; Б - шаг внутри advocate после «чисто» своего прохода; В - шаг advocate до своего прохода
  decision: Б - свежий взгляд оплачивается, когда дешёвый проход в прогретом контексте больше ничего не находит; этапов по-прежнему 13
  consequences: «чисто» этапа advocate у задачи со спецификацией - после ревью; подтверждённая находка ревью открывает итерацию implement, как находка адвоката
  not-again: «сделать ревью отдельным этапом», «ревью до своего прохода адвоката»
- settled: ключи записи английские, как given/when/then и test · один стиль ключей в файле спецификации
- settled: нет раздела «Решения» - не находка check · старые спецификации не ломаются; требование записи - текстом этапа spec
- settled: скептик - тоже свежий подагент той же модели · он часть ревью, правило «Контекст и модель» не расширяется
- settled: ревью только у задачи со спецификацией · без неё у ревьюера нет входа, кроме журнала с рассуждениями автора
- settled: проверка ревью инструментом не заводится · ревью - шаг текста этапа, как и адвокат; проверяется код, а не поведение подагента

## Разморозка
