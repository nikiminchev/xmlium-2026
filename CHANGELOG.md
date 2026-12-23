# Changelog

## 0.2.0 — 2026-12-23
- **ARM ранър** (`src/arm.mjs`): един сценарий срещу множество независими драйвъри; съгласие = доказателство, разминаване = находка, докладвана по стъпка; изолирани променливи между отделните изпълнения.
- **mock2** (`src/drivers2.mjs`): втора, независимо написана имплементация на mock стъпките (обектен модел, без споделен код) — реален конкуриращ се експеримент: `--arm mock,mock2`.
- CLI: флаг `--arm` с чист изходен доклад и exit code по съгласие/разминаване.
- `examples/web_login.yaml`: реален Playwright сценарий (login на the-internet.herokuapp.com + screenshot).
- `examples/arm_hello.yaml`: ARM демонстрация.
- Тестове: 11 (4 нови за ARM: минимум два драйвъра, съгласие, докладване на разминаване, изолация на променливи).

## 0.1.0 — 2026-12-23
- Ядро без зависимости: минимален YAML-подсет парсер (блок mappings/sequences, скалари, коментари), интерпретатор на сценарии с променливи `${var}` и `as` записи.
- Драйвъри: `mock` (пълна in-memory имплементация), `http` (fetch: http_get/http_post с expect_status), `playwright` (goto/click/fill/expect_text/screenshot; изисква `npm i playwright`).
- CLI: `node src/cli.mjs scenario.yaml` с чист конзолен изход; `--markdown` генерира човешки изглед на сценария.
- 7 теста (node:test), всичките зелени; примерни сценарии: hello.yaml (mock), api_health.yaml (http).
