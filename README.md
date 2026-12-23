# xmlium-2026

**Декларативни функционални тестове: сценарий, който може да се прочете, одитира и изпълни от независими имплементации.**

**Автор:** Nikolay Minchev · **Съразработено с:** Vibe (Mistral AI, GLM) · **Старт:** 23.12.2026
Наследник на [xmlium](https://github.com/nikiminchev/xmlium) (2016, Selenium/JUnit, LGPL-3.0) — започнат от нулата, не като порт.

[![Language](https://img.shields.io/badge/lang-Български-blue)](#защо) [![Tests](https://img.shields.io/badge/tests-7%2F7-green)](#статус)

## Защо

Идеята на оригиналния xmlium е още по-актуална: тестът като **независим проверител** на системата, записан декларативно, така че не-програмист (аналитик, диспетчер, одитор) да може да го **прочете и одитира**.xmlium-2026 добавя принцип, липсващ през 2016: **ARM** — един и същ сценарий може да се изпълни от **конкуриращи се имплементации** (драйвъри), чиито резултати се сравняват. Сценарият е спецификацията; драйвърите се надлъгват.

Форматът е **YAML** (недвусмислен за парсване и diff-ове); Markdown е **генериран изглед** за хора, не формат (`--markdown`).

## Как изглежда

```yaml
name: hello
description: Opens a page, checks the title, stores and recalls a value.
driver: mock
steps:
  - step: open
    url: "https://example.org"
    as: page
  - step: check_title
    page: "${page}"
    expect: "Example"
```

```
$ node src/cli.mjs examples/hello.yaml
✔ hello — 6 steps in 0 ms (driver: mock)
  ✔ open
  ...
```

## Драйвъри

| Драйвър | Статус | Зависимости |
|---|---|---|
| `mock` | работещ, основа на тестовете | нула |
| `mock2` | работещ — **независима втора имплементация** (без споделен код с mock) | нула |
| `http` | работещ (API тестове през fetch) | нула (Node 18+) |
| `playwright` | реализиран, изисква `npm i playwright` | при ползване |

## ARM: един сценарий, конкуриращи се имплементации

Отличителният ход на xmlium-2026. Сценарият е спецификацията; **две независими имплементации го изпълняват и резултатите се сравняват**:

```
$ node src/cli.mjs examples/arm_hello.yaml --arm mock,mock2
ARM "arm-hello" — drivers: mock vs mock2
  mock: pass(4)
  mock2: pass(4)
  ✔ AGREE — independent implementations produced the same outcome
```

Съгласието е доказателство; разминаването е **находка, не срив** — докладва се по стъпка, с изходен код 1 (`src/arm.mjs`). `mock` и `mock2` са написани отделно (Map-базиран vs обектен модел) и не споделят код — минимален, но реален конкуриращ се експеримент.

Ядрото е **без нито една зависимост** (вкл. собвен YAML-подсет парсер, ~150 реда, напълно тестван). „Класические първе": докато задачата е решима класически, нищо по-тежко не се използва.

## Интерфейсът на драйвъра (ARM шевът)

```js
async execute(step, args) // -> резултат; хвърля при неуспех
```

Сценарият не знае кой го изпълнява. Втора, независима имплементация на същите стъпки се включва без промяна на сценарите — и това е сравнимият експеримент, вграден в самия инструмент.

## Структура

```
src/yaml.mjs         минимален YAML-подсет парсер
src/interpreter.mjs  сценарий → стъпки → драйвър; променливи ${var}
src/drivers.mjs      mock / http / playwright
src/drivers2.mjs     mock2 — независима втора имплементация (ARM)
src/arm.mjs          ARM ранър: сравнение на конкуриращи се изпълнения
src/cli.mjs          CLI: run, --arm, --markdown изглед
examples/            hello, api_health, arm_hello, web_login (Playwright)
test/                11 теста (node --test)
```

## Статус (честно)

Прототип, 2026-12-23 (v0.2.0): интерпретатор, 4 драйвъра (mock и mock2 независими, http; playwright деклариран), ARM ранър, 11 зелени теста. **Не е произвеждан като зрял продукт.** Изрично не се твърди новаторство: съседни инструменти (Karate, Gauge, Robot Framework, Selenide) правят декларативно тестване; отличието тук е ARM шевът и философската линия (тестът като независим проверител). Ограничения: YAML подмножество (без flow-синтаксис, котировки с блокове); дребен ${var} scope (глобален за сесията).

## Лиценз

MPL-2.0 (код). Виж LICENSE-NOTE.md.

## Why (EN)

Successor to xmlium (2016): declarative functional tests in YAML, runnable by competing independent driver implementations (ARM principle) — the test as an independent, human-auditable verifier of a system. Zero-dependency core; mock and HTTP drivers work now, Playwright driver declared. Prototype, 7/7 tests green; no novelty claims.
