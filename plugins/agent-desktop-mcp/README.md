# Agent desktop

Подключает [agent-desktop](https://github.com/vercel-labs/agent-desktop): агент видит окна приложений через деревья доступности ОС и может кликать, печатать, делать скриншоты. Включён физический ввод (`--headed`): агент двигает реальную мышь и нажимает клавиши.

## Что нужно

- Windows или macOS, Node.js 18+ (`npx` в `PATH`). Пакет `agent-desktop@1.2.0` скачается при первом запуске.
- На macOS выдайте терминалу/DSH права Accessibility и Screen Recording.
- Токены не нужны.

## Установка

1. Скачайте репозиторий: `git clone https://github.com/ShaiderN/dsh-plugins.git` или **Code → Download ZIP** и распакуйте.
2. В DeepSeek Harness откройте **Plugins → Add plugin** и выберите папку `plugins/agent-desktop-mcp`.
   Можно и попросить агента в чате: «установи плагин из папки `<путь>/dsh-plugins/plugins/agent-desktop-mcp`».
3. Проверьте, что плагин появился и включён в **Plugins**.

## Важно

- Версия закреплена на 1.2.0: в 1.3.x на Windows без прав администратора не работают команды ввода (`lease_directory_untrusted`, upstream issue vercel-labs/agent-desktop#700).
- Чтобы агент не трогал мышь и клавиатуру, удалите строку `- --headed` в `cordis.patch.yml`.

## Проверка

В новом чате попросите агента вызвать любой инструмент сервера, например «покажи мой профиль в Agent desktop». Инструменты сервера называются `mcp__<сервер>__<инструмент>`.
