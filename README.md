# Freeflow

Freeflow is a React library and a set of interactive examples for building graph editors. Try a graph in the browser, change how its nodes connect, then use the same components in your own app.

![Freeflow’s release diagram with Design and Build selected together](docs/screenshots/group.png)

## Run the examples

Use Node.js 24 or newer and npm. From the repository root, run

```sh
npm ci
npx playwright install chromium
npm run dev
```

Open the URL Vite prints. The home page has a working **Flow Studio** and a searchable **Feature directory**. Each example has its own canvas. Choose **Maximise** to give it more room or **Read guide** to see how to use it.

All examples and downloads are public. Open `/examples` to preview a graph, inspect its source, or download a project without signing in.

For a first edit, search for **Group Selected Cards**. Select **Design**, hold Shift and select **Build**, then choose **Group Nodes**. Drag the new group to move both steps together. Brief and Ship stay in place.

## Choose a guide

| I want to…                                              | Start here                                                      |
| ------------------------------------------------------- | --------------------------------------------------------------- |
| Connect tasks, work with typed ports or add notes       | [Build a graph editor](docs/graph-editor.md)                    |
| Route text through a branch or pause a run for approval | [Run a workflow](docs/workflows.md)                             |
| Find a component, hook or type                          | Open `/docs/api` on your local server and search for the export |
| Set up team access on my own server                     | [Host the workspace example](docs/workspace.md)                 |
| Browse the guides and API reference                     | [Documentation index](docs/README.md)                           |

## Use the library

Install Freeflow in a React 19 project directly from GitHub (or a local checkout / packed tarball) — `"prepare"` builds `dist/library/` automatically on install:

```sh
npm install git+https://github.com/florianbuetow/freeflow.git
# or from a local checkout:
npm install /absolute/path/to/freeflow
```

> Note: the unscoped `freeflow` name on the public npm registry belongs to an unrelated package. Always install from `https://github.com/florianbuetow/freeflow` (or a local checkout/tarball).

You can also scaffold a starter app, copy an example component, or render a saved graph to SVG directly with `npx` (requires Node 24+):

```sh
npx github:florianbuetow/freeflow init my-app
npx github:florianbuetow/freeflow init my-workflow --flow-studio
npx github:florianbuetow/freeflow example graph src/ReleaseGraph.tsx
npx github:florianbuetow/freeflow render diagram.json diagram.svg
```

Once installed in a project, you can also run the local binary as `npx freeflow ...`.

Import `freeflow/style.css` once in your app. Render `<Freeflow>` inside a container with a defined height. Wrap the canvas and any sibling controls in `<FreeflowProvider>` so they share the same graph. Use `useFreeflow()` for graph and viewport actions, or `useFreeflowStoreApi()` for store access.

| Entry point            | What it provides                                                                                     |
| ---------------------- | ---------------------------------------------------------------------------------------------------- |
| `freeflow`             | The `Freeflow` canvas, editable node and edge state, handles and viewport controls                   |
| `freeflow/ui`          | Node headers, actions, typed ports, status indicators and sticky notes                               |
| `freeflow/flow-studio` | A workflow editor, a local runner, review forms and an interface for connecting an execution service |

[ReleaseGraph.tsx](docs/examples/ReleaseGraph.tsx) and [Review.tsx](docs/examples/Review.tsx) are complete examples that compile against the packed library.

## Themes

Freeflow ships a pluggable theme engine with 9 built-in presets (`flowchart`, `builder`, `sage`, `violet`, `charcoal`, `paper`, `blueprint`, `brutal`, and `swiss`). Each preset styles cards, handles, edges, canvas grids, controls, minimaps, sticky notes, lanes, and Flow Studio live.

![Freeflow Theme Playground rendered across all nine built-in themes with Sage in front](docs/screenshots/themes.png)

Pass a theme name directly to `<Freeflow>`, or wrap an entire editor / Flow Studio workspace in `<FreeflowThemeProvider>` (or `<FreeflowThemeScope>`):

```tsx
import { Freeflow, FreeflowThemeProvider } from 'freeflow'
import 'freeflow/style.css'

export function App() {
  return (
    <FreeflowThemeProvider theme="sage">
      <Freeflow nodes={nodes} edges={edges} />
    </FreeflowThemeProvider>
  )
}
```

Use `defineTheme()` and `registerTheme()` to author custom presets, `themeToCss()` to export CSS variables, and `THEMED_NODE_TYPES` (`ThemedCardNode`, `ThemedDecisionNode`, `ThemedLaneNode`, `ThemedNoteNode`) from `freeflow/ui` for rich themed diagrams.

## Render a saved graph

The checkout includes [a three-node request and review diagram](docs/examples/diagram.json). Write an SVG directly or use Chromium to render a PNG.

```sh
npm run render -- docs/examples/diagram.json diagram.svg
npm run render -- docs/examples/diagram.json diagram.png
```

## Distribute Freeflow

Run `npm run release:site` to build the website with its licenses, notices and dependency source archives. Deploy the entire output together. The npm library includes its own notices. Downloadable examples list their dependencies and include source information for the layout engines they use.

## License

Freeflow is open source under the [MIT License](LICENSE). Third-party dependencies retain their own licenses.

## Dependencies and licenses

The tables list each package version and its declared license. The [package manifest](package.json) defines the supported version ranges. The [lockfile](package-lock.json) records the exact versions below, including optional packages for other platforms. Some development dependencies also ship in the demo site. Consult the notices in each distribution for the code it bundles.

### Runtime dependency

| Package   | Version | License |
| --------- | ------- | ------- |
| `zustand` | `5.1.0` | `MIT`   |

### Peer dependencies

The `@types/react` and `@types/react-dom` packages are also peers. Their versions and licenses appear in the development table.

| Package     | Version  | License |
| ----------- | -------- | ------- |
| `react`     | `19.3.1` | `MIT`   |
| `react-dom` | `19.3.1` | `MIT`   |

### Site, development and test dependencies

| Package                       | Version   | License                       |
| ----------------------------- | --------- | ----------------------------- |
| `@ai-sdk/openai-compatible`   | `3.0.100` | `Apache-2.0`                  |
| `@dagrejs/dagre`              | `3.1.4`   | `MIT`                         |
| `@playwright/test`            | `1.65.2`  | `Apache-2.0`                  |
| `@testing-library/jest-dom`   | `8.0.0`   | `MIT`                         |
| `@testing-library/react`      | `16.3.3`  | `MIT`                         |
| `@testing-library/user-event` | `14.6.14` | `MIT`                         |
| `@types/d3-force`             | `3.0.10`  | `MIT`                         |
| `@types/d3-hierarchy`         | `3.1.7`   | `MIT`                         |
| `@types/node`                 | `26.6.11` | `MIT`                         |
| `@types/nodemailer`           | `8.0.2`   | `MIT`                         |
| `@types/react`                | `19.3.3`  | `MIT`                         |
| `@types/react-dom`            | `19.3.0`  | `MIT`                         |
| `@types/ws`                   | `8.18.2`  | `MIT`                         |
| `@vitejs/plugin-react`        | `6.3.1`   | `MIT`                         |
| `@vitest/coverage-v8`         | `5.1.2`   | `MIT`                         |
| `ai`                          | `7.1.1`   | `Apache-2.0`                  |
| `d3-force`                    | `3.0.1`   | `ISC`                         |
| `d3-hierarchy`                | `3.1.3`   | `ISC`                         |
| `dependency-cruiser`          | `18.9.0`  | `MIT`                         |
| `elkjs`                       | `0.12.2`  | `EPL-2.0 OR GPL-3.0-or-later` |
| `jsdom`                       | `31.0.1`  | `MIT`                         |
| `knip`                        | `6.50.0`  | `ISC`                         |
| `lib0`                        | `0.2.120` | `MIT`                         |
| `libavoid-js`                 | `0.5.0`   | `LGPL-2.1-or-later`           |
| `nodemailer`                  | `10.6.3`  | `MIT-0`                       |
| `oxlint`                      | `1.96.0`  | `MIT`                         |
| `perfect-freehand`            | `1.2.3`   | `MIT`                         |
| `prettier`                    | `3.10.1`  | `MIT`                         |
| `stripe`                      | `23.2.0`  | `MIT`                         |
| `typescript`                  | `6.0.3`   | `Apache-2.0`                  |
| `vite`                        | `8.4.1`   | `MIT`                         |
| `vitest`                      | `5.1.2`   | `MIT`                         |
| `ws`                          | `8.23.1`  | `MIT`                         |
| `y-protocols`                 | `1.0.7`   | `MIT`                         |
| `y-websocket`                 | `3.1.0`   | `MIT`                         |
| `yjs`                         | `13.6.33` | `MIT`                         |

<details>
<summary>Transitive and optional dependencies (256 entries)</summary>

| Package                                      | Version   | License                     |
| -------------------------------------------- | --------- | --------------------------- |
| `@adobe/css-tools`                           | `4.5.0`   | `MIT`                       |
| `@ai-sdk/gateway`                            | `4.0.163` | `Apache-2.0`                |
| `@ai-sdk/provider`                           | `4.0.40`  | `Apache-2.0`                |
| `@ai-sdk/provider-utils`                     | `5.0.88`  | `Apache-2.0`                |
| `@babel/code-frame`                          | `7.29.17` | `MIT`                       |
| `@babel/helper-string-parser`                | `7.29.17` | `MIT`                       |
| `@babel/helper-validator-identifier`         | `7.29.17` | `MIT`                       |
| `@babel/parser`                              | `7.29.17` | `MIT`                       |
| `@babel/runtime`                             | `7.29.17` | `MIT`                       |
| `@babel/types`                               | `7.29.17` | `MIT`                       |
| `@bcoe/v8-coverage`                          | `1.0.2`   | `MIT`                       |
| `@dagrejs/graphlib`                          | `4.0.8`   | `MIT`                       |
| `@emnapi/core`                               | `1.11.2`  | `MIT`                       |
| `@emnapi/runtime`                            | `1.11.2`  | `MIT`                       |
| `@emnapi/wasi-threads`                       | `1.2.2`   | `MIT`                       |
| `@exodus/bytes`                              | `1.16.0`  | `MIT`                       |
| `@jridgewell/resolve-uri`                    | `3.1.3`   | `MIT`                       |
| `@jridgewell/sourcemap-codec`                | `1.6.0`   | `MIT`                       |
| `@jridgewell/trace-mapping`                  | `0.3.31`  | `MIT`                       |
| `@napi-rs/wasm-runtime`                      | `1.2.7`   | `MIT`                       |
| `@oxc-parser/binding-android-arm-eabi`       | `0.160.0` | `MIT`                       |
| `@oxc-parser/binding-android-arm64`          | `0.160.0` | `MIT`                       |
| `@oxc-parser/binding-darwin-arm64`           | `0.160.0` | `MIT`                       |
| `@oxc-parser/binding-darwin-x64`             | `0.160.0` | `MIT`                       |
| `@oxc-parser/binding-freebsd-x64`            | `0.160.0` | `MIT`                       |
| `@oxc-parser/binding-linux-arm-gnueabihf`    | `0.160.0` | `MIT`                       |
| `@oxc-parser/binding-linux-arm-musleabihf`   | `0.160.0` | `MIT`                       |
| `@oxc-parser/binding-linux-arm64-gnu`        | `0.160.0` | `MIT`                       |
| `@oxc-parser/binding-linux-arm64-musl`       | `0.160.0` | `MIT`                       |
| `@oxc-parser/binding-linux-ppc64-gnu`        | `0.160.0` | `MIT`                       |
| `@oxc-parser/binding-linux-riscv64-gnu`      | `0.160.0` | `MIT`                       |
| `@oxc-parser/binding-linux-riscv64-musl`     | `0.160.0` | `MIT`                       |
| `@oxc-parser/binding-linux-s390x-gnu`        | `0.160.0` | `MIT`                       |
| `@oxc-parser/binding-linux-x64-gnu`          | `0.160.0` | `MIT`                       |
| `@oxc-parser/binding-linux-x64-musl`         | `0.160.0` | `MIT`                       |
| `@oxc-parser/binding-openharmony-arm64`      | `0.160.0` | `MIT`                       |
| `@oxc-parser/binding-win32-arm64-msvc`       | `0.160.0` | `MIT`                       |
| `@oxc-parser/binding-win32-ia32-msvc`        | `0.160.0` | `MIT`                       |
| `@oxc-parser/binding-win32-x64-msvc`         | `0.160.0` | `MIT`                       |
| `@oxc-project/types`                         | `0.160.0` | `MIT`                       |
| `@oxc-resolver/binding-android-arm-eabi`     | `11.24.2` | `MIT`                       |
| `@oxc-resolver/binding-android-arm64`        | `11.24.2` | `MIT`                       |
| `@oxc-resolver/binding-darwin-arm64`         | `11.24.2` | `MIT`                       |
| `@oxc-resolver/binding-darwin-x64`           | `11.24.2` | `MIT`                       |
| `@oxc-resolver/binding-freebsd-x64`          | `11.24.2` | `MIT`                       |
| `@oxc-resolver/binding-linux-arm-gnueabihf`  | `11.24.2` | `MIT`                       |
| `@oxc-resolver/binding-linux-arm-musleabihf` | `11.24.2` | `MIT`                       |
| `@oxc-resolver/binding-linux-arm64-gnu`      | `11.24.2` | `MIT`                       |
| `@oxc-resolver/binding-linux-arm64-musl`     | `11.24.2` | `MIT`                       |
| `@oxc-resolver/binding-linux-ppc64-gnu`      | `11.24.2` | `MIT`                       |
| `@oxc-resolver/binding-linux-riscv64-gnu`    | `11.24.2` | `MIT`                       |
| `@oxc-resolver/binding-linux-riscv64-musl`   | `11.24.2` | `MIT`                       |
| `@oxc-resolver/binding-linux-s390x-gnu`      | `11.24.2` | `MIT`                       |
| `@oxc-resolver/binding-linux-x64-gnu`        | `11.24.2` | `MIT`                       |
| `@oxc-resolver/binding-linux-x64-musl`       | `11.24.2` | `MIT`                       |
| `@oxc-resolver/binding-openharmony-arm64`    | `11.24.2` | `MIT`                       |
| `@oxc-resolver/binding-wasm32-wasi`          | `11.24.2` | `MIT`                       |
| `@oxc-resolver/binding-win32-arm64-msvc`     | `11.24.2` | `MIT`                       |
| `@oxc-resolver/binding-win32-x64-msvc`       | `11.24.2` | `MIT`                       |
| `@oxlint/binding-android-arm-eabi`           | `1.96.0`  | `MIT`                       |
| `@oxlint/binding-android-arm64`              | `1.96.0`  | `MIT`                       |
| `@oxlint/binding-darwin-arm64`               | `1.96.0`  | `MIT`                       |
| `@oxlint/binding-darwin-x64`                 | `1.96.0`  | `MIT`                       |
| `@oxlint/binding-freebsd-x64`                | `1.96.0`  | `MIT`                       |
| `@oxlint/binding-linux-arm-gnueabihf`        | `1.96.0`  | `MIT`                       |
| `@oxlint/binding-linux-arm-musleabihf`       | `1.96.0`  | `MIT`                       |
| `@oxlint/binding-linux-arm64-gnu`            | `1.96.0`  | `MIT`                       |
| `@oxlint/binding-linux-arm64-musl`           | `1.96.0`  | `MIT`                       |
| `@oxlint/binding-linux-ppc64-gnu`            | `1.96.0`  | `MIT`                       |
| `@oxlint/binding-linux-riscv64-gnu`          | `1.96.0`  | `MIT`                       |
| `@oxlint/binding-linux-riscv64-musl`         | `1.96.0`  | `MIT`                       |
| `@oxlint/binding-linux-s390x-gnu`            | `1.96.0`  | `MIT`                       |
| `@oxlint/binding-linux-x64-gnu`              | `1.96.0`  | `MIT`                       |
| `@oxlint/binding-linux-x64-musl`             | `1.96.0`  | `MIT`                       |
| `@oxlint/binding-openharmony-arm64`          | `1.96.0`  | `MIT`                       |
| `@oxlint/binding-win32-arm64-msvc`           | `1.96.0`  | `MIT`                       |
| `@oxlint/binding-win32-ia32-msvc`            | `1.96.0`  | `MIT`                       |
| `@oxlint/binding-win32-x64-msvc`             | `1.96.0`  | `MIT`                       |
| `@rolldown/binding-android-arm-eabi`         | `1.3.4`   | `MIT`                       |
| `@rolldown/binding-android-arm64`            | `1.3.4`   | `MIT`                       |
| `@rolldown/binding-darwin-arm64`             | `1.3.4`   | `MIT`                       |
| `@rolldown/binding-darwin-x64`               | `1.3.4`   | `MIT`                       |
| `@rolldown/binding-freebsd-x64`              | `1.3.4`   | `MIT`                       |
| `@rolldown/binding-linux-arm-gnueabihf`      | `1.3.4`   | `MIT`                       |
| `@rolldown/binding-linux-arm64-gnu`          | `1.3.4`   | `MIT`                       |
| `@rolldown/binding-linux-arm64-musl`         | `1.3.4`   | `MIT`                       |
| `@rolldown/binding-linux-ppc64-gnu`          | `1.3.4`   | `MIT`                       |
| `@rolldown/binding-linux-s390x-gnu`          | `1.3.4`   | `MIT`                       |
| `@rolldown/binding-linux-x64-gnu`            | `1.3.4`   | `MIT`                       |
| `@rolldown/binding-linux-x64-musl`           | `1.3.4`   | `MIT`                       |
| `@rolldown/binding-openharmony-arm64`        | `1.3.4`   | `MIT`                       |
| `@rolldown/binding-wasm32-wasi`              | `1.3.4`   | `MIT`                       |
| `@rolldown/binding-win32-arm64-msvc`         | `1.3.4`   | `MIT`                       |
| `@rolldown/binding-win32-x64-msvc`           | `1.3.4`   | `MIT`                       |
| `@rolldown/pluginutils`                      | `1.1.1`   | `MIT`                       |
| `@standard-schema/spec`                      | `1.1.0`   | `MIT`                       |
| `@testing-library/dom`                       | `10.4.2`  | `MIT`                       |
| `@tybys/wasm-util`                           | `0.10.5`  | `MIT`                       |
| `@types/aria-query`                          | `5.0.4`   | `MIT`                       |
| `@types/chai`                                | `5.2.3`   | `MIT`                       |
| `@types/deep-eql`                            | `4.0.2`   | `MIT`                       |
| `@types/estree`                              | `1.0.11`  | `MIT`                       |
| `@vercel/oidc`                               | `3.2.0`   | `Apache-2.0`                |
| `@vitest/istanbul-lib-coverage`              | `2.1.1`   | `MIT`                       |
| `@vitest/istanbul-lib-report`                | `2.1.1`   | `MIT`                       |
| `@vitest/mocker`                             | `5.1.2`   | `MIT`                       |
| `@vitest/spy`                                | `5.1.2`   | `MIT`                       |
| `@workflow/serde`                            | `4.1.0`   | `Apache-2.0`                |
| `acorn`                                      | `8.19.0`  | `MIT`                       |
| `acorn-jsx`                                  | `5.3.2`   | `MIT`                       |
| `acorn-jsx-walk`                             | `2.0.0`   | `MIT`                       |
| `acorn-loose`                                | `8.5.2`   | `MIT`                       |
| `acorn-walk`                                 | `8.3.5`   | `MIT`                       |
| `ansi-regex`                                 | `5.0.1`   | `MIT`                       |
| `ansi-styles`                                | `5.2.0`   | `MIT`                       |
| `ansi-styles`                                | `4.3.0`   | `MIT`                       |
| `aria-query`                                 | `5.3.0`   | `Apache-2.0`                |
| `assertion-error`                            | `2.0.1`   | `MIT`                       |
| `ast-v8-to-istanbul`                         | `1.0.8`   | `MIT`                       |
| `bcp-47`                                     | `2.1.2`   | `MIT`                       |
| `bcp-47-match`                               | `2.0.3`   | `MIT`                       |
| `chai`                                       | `6.3.0`   | `MIT`                       |
| `chalk`                                      | `4.1.2`   | `MIT`                       |
| `color-convert`                              | `2.0.1`   | `MIT`                       |
| `color-name`                                 | `1.1.4`   | `MIT`                       |
| `commander`                                  | `15.1.0`  | `MIT`                       |
| `css.escape`                                 | `1.5.1`   | `MIT`                       |
| `csstype`                                    | `3.2.4`   | `MIT`                       |
| `d3-dispatch`                                | `3.0.2`   | `ISC`                       |
| `d3-quadtree`                                | `3.0.2`   | `ISC`                       |
| `d3-timer`                                   | `3.0.2`   | `ISC`                       |
| `data-urls`                                  | `8.0.0`   | `MIT`                       |
| `decimal.js`                                 | `10.6.0`  | `MIT`                       |
| `dequal`                                     | `2.0.3`   | `MIT`                       |
| `detect-libc`                                | `2.1.2`   | `Apache-2.0`                |
| `dom-accessibility-api`                      | `0.6.3`   | `MIT`                       |
| `dom-accessibility-api`                      | `0.5.16`  | `MIT`                       |
| `enhanced-resolve`                           | `5.27.0`  | `MIT`                       |
| `entities`                                   | `9.0.0`   | `BSD-2-Clause`              |
| `es-errors`                                  | `1.3.0`   | `MIT`                       |
| `es-module-lexer`                            | `2.3.2`   | `MIT`                       |
| `estree-walker`                              | `3.0.3`   | `MIT`                       |
| `eventsource-parser`                         | `3.1.1`   | `MIT`                       |
| `expect-type`                                | `1.4.0`   | `Apache-2.0`                |
| `fd-package-json`                            | `2.0.0`   | `MIT`                       |
| `fdir`                                       | `6.5.0`   | `MIT`                       |
| `formatly`                                   | `0.12.3`  | `MIT`                       |
| `fsevents`                                   | `2.3.3`   | `MIT`                       |
| `function-bind`                              | `1.1.2`   | `MIT`                       |
| `get-tsconfig`                               | `4.14.3`  | `MIT`                       |
| `global-directory`                           | `4.0.1`   | `MIT`                       |
| `globster`                                   | `1.0.0`   | `ISC`                       |
| `graceful-fs`                                | `4.2.12`  | `BlueOak-1.0.0`             |
| `has-flag`                                   | `4.0.0`   | `MIT`                       |
| `hasown`                                     | `2.0.4`   | `MIT`                       |
| `html-encoding-sniffer`                      | `7.0.0`   | `MIT`                       |
| `ignore`                                     | `7.0.16`  | `MIT`                       |
| `indent-string`                              | `4.0.0`   | `MIT`                       |
| `ini`                                        | `4.1.1`   | `ISC`                       |
| `interpret`                                  | `3.1.1`   | `MIT`                       |
| `is-alphabetical`                            | `2.0.1`   | `MIT`                       |
| `is-alphanumerical`                          | `2.0.1`   | `MIT`                       |
| `is-core-module`                             | `2.18.0`  | `MIT`                       |
| `is-decimal`                                 | `2.0.1`   | `MIT`                       |
| `is-installed-globally`                      | `1.0.1`   | `MIT`                       |
| `is-path-inside`                             | `4.0.0`   | `MIT`                       |
| `is-potential-custom-element-name`           | `1.0.1`   | `MIT`                       |
| `isomorphic.js`                              | `0.2.5`   | `MIT`                       |
| `jiti`                                       | `2.7.0`   | `MIT`                       |
| `js-tokens`                                  | `10.0.2`  | `MIT`                       |
| `js-tokens`                                  | `4.0.0`   | `MIT`                       |
| `json-schema`                                | `0.4.0`   | `(AFL-2.1 OR BSD-3-Clause)` |
| `json5`                                      | `2.2.3`   | `MIT`                       |
| `kleur`                                      | `3.0.3`   | `MIT`                       |
| `lightningcss`                               | `1.33.0`  | `MPL-2.0`                   |
| `lightningcss-android-arm64`                 | `1.33.0`  | `MPL-2.0`                   |
| `lightningcss-darwin-arm64`                  | `1.33.0`  | `MPL-2.0`                   |
| `lightningcss-darwin-x64`                    | `1.33.0`  | `MPL-2.0`                   |
| `lightningcss-freebsd-x64`                   | `1.33.0`  | `MPL-2.0`                   |
| `lightningcss-linux-arm-gnueabihf`           | `1.33.0`  | `MPL-2.0`                   |
| `lightningcss-linux-arm64-gnu`               | `1.33.0`  | `MPL-2.0`                   |
| `lightningcss-linux-arm64-musl`              | `1.33.0`  | `MPL-2.0`                   |
| `lightningcss-linux-x64-gnu`                 | `1.33.0`  | `MPL-2.0`                   |
| `lightningcss-linux-x64-musl`                | `1.33.0`  | `MPL-2.0`                   |
| `lightningcss-win32-arm64-msvc`              | `1.33.0`  | `MPL-2.0`                   |
| `lightningcss-win32-x64-msvc`                | `1.33.0`  | `MPL-2.0`                   |
| `lru-cache`                                  | `11.5.4`  | `BlueOak-1.0.0`             |
| `lz-string`                                  | `1.5.0`   | `MIT`                       |
| `magic-string`                               | `1.4.5`   | `MIT`                       |
| `magicast`                                   | `0.5.5`   | `MIT`                       |
| `min-indent`                                 | `1.0.1`   | `MIT`                       |
| `minimist`                                   | `1.2.8`   | `MIT`                       |
| `nanoid`                                     | `3.3.20`  | `MIT`                       |
| `napi-windows-process-start-time`            | `0.1.0`   | `MIT`                       |
| `obug`                                       | `3.0.0`   | `MIT`                       |
| `oxc-parser`                                 | `0.160.0` | `MIT`                       |
| `oxc-resolver`                               | `11.24.2` | `MIT`                       |
| `package-manager-detector`                   | `1.10.0`  | `MIT`                       |
| `parse-standard-args`                        | `0.3.0`   | `MIT`                       |
| `parse5`                                     | `8.1.1`   | `MIT`                       |
| `parse5-parser-stream`                       | `8.1.1`   | `MIT`                       |
| `path-parse`                                 | `1.0.7`   | `MIT`                       |
| `picocolors`                                 | `1.1.1`   | `ISC`                       |
| `picomatch`                                  | `4.0.7`   | `MIT`                       |
| `playwright`                                 | `1.65.2`  | `Apache-2.0`                |
| `playwright-core`                            | `1.65.2`  | `Apache-2.0`                |
| `postcss`                                    | `8.5.34`  | `MIT`                       |
| `pretty-format`                              | `27.5.1`  | `MIT`                       |
| `prompts`                                    | `2.4.2`   | `MIT`                       |
| `punycode`                                   | `2.3.1`   | `MIT`                       |
| `react-is`                                   | `17.0.2`  | `MIT`                       |
| `rechoir`                                    | `0.8.0`   | `MIT`                       |
| `redent`                                     | `3.0.0`   | `MIT`                       |
| `regexp-tree`                                | `0.1.27`  | `MIT`                       |
| `resolve`                                    | `1.22.14` | `MIT`                       |
| `resolve-pkg-maps`                           | `1.0.0`   | `MIT`                       |
| `rolldown`                                   | `1.3.4`   | `MIT`                       |
| `safe-regex`                                 | `2.1.1`   | `MIT`                       |
| `saxes`                                      | `6.0.0`   | `ISC`                       |
| `scheduler`                                  | `0.28.0`  | `MIT`                       |
| `semver`                                     | `7.8.6`   | `ISC`                       |
| `sisteransi`                                 | `1.0.5`   | `MIT`                       |
| `smol-toml`                                  | `1.9.1`   | `BSD-3-Clause`              |
| `source-map-js`                              | `1.3.0`   | `BSD-3-Clause`              |
| `std-env`                                    | `4.3.0`   | `MIT`                       |
| `strip-bom`                                  | `3.0.0`   | `MIT`                       |
| `strip-indent`                               | `3.0.0`   | `MIT`                       |
| `strip-json-comments`                        | `5.0.3`   | `MIT`                       |
| `supports-color`                             | `7.2.0`   | `MIT`                       |
| `supports-preserve-symlinks-flag`            | `1.0.0`   | `MIT`                       |
| `tapable`                                    | `2.3.4`   | `MIT`                       |
| `tinybench`                                  | `6.2.5`   | `MIT`                       |
| `tinyexec`                                   | `1.4.0`   | `MIT`                       |
| `tinyglobby`                                 | `0.2.17`  | `MIT`                       |
| `tinyrainbow`                                | `3.2.0`   | `MIT`                       |
| `tldts`                                      | `7.6.4`   | `MIT`                       |
| `tldts-core`                                 | `7.6.4`   | `MIT`                       |
| `tough-cookie`                               | `6.1.0`   | `BSD-3-Clause`              |
| `tr46`                                       | `7.0.0`   | `MIT`                       |
| `tsconfig-paths`                             | `4.2.0`   | `MIT`                       |
| `tsconfig-paths-webpack-plugin`              | `4.2.0`   | `MIT`                       |
| `tslib`                                      | `2.9.1`   | `0BSD`                      |
| `unbash`                                     | `6.0.5`   | `ISC`                       |
| `undici`                                     | `8.14.0`  | `MIT`                       |
| `undici-types`                               | `8.9.0`   | `MIT`                       |
| `w3c-xmlserializer`                          | `6.0.0`   | `MIT`                       |
| `walk-up-path`                               | `4.0.0`   | `ISC`                       |
| `watskeburt`                                 | `6.0.0`   | `MIT`                       |
| `webidl-conversions`                         | `8.0.1`   | `BSD-2-Clause`              |
| `whatwg-mimetype`                            | `5.0.0`   | `MIT`                       |
| `whatwg-url`                                 | `17.3.0`  | `MIT`                       |
| `why-is-node-running`                        | `3.2.1`   | `MIT`                       |
| `xml-name-validator`                         | `5.0.0`   | `Apache-2.0`                |
| `xmlchars`                                   | `2.2.0`   | `MIT`                       |
| `yaml`                                       | `2.9.1`   | `ISC`                       |
| `zod`                                        | `4.6.7`   | `MIT`                       |

</details>

### Additional dependencies for downloadable examples

These additional packages are pinned in the downloadable projects. Those projects resolve their own transitive dependencies at installation time.

| Package                | Version  | License |
| ---------------------- | -------- | ------- |
| `@tailwindcss/postcss` | `4.3.5`  | `MIT`   |
| `@tailwindcss/vite`    | `4.3.5`  | `MIT`   |
| `next`                 | `16.5.0` | `MIT`   |
| `tailwind-merge`       | `3.7.3`  | `MIT`   |
| `tailwindcss`          | `4.3.5`  | `MIT`   |
