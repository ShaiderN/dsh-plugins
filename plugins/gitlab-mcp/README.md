# GitLab

Подключает GitLab (gitlab.com или свой сервер) через MCP-сервер [`@zereight/mcp-gitlab`](https://www.npmjs.com/package/@zereight/mcp-gitlab). Агент получает инструменты `mcp__gitlab__*`: проекты, merge requests, issues, ветки, коммиты, файлы.

## Что нужно

- Node.js 18+ (`npx` в `PATH`); пакет сервера скачается при первом запуске.
- Personal Access Token GitLab: **User Settings → Access tokens**, scopes `api` (или `read_api` только для чтения).
- Адрес API вашего GitLab: `https://gitlab.com/api/v4` или `https://<ваш-gitlab>/api/v4`.

## Установка

1. Скачайте репозиторий: `git clone https://github.com/ShaiderN/dsh-plugins.git` или **Code → Download ZIP** и распакуйте.
2. В DeepSeek Harness откройте **Plugins → Add plugin** и выберите папку `plugins/gitlab-mcp`.
   Можно и попросить агента в чате: «установи плагин из папки `<путь>/dsh-plugins/plugins/gitlab-mcp`».
3. Проверьте, что плагин появился и включён в **Plugins**.

Чтобы подключить два разных GitLab, скопируйте папку, поменяйте в `package.json` поле `name`, а в `cordis.patch.yml` — `id`, `serverName` и имена credential-ов.

## Где хранить токены

Значения `${credential:ИМЯ}` из `cordis.patch.yml` берутся из хранилища DSH `~/.dsh/.credentials.yaml`
(Windows: `C:\Users\<вы>\.dsh\.credentials.yaml`), секция `refs`, а если там нет — из переменной окружения
с тем же именем. Добавьте в файл свои значения (это пример, не настоящие ключи):

```yaml
refs:
  {
    GITLAB_PERSONAL_ACCESS_TOKEN: glpat-xxxxxxxxxxxx,
    GITLAB_API_URL: https://gitlab.com/api/v4
  }
```

Если в `refs` уже есть другие записи, разделяйте их запятыми. После изменения файла перезапустите DSH
(или выключите и включите плагин в **Plugins**). Не вписывайте токены прямо в `cordis.patch.yml`.

## Проверка

В новом чате попросите агента вызвать любой инструмент сервера, например «покажи мой профиль в GitLab». Инструменты сервера называются `mcp__<сервер>__<инструмент>`.
