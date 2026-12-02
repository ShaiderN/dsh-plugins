# YouTrack

Подключает YouTrack через его встроенный MCP-эндпоинт `<адрес YouTrack>/mcp` (Streamable HTTP, без локальных программ). Агент получает инструменты `mcp__youtrack__*`: поиск и создание задач, комментарии, поля, учёт времени.

## Что нужно

- YouTrack 2025.2+ с включённым MCP.
- Permanent token: **профиль → Account Security → Tokens → New token**, scope YouTrack.
- Адрес вашего YouTrack без слеша в конце, например `https://youtrack.example.com`.

## Установка

1. Скачайте репозиторий: `git clone https://github.com/ShaiderN/dsh-plugins.git` или **Code → Download ZIP** и распакуйте.
2. В DeepSeek Harness откройте **Plugins → Add plugin** и выберите папку `plugins/youtrack-mcp`.
   Можно и попросить агента в чате: «установи плагин из папки `<путь>/dsh-plugins/plugins/youtrack-mcp`».
3. Проверьте, что плагин появился и включён в **Plugins**.

## Где хранить токены

Значения `${credential:ИМЯ}` из `cordis.patch.yml` берутся из хранилища DSH `~/.dsh/.credentials.yaml`
(Windows: `C:\Users\<вы>\.dsh\.credentials.yaml`), секция `refs`, а если там нет — из переменной окружения
с тем же именем. Добавьте в файл свои значения (это пример, не настоящие ключи):

```yaml
refs:
  {
    YOUTRACK_URL: https://youtrack.example.com,
    YOUTRACK_TOKEN: perm-xxxxxxxxxxxx
  }
```

Если в `refs` уже есть другие записи, разделяйте их запятыми. После изменения файла перезапустите DSH
(или выключите и включите плагин в **Plugins**). Не вписывайте токены прямо в `cordis.patch.yml`.

## Проверка

В новом чате попросите агента вызвать любой инструмент сервера, например «покажи мой профиль в YouTrack». Инструменты сервера называются `mcp__<сервер>__<инструмент>`.
