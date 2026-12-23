# Changelog

## 0.1.0 — 2026-12-23
- Ядро без зависимости: минимален YAML-подсет парсер (блок mappings/sequences, скалари, коментари), интерпретатор на сценарии с променливи `${var}` и `as` записи.
- Драйвъри: `mock` (пълна in-memory имплементация), `http` (fetch: http_get/http_post с expect_status), `playwright` (goto/click/fill/expect_text/screenshot; изисква `npm i playwright`).
- CLI: `node src/cli.mjs scenario.yaml` с чист конзолен изход; `--markdown` генерира човешки изглед на сценария.
- 7 теста (node:test), всичките зелени; примерни сценарии: hello.yaml (mock), api_health.yaml (http).
