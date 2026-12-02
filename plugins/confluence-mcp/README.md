# Confluence

Подключает Confluence через MCP-сервер [`@aashari/mcp-server-atlassian-confluence`](https://www.npmjs.com/package/@aashari/mcp-server-atlassian-confluence). Агент получает инструменты `mcp__confluence__conf_get/post/put/patch/delete` для страниц, пространств, поиска (CQL), комментариев и вложений.

## Что нужно

- Node.js 18+ (`npx` в `PATH`).
- API-токен: для Atlassian Cloud — [id.atlassian.com → Security → API tokens](https://id.atlassian.com/manage-profile/security/api-tokens); для Server/Data Center — Personal Access Token в профиле Confluence.
- Адрес Confluence и e-mail учётной записи.

## Установка

1. Скачайте репозиторий: `git clone https://github.com/ShaiderN/dsh-plugins.git` или **Code → Download ZIP** и распакуйте.
2. В DeepSeek Harness откройте **Plugins → Add plugin** и выберите папку `plugins/confluence-mcp`.
   Можно и попросить агента в чате: «установи плагин из папки `<путь>/dsh-plugins/plugins/confluence-mcp`».
3. Проверьте, что плагин появился и включён в **Plugins**.

## Где хранить токены

Значения `${credential:ИМЯ}` из `cordis.patch.yml` берутся из хранилища DSH `~/.dsh/.credentials.yaml`
(Windows: `C:\Users\<вы>\.dsh\.credentials.yaml`), секция `refs`, а если там нет — из переменной окружения
с тем же именем. Добавьте в файл свои значения (это пример, не настоящие ключи):

```yaml
refs:
  {
    ATLASSIAN_SITE_NAME: https://your-company.atlassian.net,
    ATLASSIAN_USER_EMAIL: you@example.com,
    ATLASSIAN_API_TOKEN: xxxxxxxxxxxx
  }
```

Если в `refs` уже есть другие записи, разделяйте их запятыми. После изменения файла перезапустите DSH
(или выключите и включите плагин в **Plugins**). Не вписывайте токены прямо в `cordis.patch.yml`.

## Cloud или Server

В `cordis.patch.yml` стоит `ATLASSIAN_BASE_PATH: '/rest/api'` — это для Confluence Server/Data Center. Для Atlassian Cloud удалите эту строку.

## Проверка

В новом чате попросите агента вызвать любой инструмент сервера, например «покажи мой профиль в Confluence». Инструменты сервера называются `mcp__<сервер>__<инструмент>`.
