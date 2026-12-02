# Расходы LLM-шлюза (LLMGate / LiteLLM)

Виджет внизу боковой панели: сколько потрачено по API-ключу и какой лимит (полоса заполнения, период бюджета). Работает с любым шлюзом [LiteLLM](https://docs.litellm.ai/) — запрашивает `GET <baseUrl>/key/info`. Ключ читается на стороне Host и в браузер не передаётся.

## Настройка

1. Укажите адрес своего шлюза в `cordis.patch.yml` (поле `baseUrl`, по умолчанию `http://localhost:4000`).
2. Положите API-ключ в `~/.dsh/.credentials.yaml`, секция `refs`:

   ```yaml
   refs:
     {
       LLMGATE_API_KEY: sk-xxxxxxxxxxxx
     }
   ```

   Имя ссылки можно поменять полем `credential` в `cordis.patch.yml`.
3. Перезапустите DSH.

## Установка

1. Скачайте репозиторий: `git clone https://github.com/ShaiderN/dsh-plugins.git` или **Code → Download ZIP** и распакуйте.
2. В DeepSeek Harness откройте **Plugins → Add plugin** и выберите папку `plugins/llmgate-spend-widget`.
   Можно и попросить агента в чате: «установи плагин из папки `<путь>/dsh-plugins/plugins/llmgate-spend-widget`».
3. Проверьте, что плагин появился и включён в **Plugins**.