# GitHub

Подключает официальный [GitHub MCP Server](https://github.com/github/github-mcp-server) (хостинг GitHub, `https://api.githubcopilot.com/mcp/`). Агент получает инструменты `mcp__github__*`: профиль, репозитории, файлы, ветки, коммиты, релизы, теги.

## Что нужно

- GitHub Personal Access Token. Создать: github.com → **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**.
  - *Repository access*: нужные репозитории или **All repositories**.
  - *Permissions → Repository*: **Contents: Read and write**, **Metadata: Read**; для создания репозиториев ещё **Administration: Read and write**.
  - Можно и Classic token со scope `repo`.
- Node.js не нужен: подключение идёт по HTTP.

## Установка

1. Скачайте репозиторий: `git clone https://github.com/ShaiderN/dsh-plugins.git` или **Code → Download ZIP** и распакуйте.
2. В DeepSeek Harness откройте **Plugins → Add plugin** и выберите папку `plugins/github-mcp`.
   Можно и попросить агента в чате: «установи плагин из папки `<путь>/dsh-plugins/plugins/github-mcp`».
3. Проверьте, что плагин появился и включён в **Plugins**.

## Где хранить токены

Значения `${credential:ИМЯ}` из `cordis.patch.yml` берутся из хранилища DSH `~/.dsh/.credentials.yaml`
(Windows: `C:\Users\<вы>\.dsh\.credentials.yaml`), секция `refs`, а если там нет — из переменной окружения
с тем же именем. Добавьте в файл свои значения (это пример, не настоящие ключи):

```yaml
refs:
  {
    GITHUB_PERSONAL_ACCESS_TOKEN: github_pat_xxxxxxxxxxxx
  }
```

Если в `refs` уже есть другие записи, разделяйте их запятыми. После изменения файла перезапустите DSH
(или выключите и включите плагин в **Plugins**). Не вписывайте токены прямо в `cordis.patch.yml`.

## Настройка набора инструментов

В `cordis.patch.yml` заголовок `X-MCP-Toolsets: 'context,repos'` включает только профиль и работу с репозиториями. Чтобы добавить issues и pull requests, укажите, например, `'context,repos,issues,pull_requests'`. Полный список наборов есть в [документации сервера](https://github.com/github/github-mcp-server/blob/main/docs/remote-server.md).

## Проверка

В новом чате попросите агента вызвать любой инструмент сервера, например «покажи мой профиль в GitHub». Инструменты сервера называются `mcp__<сервер>__<инструмент>`.
