# DSH plugins

A collection of plugins (bundles) for [DeepSeek Harness](https://github.com/deepseek-ai).

Набор плагинов для DeepSeek Harness. Каждый плагин лежит в своей папке в `plugins/`.

## Plugins / Плагины

### UI and Host plugins

| Plugin | Что делает |
|---|---|
| [chat-text-search](plugins/chat-text-search) | Поиск по тексту в текущем чате |
| [deepseek-balance-widget](plugins/deepseek-balance-widget) | Баланс кошелька DeepSeek-аккаунта в сайдбаре |
| [llmgate-spend-widget](plugins/llmgate-spend-widget) | Расход и бюджет ключа LiteLLM-шлюза в футере сайдбара |
| [dsh-notepad](plugins/dsh-notepad) | Простой блокнот в сайдбаре |
| [dsh-attention-notifier](plugins/dsh-attention-notifier) | Уведомления Windows, когда чат закончил работу или ждёт подтверждения/ответа, и мигание иконки (только Desktop, Windows) |
| [dsh-localforge](plugins/dsh-localforge) | Провайдер LLM для LM Studio / OpenAI- и Anthropic-совместимых локальных серверов (форк [orfeomorello/dsh-localforge](https://github.com/orfeomorello/dsh-localforge), MIT) |

### MCP connections

| Plugin | Сервер | Что нужно заполнить |
|---|---|---|
| [github-mcp](plugins/github-mcp) | официальный GitHub MCP (`api.githubcopilot.com/mcp`) | `GITHUB_PERSONAL_ACCESS_TOKEN` |
| [gitlab-mcp](plugins/gitlab-mcp) | `@zereight/mcp-gitlab` | `GITLAB_PERSONAL_ACCESS_TOKEN`, `GITLAB_API_URL` |
| [youtrack-mcp](plugins/youtrack-mcp) | встроенный MCP YouTrack | `YOUTRACK_TOKEN`, `YOUTRACK_URL` |
| [confluence-mcp](plugins/confluence-mcp) | `@aashari/mcp-server-atlassian-confluence` | `ATLASSIAN_API_TOKEN`, `ATLASSIAN_USER_EMAIL`, `ATLASSIAN_SITE_NAME` |
| [qase-mcp](plugins/qase-mcp) | `@qase/mcp-server` | `QASE_API_TOKEN` |
| [agent-desktop-mcp](plugins/agent-desktop-mcp) | [`agent-desktop`](https://github.com/vercel-labs/agent-desktop) (управление десктоп-приложениями) | — |

MCP bundles need Node.js (`npx`) on `PATH`, except github-mcp and youtrack-mcp, which connect over HTTP.

## Install / Установка

1. Скачайте репозиторий: `git clone https://github.com/ShaiderN/dsh-plugins.git` (или **Code → Download ZIP**).
2. Только для `dsh-localforge`: выполните `npm install --omit=dev` в папке `plugins/dsh-localforge`.
3. В DeepSeek Harness откройте **Plugins → Add plugin** и выберите папку нужного плагина, например `plugins/dsh-notepad`.
   Либо попросите агента: «установи плагин из папки `<путь>/plugins/dsh-notepad`».

Подробная инструкция (что нужно, где взять токен, как проверить) — в `README.md` внутри папки каждого плагина.

## Credentials / Секреты

Токены и адреса MCP-бандлы берут через `${credential:ИМЯ}`. Значение ищется в хранилище DSH
`~/.dsh/.credentials.yaml` (секция `refs`), а затем в переменных окружения с тем же именем:

```yaml
refs:
  {
    GITHUB_PERSONAL_ACCESS_TOKEN: github_pat_...,
    YOUTRACK_URL: https://youtrack.example.com,
    YOUTRACK_TOKEN: perm:...
  }
```

После изменения секретов перезапустите DSH или выключите и снова включите плагин.

### GitHub token

github.com → Settings → Developer settings → Personal access tokens → **Fine-grained tokens**:
Repository access — нужные репозитории (или All), Permissions — *Contents: Read and write*,
*Administration: Read and write* (для создания репозиториев), *Metadata: Read*.

## License

MIT, see [LICENSE](LICENSE). `dsh-localforge` keeps its own upstream MIT license.