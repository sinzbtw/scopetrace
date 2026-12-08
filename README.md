**English** · [Русский](README.ru.md)

# ScopeTrace

Review OAuth scopes and GitHub App permissions in JavaScript and TypeScript. `scan` connects supported API calls to the permissions they need. `compare` shows which committed permission declarations changed between Git refs or in a pull request.

[![CI](https://github.com/sinzbtw/scopetrace/actions/workflows/ci.yml/badge.svg)](https://github.com/sinzbtw/scopetrace/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/%40nesinz%2Fscopetrace)](https://www.npmjs.com/package/@nesinz/scopetrace)

Node.js 22+ · [MIT license](LICENSE) · Local analysis without credentials

<a name="install"></a>

## Quick start

Run [@nesinz/scopetrace](https://www.npmjs.com/package/@nesinz/scopetrace) from npm without installing it globally:

~~~sh
npm exec --yes --ignore-scripts --package=@nesinz/scopetrace@0.7.0 -- scopetrace --version
~~~

In an empty directory, create `scopetrace.config.json`:

~~~json
{
  "provider": "github-oauth",
  "declaredScopes": [],
  "include": ["src/**/*.js"]
}
~~~

Create `src/app.js`. This file is input to the scanner. You only need to save it:

~~~js
import { Octokit } from '@octokit/rest';
const github = new Octokit();
github.rest.users.listEmailsForAuthenticatedUser();
~~~

From the directory that contains the config, run:

~~~sh
npm exec --yes --ignore-scripts --package=@nesinz/scopetrace@0.7.0 -- scopetrace scan --fail-on medium
~~~

The report includes an `insufficient` finding at `src/app.js:3:1` for `GET /user/emails` and explains the `user:email` requirement. The command exits `1`.

Change `"declaredScopes": []` to `"declaredScopes": ["user:email"]` and repeat the scan. The finding becomes `observed` and the command exits `0`. ScopeTrace reads the example as source text, so no Octokit installation or token is needed.

To keep the command on your PATH, run `npm install --global --ignore-scripts @nesinz/scopetrace`. The CLI name is `scopetrace`. The unscoped npm package is unrelated.

## Scan an application

In your application root, run `scopetrace init` and edit `scopetrace.config.json` to match your declared permissions and source paths. `init` creates a new file. The starter includes `src/`, so adjust `include` if your source lives elsewhere.

| Provider | Declaration to review |
| --- | --- |
| `github-oauth` | GitHub OAuth App scopes such as `user:email` |
| `github-app` | [GitHub App read/write permissions](docs/github-apps.md) and token type |
| `google-oauth` | [Google OAuth scopes for Gmail, Drive, and Calendar](docs/google-oauth.md) |

Select a different provider with `scopetrace init --provider github-app` or `scopetrace init --provider google-oauth`. The scanner accepts JS, JSX, TS, and TSX. It covers selected Octokit and Google SDK calls and static `fetch` routes. Each finding can include the source location, reason, confidence, and an official reference. See the [rule catalogs](docs/rules.md) and [analysis limits](docs/validation.md#analysis-limits) for coverage.

~~~sh
scopetrace scan
scopetrace scan --format json --output report.json
scopetrace scan --fail-on high
scopetrace scan --fail-on high --fail-on-unknown
~~~

`--fail-on` exits `1` if an insufficient finding meets the requested severity with medium or high confidence. `--fail-on-unknown` also exits `1` when the report contains an `unknown` finding or `analysis.complete` is `false`. The flags work independently and the report is written before exit `1`. A `0` exit means no configured gate triggered. Configuration and execution errors exit `2`. Possible excess is a review lead. Calls may be unreachable, use different credentials, or rely on authorization behavior outside the supported analysis.

Options include `--config` for a JSON file within the application root, `--format text|json|markdown|sarif`, and `--output` for a new file. Use `scopetrace rules --provider github-app` to list a provider's rules and `scopetrace --help` for all options. The [read-only scan workflow](examples/github-actions.yml) builds a separately pinned analyzer and runs it against the application checkout.

For a source-only demo, build the checkout with `npm ci --ignore-scripts` and `npm run build`. Then run `node ../../../dist/cli/main.js scan --format json --fail-on high` from `tests/fixtures/basic`. That fixture exits `1` by design. It is part of the source checkout.

## Compare permissions in a pull request

From a Git checkout with the relevant history available locally:

~~~sh
scopetrace compare --base origin/main --head HEAD --merge-base --format markdown
scopetrace compare --base origin/main --head HEAD --merge-base --fail-on medium --fail-on-unknown
~~~

`compare` reads the selected committed ScopeTrace JSON config at both revisions. It flags additions and expansions, such as `user:email` widening to `user`, and reports reductions, removals, equivalent grants, and uncertain cases. Use the [read-only PR workflow](examples/github-permission-diff.yml) to attach the report to the job summary. The [comparison guide](docs/comparison.md) covers required Git history, manual runs, and the separate `--fail-on-unknown` gate.

## Export SARIF to GitHub Code Scanning

~~~sh
scopetrace scan --format sarif --output report.sarif
~~~

The [Code Scanning workflow](examples/github-code-scanning.yml) uploads the report before enforcing the scan threshold. The [SARIF guide](docs/sarif.md) covers annotations, required permissions, and fork PR behavior. JSON report contracts are available for [GitHub OAuth](schemas/report.schema.json), [GitHub Apps](schemas/github-app-report.schema.json), [Google OAuth](schemas/google-oauth-report.schema.json), and [permission diffs](schemas/comparison-report.schema.json).

## Contribute

Use [CONTRIBUTING.md](CONTRIBUTING.md) to set up development and tests. See [validation](docs/validation.md) for CI, CodeQL, and report contracts, [publishing](docs/publishing.md) for release checks, and [SECURITY.md](SECURITY.md) for the threat model and private reporting.
