---
task: 261226-product-principles-threat-model
red: 2026-12-26 20:24
frozen:
  - "hooks/test-hooks.mjs 1453f52250ebc22c542c987223319ebc9a469cb599272b1e92be9d6ad5ac7a8c"
---

# 261226-product-principles-threat-model - спецификация

Проект называет в `.volna/project.md` разделом `## Принципы` пути к трём своим документам:
принципы продукта, принципы дизайна, модель угроз. `analyze` и `spec` читают из них то, что
относится к предмету задачи; `advocate` сверяет с ними дифф. Модель угроз задаёт границу доверия:
что агенту можно без вопроса, а что требует слова человека, и дополняет строку «чего не запускать».
Раздела или строки нет - шага нет. Правила лежат справкой `references/principles.md`, этапы
ссылаются на неё одной строкой.

## Критерии

- AC-261226-product-principles-threat-model.1 · шаблон `project.template.md` содержит раздел `## Принципы` со строками `- продукт: <путь>`, `- дизайн: <путь>`, `- угрозы: <путь>` и одной строкой о том, что раздела нет - шага нет (`references/principles.md`)
- AC-261226-product-principles-threat-model.2 · справка `skills/volna-flow/references/principles.md` говорит, что делают `analyze` (читают части по предмету задачи), `spec` (критерий против принципа - вопрос человеку), `advocate` (дифф против принципов и модели угроз), `implement` и `unit-tests` (граница доверия: можно без вопроса, нужен человек; рядом со строкой «чего не запускать»), и что делать, если файла по пути нет
- AC-261226-product-principles-threat-model.3 · `stages/analyze.md`, `stages/spec.md`, `stages/advocate.md`, `stages/implement.md` ссылаются на `references/principles.md`
- AC-261226-product-principles-threat-model.4 · `commands/doctor.md` проверяет, что файлы из раздела `## Принципы` существуют, и называет плейсхолдер жёлтой строкой
- AC-261226-product-principles-threat-model.5 · `hooks/test-hooks.mjs` проверяет AC.1-AC.3; решение записано пунктом `docs/DECISIONS.md`; версия `volna` поднята в `plugin.json` и `marketplace.json`; разведка `docs/research/cherny-practices.md` не правится

## Кейсы

- TC-261226-product-principles-threat-model.1 · from AC-261226-product-principles-threat-model.1 · must · unit
  given: рабочая копия плагина
  when: node hooks/test-hooks.mjs .
  then: шаблон проекта содержит раздел «Принципы» с тремя строками-плейсхолдерами
  test: hooks/test-hooks.mjs · принципы: шаблон проекта содержит раздел Принципы с тремя строками
- TC-261226-product-principles-threat-model.2 · from AC-261226-product-principles-threat-model.3 · must · unit
  given: рабочая копия плагина
  when: node hooks/test-hooks.mjs .
  then: analyze, spec, advocate, implement ссылаются на references/principles.md
  test: hooks/test-hooks.mjs · принципы: analyze, spec, advocate, implement ссылаются на справку
- TC-261226-product-principles-threat-model.3 · from AC-261226-product-principles-threat-model.2 · must · unit
  given: рабочая копия плагина
  when: node hooks/test-hooks.mjs .
  then: справка есть и называет границу доверия и строку «чего не запускать»
  test: hooks/test-hooks.mjs · принципы: справка называет границу доверия и строку чего не запускать
- TC-261226-product-principles-threat-model.4 · from AC-261226-product-principles-threat-model.2 · must · stand
  given: справка principles.md
  when: чтение на advocate
  then: у каждого из пяти этапов названо действие, файла по пути нет - сказано, что делать
- TC-261226-product-principles-threat-model.5 · from AC-261226-product-principles-threat-model.4 · must · stand
  given: commands/doctor.md
  when: чтение на advocate
  then: существование файлов и плейсхолдер названы
- TC-261226-product-principles-threat-model.6 · from AC-261226-product-principles-threat-model.5 · must · stand
  given: рабочее дерево перед deliver
  when: git diff по DECISIONS.md и манифестам, node bin/test-all.mjs
  then: новый пункт решения, версии подняты согласованно, проверка перед доставкой проходит

## Проверка постановки

| тема | кейс или причина |
|---|---|
| отказ зависимости | TC-261226-product-principles-threat-model.4 - файла по пути нет |
| повтор | не применимо: правило без состояния |
| пустой вход | TC-261226-product-principles-threat-model.4 - раздела нет, шага нет |
| объём | допущение: из файлов читаются части по предмету задачи, а не целиком каждый раз; бюджет справки в doc-budgets |
| конкурентность | не применимо: одна сессия |
| перезапуск | не применимо: правило без состояния |
| старые данные | допущение: проекты без раздела работают как работали, doctor об отсутствии не напоминает |
| откат | не применимо: откат - возврат текста |
| потребители | TC-261226-product-principles-threat-model.5, TC-261226-product-principles-threat-model.6 - doctor, шаблон, манифесты |

## Решения

- DR-261226-product-principles-threat-model.1 · где проект называет файлы
  context: строки профиля - короткие значения из списка; пути уже живут отдельными строками и разделами (карта каркаса, Шаги проекта); у той же разведки строка проверки ушла в таблицу команд по той же причине
  options: А - раздел `## Принципы` с тремя строками путей; Б - строки профиля `принципы продукта: <путь>` и т.п.
  decision: А, рекомендованный вариант, человек велел брать рекомендованные: профиль остаётся перечнем значений, три пути рядом и читаются одним разделом
  consequences: заголовок заготовки «строкой профиля» исполняется разделом; doctor проверяет пути
  not-again: «надо было строками профиля, как в заголовке задачи»
- DR-261226-product-principles-threat-model.2 · есть ли машинная проверка
  context: принципы и модель угроз - проза проекта, их соблюдение по диффу кодом не проверить
  options: А - только текст этапов и справка, doctor проверяет существование файлов; Б - гейт на commit по сверке advocate
  decision: А: гейт на прозу проверял бы наличие строки в журнале, а не соблюдение принципа
  consequences: соблюдение держится на advocate и ревью со стороны
  not-again: «нужен гейт на соблюдение принципов»
- settled: правила в справке `references/principles.md`, этапы - одной строкой · бюджеты spec.md и advocate.md почти исчерпаны
- settled: имена файлов не навязываются (PRODUCT.md, DESIGN.md, SECURITY.md - пример, а не правило) · у проекта свои документы и пути

## Разморозка
