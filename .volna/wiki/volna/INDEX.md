# Указатель раздела volna

Указатель разбит по этапам: превышен порог объёма. Этап открывает только свой файл.

Маршрут выбирается по колонкам «предмет», «тип» и «описание»: открывать нужно один узел,
а не раздел. Подходит несколько - открывать по одному, начиная с ближайшего к задаче.

| Куда | Вид | Предмет | Тип | Этапы | Описание |
|---|---|---|---|---|---|
| [analyze](INDEX--analyze.md) | узел | подагенты во флоу, возврат к задаче, деление крупной работы | договорённость, ограничение, порядок | analyze, spec, plan, implement, advocate, unit-tests, capture, deliver, intake | - |
| [spec](INDEX--spec.md) | узел | деление крупной работы, задача-документ, факт-чек, запись решения и ревью | договорённость, порядок | analyze, spec, plan, implement, advocate, unit-tests, visual, capture, deliver, close, cleanup, intake | - |
| [plan](INDEX--plan.md) | узел | указатели вики, автопроход, длинная задача, аргументы CLI плагина | договорённость, ограничение, порядок | analyze, spec, plan, implement, advocate, unit-tests, visual, capture, deliver, close, cleanup, intake | - |
| [implement](INDEX--implement.md) | узел | задача-документ, факт-чек, метки времени в журнале, автопроход, длинная задача | договорённость, ограничение, порядок | analyze, spec, plan, implement, advocate, unit-tests, visual, capture, deliver, close, cleanup, intake | - |
| [advocate](INDEX--advocate.md) | узел | задача-документ, факт-чек, адвокат на задаче без кода, возврат к этапу | договорённость, ограничение, порядок | analyze, spec, plan, implement, advocate, unit-tests, visual, capture, deliver, cleanup | - |
| [unit-tests](INDEX--unit-tests.md) | узел | возврат к этапу, гейт-команда проверки, отпечаток дерева, задача-документ, факт-чек | ограничение, порядок, гейт | analyze, spec, plan, implement, advocate, unit-tests, visual, deliver | - |
| [visual](INDEX--visual.md) | узел | возврат к этапу, графика в печатной версии, сверка локального артефакта | договорённость, ограничение, порядок | spec, plan, implement, advocate, unit-tests, visual, close, cleanup, intake | - |
| [capture](INDEX--capture.md) | узел | указатели вики, автопроход, длинная задача, архивные журналы | договорённость, порядок, ограничение | analyze, spec, plan, implement, advocate, capture, deliver, close, cleanup, intake | - |
| [deliver](INDEX--deliver.md) | узел | активная задача и гейт, гейт-команда проверки, отпечаток дерева, запись CLI в лог задачи | договорённость, гейт, побочный эффект | analyze, spec, plan, implement, advocate, unit-tests, capture, deliver, close, cleanup, intake | - |
| [close](INDEX--close.md) | узел | метки времени в журнале, остановы и вопросы, отложенная задача, open[] | договорённость | spec, plan, implement, visual, capture, deliver, close, cleanup, intake | - |
| [cleanup](INDEX--cleanup.md) | узел | активная задача и гейт, архивные журналы, изоляция плагина | договорённость, ограничение, побочный эффект | spec, plan, implement, advocate, visual, capture, deliver, close, cleanup, intake | - |
| [intake](INDEX--intake.md) | узел | профиль проекта, возврат к задаче, граница репозитория | договорённость, ограничение, гейт | analyze, spec, plan, implement, visual, capture, deliver, close, cleanup, intake | - |