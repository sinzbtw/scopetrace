[English](README.md) | **Русский**

# ScopeTrace

[![CI](https://github.com/sinzbtw/scopetrace/actions/workflows/ci.yml/badge.svg)](https://github.com/sinzbtw/scopetrace/actions/workflows/ci.yml) [![npm](https://img.shields.io/npm/v/%40nesinz%2Fscopetrace)](https://www.npmjs.com/package/@nesinz/scopetrace)

Локальный статический анализ **scopes GitHub OAuth Apps**, **read/write permissions GitHub Apps** и **Google OAuth scopes (Gmail, Drive, Calendar)** в JavaScript и TypeScript. Сопоставление объявленных прав с поддерживаемыми API-операциями: позиции в коде, обоснования и официальная документация.

[Лицензия MIT](LICENSE) · Node.js 22+ · Версия 0.7.0

<a name="установка"></a>

## Быстрый старт

Пакет называется [`@nesinz/scopetrace`](https://www.npmjs.com/package/@nesinz/scopetrace), команда — `scopetrace`. Запуск без глобальной установки:

~~~sh
npm exec --yes --ignore-scripts --package=@nesinz/scopetrace@0.7.0 -- scopetrace --version
~~~

В пустом каталоге создайте `scopetrace.config.json`:

~~~json
{
  "provider": "github-oauth",
  "declaredScopes": [],
  "include": ["src/**/*.js"]
}
~~~

Сохраните пример в `src/app.js`. Для проверки запускать его не нужно:

~~~js
import { Octokit } from '@octokit/rest';
const github = new Octokit();
github.rest.users.listEmailsForAuthenticatedUser();
~~~

Из каталога с конфигурацией запустите:

~~~sh
npm exec --yes --ignore-scripts --package=@nesinz/scopetrace@0.7.0 -- scopetrace scan --fail-on medium
~~~

Отчёт покажет `insufficient` для `GET /user/emails` в `src/app.js:3:1`. Код завершения — `1`. Добавьте `"user:email"` в `declaredScopes` и повторите команду. Результат меняется на `observed`, код завершения — `0`. Токен и установка Octokit для примера не нужны.

Для постоянной команды установите пакет через `npm install --global --ignore-scripts @nesinz/scopetrace`. Для сборки из checkout используйте Node.js 22.13+ либо актуальные 24/26, затем `npm ci --ignore-scripts` и `npm run build`.

В своём приложении создайте стартовую конфигурацию через `scopetrace init`, `scopetrace init --provider github-app` или `scopetrace init --provider google-oauth`. Укажите объявления прав и область сканирования. См. [GitHub Apps](docs/github-apps.md), [Google OAuth](docs/google-oauth.ru.md), [сравнение веток и PR](docs/comparison.ru.md) и [экспорт SARIF](docs/sarif.ru.md).

## Зачем нужен ScopeTrace

Объявления OAuth-разрешений нередко переживают функции, которым они нужны. ScopeTrace даёт воспроизводимые основания для исследования широких и недостающих прав без загрузки исходников на сервер и без токена. Анализ не доказывает, что разрешение можно безопасно удалить.

Это независимый проект, не связанный с другими продуктами под названием ScopeTrace.

## Возможности

- AST-анализ JS/JSX/TS/TSX через TypeScript Compiler API.
- Импортированные конструкторы Octokit, алиасы, CommonJS-деструктуризация, REST-методы и литеральные request-маршруты.
- Именованные импорты общих Octokit-клиентов из другого выбранного файла с указанием места вызова в отчёте.
- Глобальный fetch со статическими GitHub URL и HTTP-методами.
- Отдельные каталоги: 13 правил GitHub OAuth, 26 правил GitHub Apps и 22 правила Google OAuth, включая условия доступа и категории scopes с датами проверки.
- Файл/строка/столбец, стабильные ID, обоснование, уверенность и документация.
- Терминальные, JSON-, Markdown- и SARIF 2.1.0-отчёты; пороги CI с учётом уверенности и workflow GitHub Code Scanning.
- Сравнение объявленных прав в ветках/PR с предупреждениями о повышении доступа и порогами ревью.
- Локальный обход с лимитами, исключением файлов секретов и пропуском ссылок/junctions.

## Ограничения анализа

Выберите **github-oauth**, **github-app** или **google-oauth**. Это отдельные модели; для Google поддерживаются Gmail v1, Drive v3 и Calendar v3. Fine-grained PAT и YAML-права GitHub Actions не моделируются и не переводятся в другие разрешения.

При сканировании GitHub поддерживается прямой именованный импорт `import { github } from './github.js'`, если в выбранном модуле объявлено `export const github = new Octokit()`. Указывайте расширение в относительном пути. В TypeScript импорт с `.js` также может ссылаться на однозначный исходник `.ts` или `.tsx`. Оба файла должны входить в область сканирования. Для распознанного общего клиента с собственным транспортом или видимыми изменениями через отслеживаемые алиасы отчёт выдаёт unknown.

В остальных случаях анализ разрешает поддерживаемые const-алиасы и литералы в пределах файла. Импорты без расширения, реэкспорты, алиасы путей, default-импорты, фабрики, обёртки, динамические шаблоны, GraphQL, другие HTTP-клиенты и помощники пагинации вне области анализа. Динамические цели fetch отмечаются как кандидаты, которые могут обращаться к другому провайдеру.

Каждый обнаруженный вызов сравнивается с одной моделью авторизации и одним набором объявленных прав. Анализ не отслеживает токены, не проверяет достижимость, содержимое ответов, выданные права, доступ пользователя, SSO и политики организаций. Распознаваемые собственные транспорты/base URL Octokit дают unknown. Видимость репозитория не угадывается.

Возможный избыток всегда имеет низкую уверенность. Перед сокращением прав проверьте исключения, unknown-вызовы и поведение приложения. Полнота обхода означает обработку выбранных файлов в пределах лимитов, а не исследование всего поведения приложения.

## Конфигурация

`init` создаёт новый `scopetrace.config.json` без перезаписи. Это только данные JSON:

```json
{
  "provider": "github-oauth",
  "declaredScopes": ["user:email", "repo", "workflow"],
  "include": ["src/**/*.{js,jsx,ts,tsx}"],
  "exclude": ["**/*.test.*", "**/*.spec.*"],
  "repositoryVisibility": "unknown",
  "limits": {
    "maxFiles": 2000,
    "maxFileBytes": 524288,
    "maxTotalBytes": 20971520,
    "maxEntries": 50000,
    "maxDepth": 32
  }
}
```

Неизвестные ключи/провайдеры, неправильные лимиты и шаблоны с выходом из каталога отклоняются. На всех платформах используйте относительные glob-шаблоны с прямыми слешами. Конфигурация — JSON внутри корня размером не более 64 КиБ. Неизвестные названия scopes дают unknown-находки без вывода значений.

Конфигурация читается через один проверенный файловый дескриптор с ограниченным буфером; обнаруженные подмена, увеличение и усечение файла во время чтения отклоняются. Scan по-прежнему предполагает стабильную копию проекта: эти проверки не являются OS sandbox против конкурентного изменения файловой системы.

Видимость: unknown (по умолчанию), public или private. Явное значение — ваше утверждение о **всех моделируемых чтениях репозиториев** в запуске. Для разной видимости используйте отдельные проверки. Публичное чтение не обосновывает scope; моделируемое приватное требует repo со средней уверенностью, поскольку видимость задана пользователем. Без утверждения получается unknown.

Без include/exclude выбираются все поддерживаемые расширения, кроме test/spec-файлов. Стартовая конфигурация ограничена src/. Зависимости, данные VCS, результаты сборки, файлы окружения и имена приватных ключей исключаются независимо от include.

## Команды

| Команда | Назначение |
| --- | --- |
| `scopetrace init` | Создать стартовую конфигурацию |
| `scopetrace scan` | Проверить текущий рабочий каталог |
| `scopetrace scan --config custom.json` | Другой JSON внутри корня |
| `scopetrace scan --format text\|json\|markdown\|sarif` | Выбрать формат |
| `scopetrace scan --output report.json` | Создать новый файл отчёта |
| `scopetrace scan --fail-on high` | Блокировать достаточно уверенную нехватку прав |
| `scopetrace scan --fail-on-unknown` | Требовать ревью находок `unknown` или неполного анализа |
| `scopetrace rules` | OAuth-правила, альтернативы, условия и источники |
| `scopetrace init --provider github-app` | Создать конфигурацию App permissions |
| `scopetrace rules --provider github-app` | Правила App permissions и источники |
| `scopetrace init --provider google-oauth` | Создать конфигурацию Google URI-scopes |
| `scopetrace rules --provider google-oauth` | Правила Gmail/Drive/Calendar и категории scopes |
| `scopetrace --help / --version` | Справка/версия |

Выходной файл не должен существовать; родительские каталоги должны существовать и не разрешаться через ссылки. JSON/SARIF stdout содержит только отчёт, ошибки идут в stderr.

Код `0` означает, что заданные условия блокировки не сработали. `--fail-on` возвращает `1`, если найдена нехватка прав со средней или высокой уверенностью и достигнут порог `info`, `low`, `medium` или `high`. `--fail-on-unknown` возвращает `1`, если есть находка `unknown` или `analysis.complete` равен `false`. Флаги действуют независимо, а отчёт записывается до выхода с кодом `1`. Ошибка выполнения или конфигурации возвращает `2`. Возможный избыток прав требует ручной проверки.

## Пример из исходного checkout

```ts
import { Octokit as GitHub } from '@octokit/rest';
const api = new GitHub({ auth: process.env.GITHUB_TOKEN });
api.rest.users.listEmailsForAuthenticatedUser(); // user:email либо более широкий user
api.request('DELETE /repos/{owner}/{repo}', {
  owner: 'example', repo: 'sample'
}); // delete_repo; одного repo недостаточно
fetch('https://api.github.com/repos/example/sample');
// public: без scope; private: repo; видимость не задана: unknown
```

Правила также охватывают запись email (user), подписку/отписку (user:follow), запись gist (gist), публичное чтение пользователей/gist и чтение содержимого репозитория. См. [правила](docs/rules.md). Распознавание не доказывает выполнение или успех операции.

После сборки запустите встроенный пример:

```sh
cd tests/fixtures/basic
node ../../../dist/cli/main.js scan --format json --fail-on high
```

Он возвращает **1**: объявлены user:email и workflow, но удаление репозитория требует delete_repo.

## Пример отчёта

```text
[insufficient/high/high] ST-<stable-hash> src/app.ts:4:1 DELETE /repos/{owner}/{repo}
  Deleting a repository requires delete_repo and repository administration access.
  Rule: gh.repo.delete
```

ID показан схематично: реальные значения зависят от позиции и идентичности операции. OAuth JSON сохраняет schemaVersion 1.0.0 ([схема](schemas/report.schema.json)); App-отчёты используют 2.0.0 ([схема](schemas/github-app-report.schema.json)). Поля analysis, operations и findings включают альтернативы, документацию и уверенность; App-находки содержат объявленный, необходимый и предлагаемый уровни. Google-отчёты используют schemaVersion 3.0.0 ([схема](schemas/google-oauth-report.schema.json)), scopeAssessments и условные альтернативы. Markdown экспортирует те же находки для ревью.

Категории: observed, possibly_excessive, insufficient, unknown, not_applicable.

## CI/CD

Чтобы блокировать CI при уверенной нехватке прав уровня `high`, находках `unknown` или неполном анализе, запустите `scopetrace scan --fail-on high --fail-on-unknown`.

[CI](.github/workflows/ci.yml) проверяет Windows/Linux на Node.js 22/24/26: типизацию, ESLint, unit/integration-тесты с покрытием, сборку и запуск/gate собранного CLI для всех трёх моделей. Права ограничены чтением, Actions закреплены по SHA.

[CodeQL](https://github.com/sinzbtw/scopetrace/blob/main/.github/workflows/codeql.yml) проверяет JavaScript/TypeScript набором security-extended при push в main, в pull requests и еженедельно, без установки зависимостей и запуска кода проекта. Синтетические fixtures и генерируемые каталоги исключены. Результаты видны в GitHub Code Scanning вместе с собственными отчётами ScopeTrace о правах.

[Dependabot](https://github.com/sinzbtw/scopetrace/blob/main/.github/dependabot.yml) проверяет npm-зависимости и GitHub Actions каждый понедельник. Minor/patch-обновления npm группируются, пакеты Vitest обновляются вместе, остальные major-обновления npm получают отдельные PR. Major-обновления версий TypeScript и @types/node исключены: миграции Compiler API требуют отдельной проверки, а типы Node соответствуют минимальному поддерживаемому runtime. Обновления Actions и исправления уязвимостей имеют свои группы. Обновления требуют ревью и успешных проверок; автоматического слияния нет.

Для стороннего репозитория соберите исходники на проверенном **полном SHA коммита** и запустите CLI против своей копии. [Пример gate с правами чтения](examples/github-actions.yml) и [пример Code Scanning](examples/github-code-scanning.yml) закрепляют проверенные коммиты реализации. Меняйте pin после ревью. Оба отдельно собирают закреплённый анализатор и проверяют исходники приложения.

## SARIF и аннотации Pull Requests

В этом репозитории [Code Scanning](.github/workflows/code-scanning.yml) также проверяет собственный src/ с явной конфигурацией GitHub OAuth; обычный CI тестирует экспорт всех провайдеров.

Экспорт: `scopetrace scan --format sarif --output report.sarif`. Скопируйте [workflow Code Scanning](examples/github-code-scanning.yml) в .github/workflows приложения и сохраните его конфигурацию. Отчёт загружается до проверки порога; инструмент собирается отдельно на проверенном коммите.

Все три провайдера сохраняют уверенность, альтернативы и метаданные GitHub Apps/Google. Возможный избыток и unknown остаются заметками для ревью; observed/not_applicable сохраняются как метаданные без alerts. Позиции API-вызовов могут давать аннотации в добавленных/изменённых строках PR; находки без вызова привязаны к файлу конфигурации целиком. [Руководство SARIF](docs/sarif.ru.md) описывает соответствия, fingerprints, права, fork PR, категории и доступность Code Scanning.

## Изменения прав между ветками и Pull Requests

Новая команда compare сравнивает закоммиченные объявления, не переключая ветки и не исполняя их код:

~~~sh
scopetrace compare --base origin/main --head HEAD --merge-base --format markdown
scopetrace compare --base origin/main --head HEAD --merge-base --fail-on medium --fail-on-unknown
~~~

Отчёт различает добавленные, расширенные, сокращённые, удалённые, эквивалентные и неопределённые привилегии всех трёх провайдеров. Read → write и документированные широкие scopes дают предупреждение о повышении доступа; избыточный scope — нет. Для JSON используется отдельная схема permission-diff 1.0.0. Прежние форматы и пороги scan сохраняются. [PR-workflow](examples/github-permission-diff.yml) прикладывает отчёт к summary проверки и требует ревью при повышениях/неопределённости, используя только права чтения. [Руководство сравнения](docs/comparison.ru.md) описывает --pr, явное получение истории и границы анализа объявлений.

## npm-релизы

[Workflow Trusted Publishing](https://github.com/sinzbtw/scopetrace/blob/main/.github/workflows/npm-publish.yml) использует GitHub OIDC и provenance без npm-токена в Secrets. Публикации предшествуют тесты/сборка/аудит и установка точного архива. Ручной запуск по умолчанию — dry-run; стабильные GitHub Releases запускают автоматическую публикацию с обязательными проверками. [Выпуск версий для сопровождающих](docs/publishing.ru.md).

## Разработка и тесты

```sh
npm ci --ignore-scripts
npm run check
npm run smoke
npm run package:check
npm audit --audit-level=moderate
```

Check запускает типизацию, линтер, тесты с покрытием и сборку. Проверяются алиасы, затенение имён, переопределения маршрутов, необычный синтаксис, приватность, вложенность scopes, отчёты, коды выхода, лимиты, порядок и ссылки. Пороги покрытия: 85% строк/инструкций/функций и 75% ветвей. Исключена только маленькая точка входа процесса. Ошибки разбора враждебных исходников дают unknown-уведомления.

## Безопасность и приватность

Сканирование не требует токена, не обращается к сети, не загружает модули/скрипты проекта и не меняет исходники. Отчёты содержат относительные имена файлов и шаблоны операций; фрагменты кода, тела запросов, произвольные сегменты URL, query-значения и заголовки исключены. Имена файлов и известные объявленные scopes/permissions остаются видимыми. Google-отчёты хранят только категориальные факты параметров: адреса, ID ресурсов, поисковые значения, auth-строки и тела не сохраняются. Категория scope не доказывает обязанности verification для конкретного приложения.

Ссылки/junctions пропускаются; проверяются реальные пути, идентичность обычных файлов и лимиты байтов. Это защита от статического недоверенного репозитория, а не локального процесса, одновременно подменяющего файловую систему. Не меняйте проверяемую копию во время анализа. Модель угроз и приватное сообщение об уязвимостях: [SECURITY.md](SECURITY.md).

## Участие в проекте

Читайте [CONTRIBUTING.md](CONTRIBUTING.md), [архитектуру](docs/architecture.md) и [сопровождение правил](docs/rules.md). Для новых соответствий нужны официальные OAuth-источники и регрессионные тесты. Участие регулируется [кодексом поведения](CODE_OF_CONDUCT.md).

## Лицензия

[MIT](LICENSE).
