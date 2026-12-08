# Данные для карточки в Chrome Web Store

**Название:** Page Screenshot
**Категория:** Productivity (Инструменты)
**Язык по умолчанию:** Русский (есть английская локализация)

## Краткое описание (до 132 символов, берётся из manifest)
Скриншот страницы в разрешении монитора: без курсора и hover-эффектов, с просмотром, копированием и сохранением.

## Подробное описание (RU)
Page Screenshot делает чёткие скриншоты страниц в реальном разрешении вашего монитора — без курсора, hover-эффектов и артефактов.

• Вся страница или видимая область
• Два способа съёмки: CDP (быстро и точно) и прокрутка со склейкой
• Просмотр с зумом, обрезка, информация о файле
• История последних скриншотов
• Копирование в буфер обмена и сохранение в PNG, JPEG, WebP и PDF
• Шаблон имени файла, автокопирование и автосохранение
• Горячие клавиши: Alt+Shift+F — вся страница, Alt+Shift+V — видимая область
• Тема оформления: системная, светлая или тёмная. Всё работает локально, данные никуда не отправляются.

## Description (EN)
Capture crisp page screenshots at your monitor's real resolution — no cursor, no hover effects.

• Full page or visible area
• Two capture methods: CDP (fast, precise) and scroll-and-stitch
• Viewer with zoom, crop and file info
• History of recent screenshots
• Copy to clipboard; save as PNG, JPEG, WebP or PDF
• Filename template, auto-copy and auto-save
• Shortcuts: Alt+Shift+F full page, Alt+Shift+V visible area
• Theme: system, light or dark. Everything runs locally; no data leaves your browser.

## Вкладка «Конфиденциальность» (Privacy practices)

**Single purpose:** Создание скриншотов веб-страниц (вся страница или видимая область) с последующим просмотром, обрезкой, копированием и сохранением.

**Обоснование разрешений:**
- `activeTab` — доступ к текущей вкладке только после действия пользователя (клик по иконке / горячая клавиша).
- `scripting` — временное скрытие полос прокрутки/липких элементов и прокрутка страницы для съёмки способом «склейка».
- `debugger` — съёмка через Chrome DevTools Protocol (Page.captureScreenshot) для точного снимка всей страницы в нативном разрешении. Используется только на время съёмки, затем отключается.
- `storage` — сохранение пользовательских настроек.
- `contextMenus` — пункты меню на иконке расширения (снять страницу / видимую область / настройки).
- `downloads` — сохранение готового скриншота в файл.
- `clipboardWrite` — копирование скриншота в буфер обмена.
- `notifications` — уведомление об ошибке съёмки (например, на служебных страницах).

**Remote code:** не используется.
**Данные пользователя:** не собираются. Отметьте, что данные не продаются, не используются не по назначению и не передаются третьим лицам.
**Privacy policy URL:** https://github.com/Hir1kk/page-screenshot/blob/main/store/PRIVACY.md
