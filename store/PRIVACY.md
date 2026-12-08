# Политика конфиденциальности — Page Screenshot

*English version below.*

Расширение **Page Screenshot** не собирает, не передаёт и не продаёт никаких данных. У расширения нет собственных серверов, оно не делает сетевых запросов, не содержит аналитики, телеметрии и рекламы и не загружает удалённый код.

## Что хранится и где

- **Скриншоты.** Создаются и обрабатываются только локально в вашем браузере. Они не отправляются ни разработчику, ни третьим лицам.
- **История скриншотов.** Хранится только локально в базе браузера (IndexedDB) на вашем устройстве. Для каждой записи сохраняются само изображение, время съёмки, адрес и заголовок страницы. Эти данные нигде, кроме вашего браузера, не хранятся и не передаются. Количество записей задаётся в настройках (по умолчанию 100, 0 — не хранить историю). Записи можно удалить по одной или все сразу; при удалении расширения данные удаляются вместе с ним.
- **Настройки** (формат, качество, тема, шаблон имени файла и т. п.). Хранятся в `chrome.storage.sync`: если в Chrome включена синхронизация, настройки синхронизируются средствами вашего аккаунта Google между вашими устройствами. Разработчику они недоступны. Скриншоты и история в синхронизацию не попадают.

## Разрешения

Разрешения используются исключительно для съёмки, просмотра, копирования и сохранения скриншотов по действию пользователя (клик по иконке, пункт меню или горячая клавиша):

- `activeTab`, `scripting` — доступ к текущей вкладке и подготовка страницы к съёмке (скрытие полос прокрутки и закреплённых элементов, прокрутка для склейки);
- `debugger` — съёмка через Chrome DevTools Protocol; подключается только на время съёмки;
- `storage` — настройки;
- `contextMenus` — пункты меню на иконке расширения;
- `downloads` — сохранение скриншота в файл;
- `clipboardWrite` — копирование скриншота в буфер обмена;
- `notifications` — уведомление об ошибке съёмки.

Содержимое страниц используется только для создания скриншота по вашему запросу и не передаётся за пределы вашего устройства.

Контакт: glave748@gmail.com

---

# Privacy Policy — Page Screenshot

The **Page Screenshot** extension does not collect, transmit or sell any data. It has no servers of its own, makes no network requests, contains no analytics, telemetry or advertising, and does not load remote code.

## What is stored and where

- **Screenshots.** Created and processed locally in your browser only. They are never sent to the developer or to third parties.
- **Screenshot history.** Stored only locally in the browser database (IndexedDB) on your device. Each entry contains the image, the capture time, and the page URL and title. This data is not stored anywhere except your browser and is never transmitted. The number of entries is set in the settings (100 by default, 0 disables history). Entries can be deleted individually or all at once; uninstalling the extension removes the data with it.
- **Settings** (format, quality, theme, filename template, etc.). Stored in `chrome.storage.sync`: if Chrome sync is enabled, settings are synchronized between your devices by your Google account. They are not accessible to the developer. Screenshots and history are not synchronized.

## Permissions

Permissions are used solely to capture, view, copy and save screenshots upon a user action (clicking the icon, a menu item or a keyboard shortcut):

- `activeTab`, `scripting` — access to the current tab and preparing the page for capture (hiding scrollbars and fixed elements, scrolling for stitching);
- `debugger` — capture via Chrome DevTools Protocol; attached only for the duration of a capture;
- `storage` — settings;
- `contextMenus` — items in the extension icon menu;
- `downloads` — saving a screenshot to a file;
- `clipboardWrite` — copying a screenshot to the clipboard;
- `notifications` — a notification when a capture fails.

Page content is used only to create a screenshot at your request and never leaves your device.

Contact: glave748@gmail.com
