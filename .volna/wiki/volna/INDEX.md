# Указатель раздела volna

Указатель разбит по этапам: превышен порог объёма. Этап открывает только свой файл.

Маршрут выбирается по колонкам «предмет», «тип» и «описание»: открывать нужно один узел,
а не раздел. Подходит несколько - открывать по одному, начиная с ближайшего к задаче.

| Куда | Вид | Предмет | Тип | Этапы | Описание |
|---|---|---|---|---|---|
| [analyze](INDEX--analyze.md) | узел · 9 | подагенты во флоу, возврат к задаче, деление крупной работы | ограничение ×3, договорённость ×2, порядок ×2 | analyze, spec, plan, implement, advocate, unit-tests, capture, deliver, intake | - |
| [spec](INDEX--spec.md) | узел · 6 | деление крупной работы, контекст и модель шага, метки времени в журнале | договорённость ×5, порядок | analyze, spec, plan, implement, advocate, unit-tests, visual, deliver, close, cleanup, intake | - |
| [plan](INDEX--plan.md) | узел · 15 | автопроход, длинная задача, аргументы CLI плагина, где живёт состояние | ограничение ×6, порядок ×4, договорённость ×3 | analyze, spec, plan, implement, advocate, unit-tests, visual, capture, deliver, close, intake | - |
| [implement](INDEX--implement.md) | узел · 23 | метки времени в журнале, автопроход, длинная задача, адвокат на задаче без кода | ограничение ×7, порядок ×6, гейт ×3 | analyze, spec, plan, implement, advocate, unit-tests, visual, capture, deliver, close, intake | - |
| [advocate](INDEX--advocate.md) | узел · 8 | адвокат на задаче без кода, возврат к этапу, контекст и модель шага | договорённость ×2, ограничение ×2, порядок ×2 | analyze, spec, plan, implement, advocate, unit-tests, visual, deliver | - |
| [unit-tests](INDEX--unit-tests.md) | узел · 6 | возврат к этапу, метки времени в журнале, обновление плагина | ограничение ×3, порядок ×2, гейт | analyze, spec, plan, implement, advocate, unit-tests, visual, deliver | - |
| [visual](INDEX--visual.md) | узел · 4 | возврат к этапу, графика в печатной версии, сверка локального артефакта | договорённость, ограничение, порядок | spec, plan, implement, advocate, unit-tests, visual, close, cleanup, intake | - |
| [capture](INDEX--capture.md) | узел · 21 | автопроход, длинная задача, архивные журналы, возврат к задаче | порядок ×7, договорённость ×4, ограничение ×3 | analyze, plan, implement, capture, deliver, close, cleanup, intake | - |
| [deliver](INDEX--deliver.md) | узел · 8 | активная задача и гейт, ключи state.json, место этапа capture | гейт ×2, договорённость ×2, побочный эффект ×2 | analyze, spec, plan, implement, advocate, unit-tests, capture, deliver, close, cleanup, intake | - |
| [close](INDEX--close.md) | узел · 4 | метки времени в журнале, остановы и вопросы, профиль проекта | договорённость ×4 | spec, plan, implement, visual, capture, deliver, close, cleanup, intake | - |
| [cleanup](INDEX--cleanup.md) | узел · 4 | активная задача и гейт, архивные журналы, изоляция плагина | договорённость ×2, ограничение, побочный эффект | spec, visual, capture, deliver, close, cleanup, intake | - |
| [intake](INDEX--intake.md) | узел · 8 | профиль проекта, возврат к задаче, граница репозитория | договорённость ×3, гейт, ограничение | analyze, spec, plan, implement, visual, capture, deliver, close, cleanup, intake | - |