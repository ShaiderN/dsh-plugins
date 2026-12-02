# Qase

Подключает систему управления тестами [Qase](https://qase.io) через официальный MCP-сервер [`@qase/mcp-server`](https://www.npmjs.com/package/@qase/mcp-server). Агент получает инструменты `mcp__qase__*`: проекты, сьюты, тест-кейсы, прогоны, результаты, дефекты, QQL-поиск.

## Что нужно

- Node.js 18+ (`npx` в `PATH`).
- API-токен Qase: **Workspace → Apps → API tokens** (или профиль → API tokens).

## Установка

1. Скачайте репозиторий: `git clone https://github.com/ShaiderN/dsh-plugins.git` или **Code → Download ZIP** и распакуйте.
2. В DeepSeek Harness откройте **Plugins → Add plugin** и выберите папку `plugins/qase-mcp`.
   Можно и попросить агента в чате: «установи плагин из папки `<путь>/dsh-plugins/plugins/qase-mcp`».
3. Проверьте, что плагин появился и включён в **Plugins**.

## Где хранить токены

Значения `${credential:ИМЯ}` из `cordis.patch.yml` берутся из хранилища DSH `~/.dsh/.credentials.yaml`
(Windows: `C:\Users\<вы>\.dsh\.credentials.yaml`), секция `refs`, а если там нет — из переменной окружения
с тем же именем. Добавьте в файл свои значения (это пример, не настоящие ключи):

```yaml
refs:
  {
    QASE_API_TOKEN: xxxxxxxxxxxx
  }
```

Если в `refs` уже есть другие записи, разделяйте их запятыми. После изменения файла перезапустите DSH
(или выключите и включите плагин в **Plugins**). Не вписывайте токены прямо в `cordis.patch.yml`.

## Проверка

В новом чате попросите агента вызвать любой инструмент сервера, например «покажи мой профиль в Qase». Инструменты сервера называются `mcp__<сервер>__<инструмент>`.
