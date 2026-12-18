<!-- vale off -->
<!-- The alt text describes what the banner shows: the @druxt/cli mark, name and description. The name-colon-description form trips ColonUsage. -->
<a href="https://druxtjs.org">
  <img src="https://raw.githubusercontent.com/druxt/cli/0.x/.github/banner.svg" alt="@druxt/cli: Command-line tool for Druxt">
</a>
<!-- vale on -->

# Druxt CLI

> The command-line tool for [Druxt](https://druxtjs.org), the fully decoupled Drupal and Nuxt framework.

This repository holds two packages:

| Package        | What it is                                                    |
| -------------- | ------------------------------------------------------------- |
| `@druxt/cli`   | The CLI. Its binary is `drx`.                                 |
| `create-druxt` | `npm create druxt`. It runs `drx init` and does nothing else. |

## Quickstart

```bash
npm create druxt@latest my-site
cd my-site
npx @druxt/cli info
```

You will need Node 22.12 or newer to run the CLI. The site it creates has its own requirements, which `drx init` prints.

## Running it

| You want to         | Run                                                                                          |
| ------------------- | -------------------------------------------------------------------------------------------- |
| Create a site       | `npm create druxt@latest [dir]`                                                              |
| Run any command     | `npx @druxt/cli <command>`                                                                   |
| Use it in a project | `npm install -D @druxt/cli`, then `drx <command>` in a package script or `npx drx <command>` |

`npx drx` does not work outside a project that has `@druxt/cli` installed. Another package holds the name `drx` on npm, so `npx drx` downloads that package and not this one. Use `npx @druxt/cli`.

## Node

`drx` runs on Node 22.12 or later. A site may pin an older Node for itself, as the 0.x starter pins Node 16, and a version manager then switches to it in the site's directory. `drx` still works there: started on an older Node, it runs the same command again on a newer Node from the machine. It looks beside its own binary first, which is the Node it was installed with, then along `PATH`, then where mise, nvm, fnm, Volta and asdf keep their installs.

The tools a command starts, such as the site's package manager, come from your own `PATH`, so the site is installed with the Node it runs on. When the Node you are on is too old, `DRX_NODE` chooses the newer one: set it to the path of a `node` binary. A Node that is new enough is used as it is, whatever `DRX_NODE` says.

## Commands

An option goes before or after the name of its command, with its value as the next argument or after `=`. `drx --json module --type contrib list` is `drx module list --json --type=contrib`, and `drx --json info` is `drx info --json`. An option the command does not have is refused wherever it is.

### `drx init [dir]`

Creates a site from a starter in a registry, writes `drx.config.json` at its root, and prints what the site needs and what to run next.

| Option                      | What it does                                                                                                | Default                                                     |
| --------------------------- | ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `[dir]`                     | The directory to create the site in                                                                         | Asked for, or the starter's default with `--yes`            |
| `--starter <name>`          | The starter to create the site from                                                                         | The registry's default                                      |
| `--layout <layout>`         | `monorepo`, `split` or `workspace`. Only `monorepo` is available.                                           | The starter's layout                                        |
| `--registry <url>`          | A starter registry: a URL, or a name from the user configuration                                            | The public registry                                         |
| `--source <name>`           | Where the Druxt packages come from. Only `npm` is available.                                                | `npm`                                                       |
| `--engine <name>`           | The engine that runs the backend: one of the starter's engines, or `none` for a backend that exists already | Asked for, or the first engine whose commands are installed |
| `--database <name>`         | The database, where the engine offers a choice                                                              | Asked for, or the engine's first                            |
| `--base-url <url>`          | With `--engine none`: the URL of the backend                                                                | Asked for                                                   |
| `--keep-engines`            | Keep the files of the engines that were not chosen                                                          | Remove them                                                 |
| `--setup`                   | Run the engine's steps after creating the site. Not available yet.                                          |                                                             |
| `--no-banner`               | Do not draw the wordmark at the start of a guided run                                                       | Draw it                                                     |
| `--install`, `--no-install` | Install the site's dependencies after creating it, or do not                                                | Asked for, or no                                            |
| `--force`                   | Write into a directory that exists and is not empty                                                         | Refuse                                                      |
| `--yes`, `-y`               | Accept the default for everything not given, and ask nothing                                                |                                                             |
| `--json`                    | Print the result as JSON on stdout                                                                          |                                                             |

At a terminal, `init` is a guided run. It asks for whatever the flags left out, then shows a summary and waits for a yes before it writes. See [At a terminal](#at-a-terminal). A flag answers each question, so the command runs unattended:

```bash
npx @druxt/cli init my-site --yes --json
```

With no terminal, `init` uses the defaults and never waits for input. It needs the directory or `--yes`, and fails with a message saying so when it has neither. The message names what kept it from asking: no terminal, `--json`, or the flag or variable that turned the questions off. See [CI and scripts](#ci-and-scripts).

#### Engines

An engine is a way to run the site's backend on your machine. The starter lists the ones it supports, and `none` is always there for a backend that runs somewhere else. For the `quickstart` starter:

| Engine  | Needs on `PATH`   | Database  | What it is                                                     |
| ------- | ----------------- | --------- | -------------------------------------------------------------- |
| `php`   | `php`, `composer` | `sqlite`  | PHP's built-in server and SQLite, with no containers           |
| `ddev`  | `ddev`            | `mariadb` | [DDEV](https://ddev.readthedocs.io)                            |
| `lando` | `lando`           | `mariadb` | [Lando](https://lando.dev)                                     |
| `none`  |                   |           | A Drupal that exists already, at the URL you give `--base-url` |

- The prompt lists the engines whose commands are installed first, and marks the others as not installed. You can still choose one of those. `init` then warns which commands are missing, and creates the site.
- With `--yes` or no terminal, the engine is the first whose commands are all installed, or the starter's first when none is.
- `init` removes the files of the engines you did not choose, so a DDEV site has no `.lando.yml`. `--keep-engines` leaves them all.
- **`--force` into a project that exists.** `--force` writes the starter's files into a directory that holds files, and a file the starter also has is replaced by the starter's. It deletes nothing. The files of the engines you did not choose stay, since any of them may be your own. `init` warns with their paths, and a guided run says so in its summary before it asks. A `.env` that was there keeps its backend URL, and `init` prints the line to set. `drx.config.json` is written again from the starter and your choices, and keeps the `modules` records `drx add` wrote, so what was added can still be removed. Commit or copy the project first.
- For an engine that serves the backend at a fixed URL, and for `none`, `init` writes the URL where the starter reads it. For the quickstart that is `BASE_URL` in `.env`.
- What the site needs and the steps to run next are the chosen engine's.
- An engine or a database the starter does not offer fails, with the names it does offer.

```bash
npx @druxt/cli init my-site --engine ddev
npx @druxt/cli init my-site --engine none --base-url https://cms.example.com
```

`--install` runs the install of the package manager the starter declares. For the `quickstart` starter that is `npm install`, which also sets up the Drupal backend when PHP and Composer are present. The steps printed under "Next" then leave out what the install ran, so nothing is set up twice. A starter's entry can name a file that proves the install ran them, in `druxt.install.done`. The file must exist afterwards and hold each string the entry lists, or the steps stay listed.

The install's own output is not shown. When the install fails, the end of that output is in the error.

`init` warns when the directory is inside a git repository, as the site would become part of that repository's tree.

### `drx info`

Prints the versions of the CLI and Node. Inside a project it adds the layout and, for each part, the packages that matter: `nuxt` and every `druxt`, `druxt-*` or `@druxt/*` package for a Nuxt part, and Drupal core and the Druxt module for a Drupal part. Run it from any directory in the project.

| Option   | What it does                       |
| -------- | ---------------------------------- |
| `--json` | Print the report as JSON on stdout |

Outside a project it says so and prints the two versions.

### `drx module list`

Lists the modules in the Druxt module registry: name, package, type, status and the Druxt versions each works with.

```text
Name    Package       Type      Status  Druxt
auth    druxt-auth    official  stable  unknown
blocks  druxt-blocks  official  stable  ^0.25.1
```

Inside a project it adds two columns for the frontend part:

| Column       | What it shows                                                                                                                                               |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Installed`  | The installed version, `declared` when `package.json` asks for the package and it is not installed, or `no`                                                 |
| `Compatible` | `yes` or `no` when the module's range can be compared with the part's Druxt version, and `unknown` when the module states no range or the part has no Druxt |

The Druxt version compared is the one installed in the part, or the range the part asks for when none is installed. A module whose range is `unknown` or not stated is shown as `unknown`, never as compatible.

| Option                    | What it does                                                    |
| ------------------------- | --------------------------------------------------------------- |
| `--all`                   | Include archived modules                                        |
| `--type <type>`           | Only modules of this type, such as `official` or `contrib`      |
| `--category <category>`   | Only modules in this category                                   |
| `--module-registry <url>` | A module registry: a URL, or a name from the user configuration |
| `--refresh`               | Read the registry again even when the cached copy is fresh      |
| `--json`                  | Print the result as JSON on stdout                              |

### `drx module search <text>`

The same table, for the modules whose name, package name or description contains the text. Case is ignored. It takes the options of `drx module list`.

### `drx add <module...>`

Adds one or more modules to the project, by registry name or package name. `drx module add` is the same command.

```bash
npx @druxt/cli add breadcrumb
npx @druxt/cli add breadcrumb --dry-run
```

For each module it does two things:

- **Frontend.** It installs the package with the project's package manager, and adds the package to the `modules` array of `nuxt.config`. The rest of the file stays as you wrote it. When the config is a function, or its `modules` is not an array written out in the file, the package is installed, the file is left alone and the line to add is printed. The record says that the line was left to you.
- **Backend.** For each Drupal module the entry lists, a contributed one is required with Composer and enabled with Drush, and a core one is only enabled. The commands run through the part's engine: `ddev composer`, `lando drush`, or `composer` and `vendor/bin/drush` for the `php` engine. Once Composer has changed which packages are installed, `drush cr` rebuilds the caches before Drupal is asked anything more. Drupal keeps its container by the set of installed packages, so a set the site has had before brings back the container built for it then.

The package manager is found as `drx init --install` finds it. The one a `package.json` names in `packageManager` comes first, looked for from the root of the project down to the part, so a workspace is installed with the manager of its root. Without one it is the manager of the first lock file on the same way down, and npm when there is no lock file.

With several modules, each is added in full before the next is looked at. The steps of the second are worked out from the project as the first left it, so a backend module two of them need is required and enabled once, and goes on the record of the first. A dry run shows the steps of each from the project as it is now.

It first asks the backend which modules are enabled, with `drush pm:list`, and leaves one that is enabled as it is. A dry run asks too, since asking changes nothing. Once the steps have run it asks again, because Drupal enables the modules a module depends on along with it, and those go on the record as enabled by `add` too. A package that `package.json` or `composer.json` already has is not installed again, and a module the config already lists is not listed twice. What `add` did, and what it found in place, goes on the [record](#the-project-configuration).

| Option                                           | What it does                                                                         |
| ------------------------------------------------ | ------------------------------------------------------------------------------------ |
| `--dry-run`                                      | Print every step, with each command line and what is left to you, and change nothing |
| `--force`                                        | Add a module that is archived, or whose range does not admit the Druxt in the part   |
| `--no-patches`                                   | Leave out the patches the module needs, with a warning naming each                   |
| `--yes`, `-y`                                    | Ask nothing                                                                          |
| `--module-registry <url>`, `--refresh`, `--json` | As for `drx module list`                                                             |

What it refuses, before it takes any step:

- A module when no frontend part of the project can take its package: the part's directory is missing, or it is of a kind this version cannot add to. Otherwise the run would end with "Added" and nothing done.
- An archived module, and one whose Druxt range excludes the Druxt in the frontend part. `--force` adds either. A module whose range is `unknown` is added with a warning.
- A module with no package, which is not released. `--force` does not change that.
- A Drupal module it cannot place as core or contributed. See below.
- A patch whose URL is not `https`. Composer does not fetch a patch over `http`, so `add` refuses, naming the patch and the module, before it writes anything. `--no-patches` adds the module without it.
- A patch whose description the site's `composer.json` already has for the same package, with another URL. That patch is the site's own, and `add` does not replace it.
- A patch on a site whose installed `cweagans/composer-patches` is version 1. The message names the version. `add` writes patches for version 2, which keeps them in a lock file.
- A patch on a site whose `composer.json` requires `cweagans/composer-patches` and whose dependencies do not include it yet, as on a new site before its setup has run. The plugin could not lock the patch. Install the backend's dependencies first.
- A patch on a site whose `composer.json` sets `allow-plugins` to `false`, or turns the patches plugin off by name. Composer does not run the plugin then, so the patch would never be applied.

**Where the backend is not run from here.** With the `none` engine, or in a project that does not record an engine, the frontend is done and the Composer and Drush lines are printed under "Left to do", for you to run where the backend is. `add` cannot look in such a backend. Where the registry does not say whether a module is part of core, the `composer require` line names it, and a note says that a core module needs the enable line only.

**Patches.** A Drupal module in the registry may list patches. `add` shows each with its issue and writes it to `extra.patches` in the site's `composer.json`. It then runs `composer patches-relock`, and `composer patches-repatch` when the patched package is installed already, whether the site requires it or another package brought it in. When the site lacks `cweagans/composer-patches`, it allows the plugin and requires it, and the record says which of the two `add` did. Allowing it adds one key to `allow-plugins`, as Composer does when you answer its own question. A list gets the key, and a site with no list gets one. `true` already allows every plugin and is left as it is. A patch is skipped when the installed package is at or past the version that has the fix.

Whether a patch is applied is read from the site. `composer.json` only lists the patch. A patch that `composer.json` lists and `patches.lock.json` does not is locked and applied, so a run that stopped at the lock file is finished by the next one. Version 2 of the plugin does not record on a package which patches were applied to it. So when a patch is locked and its package is installed, `add` installs that package again with `composer reinstall`, which applies the patch. A patch that is locked for a package still to be installed is left alone.

**A project with no backend part.** The frontend is done, and what the module needs of a backend is listed under "Left to do": the modules to enable, their patches and their setup steps.

**Tools and their arguments.** Each tool is started directly, with its arguments as a list and no shell to read them, and with `--` before the names where the tool takes it: npm, pnpm, yarn, Composer and Drush do. On Windows a tool that is a batch file, as `npm` and `composer` are, can only be run by the command interpreter. It gets every argument in double quotes, and an argument with a quote, a percent sign or a line break in it is refused. That path is covered by tests of the command line it builds, and has not been run on a Windows machine yet.

**Setup.** Steps a module needs done by hand, such as creating a consumer, are printed under "Left to do". They are not run.

**When a tool fails.** The run stops there. The tool's output is printed, then what was done and what was not. The steps that were taken go on the record, and it asks the backend what is enabled by then. So running `drx add` again finishes the job and leaves the record of a run that never failed, and `drx remove` undoes what was done. A `drx remove` that fails keeps its record, and a second run takes out what is left. A file that cannot be written fails its step in the same way. `drx add` writes the record after each step, so a run that is killed still leaves the record of the steps it took. Ctrl-C stops the run after the step that is running, which the tool running it gets too, and records what was done. A second Ctrl-C stops it at once. With `--json` the error has the code `step-failed`, or `cancelled` after Ctrl-C, and next to the message a `failed` object with the `part`, the `step`, its `exitCode` and its `output`, and the `done` and `notDone` steps as arrays.

**Core or contributed.** The registry marks a core module with `core: true`, and a registry that marks any module is taken to mark them all. Against a registry that marks none, which is the published one today, `add` looks in the core the site has installed, under `web/core/modules`, and treats a package the site already requires as contributed. With no core installed it refuses that module and says to install the backend's dependencies first, since the CLI does not keep a list of core modules to guess from. A backend that is not run from here is the exception, described above.

At a terminal with no name, `drx add` lists the modules to pick from, shows the steps and asks before it changes anything.

### `drx remove <module...>`

Undoes what `drx add` did for a module, and nothing else. `drx module remove` is the same command. It takes `--dry-run`, `--yes`, `--module-registry`, `--refresh` and `--json`.

It needs the record and not the registry. A module the registry no longer lists is removed by the name or the package on its record. When the registry cannot be read and there is no copy of it, `remove` warns and goes ahead. With `--backend` it refuses instead, since it then cannot tell whether another module still needs a backend module, and an uninstall cannot be taken back. `--force` goes ahead all the same, with a warning.

It works from the record in `drx.config.json`:

- The package is uninstalled when `add` installed it, and taken out of the `modules` array when `add` listed it. A package or an entry the site had before stays, with a line saying so. The rest of the config file stays as you wrote it.
- Where `add` printed the line for you to add, `remove` prints the line for you to remove, under "Left to do". `add` could not read that config, so `remove` does not claim the entry was there before.
- A module with no record is refused, and the exit code is 1: `add` did nothing for it, so there is nothing to undo. That goes for a module the project does not have, and for one you installed yourself.
- A record written by an earlier version does not say who installed the package. `remove` then leaves the frontend alone and prints the lines that take it out.

The backend is left alone unless `--backend` is given. With it, `remove` undoes the rest of the record:

- It uninstalls the Drupal modules `add` enabled. A module that was enabled before `add` ran is not uninstalled.
- It takes out the Composer requirements `add` added, and the patches it wrote. A package that another package still requires only leaves `composer.json`. A package that loses a patch and stays installed is reinstalled without it. A patch that an earlier `remove` took out of `composer.json` before it stopped, and that is still in `patches.lock.json`, is locked again.
- With the last patch in `composer.json` it takes out `cweagans/composer-patches`, the key that allowed it and its `patches.lock.json`, each only when the record says `add` put it there. A plugin the site had stays. A plugin that another module's patch still needs stays too, and moves to the record of that module.
- Once Composer has taken packages out, `drush cr` rebuilds the caches, as after an `add`.
- A package stays required while a module in it is still enabled, so no enabled module loses its files. `remove` names the module.
- A requirement `add` added for a module it did not get to enable, as when the run failed part way, goes once Drupal says the module is not enabled. Until then it stays, and "Left to do" says why and what to run. The record says whether a module was enabled before `add` ran, and a requirement on such a module stays while nothing else brings the module in.
- Before it uninstalls a module it asks Drupal what else that would uninstall, with `drush pm:uninstall --simulate -- <module>`. Drupal uninstalls the modules that depend on one along with it. So a module that another enabled module depends on stays, with its requirement and its patches, and `remove` names what depends on it.
- Whether a module is enabled is asked twice, of `drush pm:list` and of the simulated uninstall. The first reads the site's configuration and the second its container, which can be out of date. When the two disagree, or one of them cannot be had, the module stays enabled and required, its record is not changed, and the commands are printed under "Left to do".
- When Drupal cannot be asked, nothing is uninstalled and the command is printed under "Left to do".
- A Drupal module that another Druxt module in the project needs stays. It moves to the record of that module when it has one, along with anything Drupal holds on to because of it, so removing that module takes it all out.

Whatever stays in place stays on the record, so a later `drx remove <module> --backend` can finish the job.

### `drx module`

With no command, at a terminal: a list of the modules that narrows as you type. Pick one and it is shown as `drx module info` shows it. Anywhere else it fails and names the commands.

### `drx module info <name>`

Shows one module, found by its registry name or its package name: the package, type, status, category, Druxt range, repository and website, and the backend modules it needs, with the ones that are part of Drupal core marked. When the registry marks no module as core, the text says so and `core` is `null` in the JSON. It is `false` only in a registry that marks the modules that are core. Inside a project it adds the installed version and the compatibility. It takes `--module-registry`, `--refresh` and `--json`.

A name that matches nothing exits with 1 and prints the closest names.

### `drx --help`, `drx <command> --help`, `drx --version`

Usage for the CLI or one command, and the version.

### Output and exit codes

- The result of a command goes to stdout: text, or one JSON document with `--json`.
- Progress, warnings, errors and prompts go to stderr.
- A command that fails exits with 1. With `--json` it also prints `{ "ok": false, "error": { "code", "message" } }` on stdout.

## At a terminal

`drx` with no command opens a menu when a person is at the terminal. It names the project you are in, which it reads from `drx.config.json`. Below that are the actions for where you are:

- Outside a project: create a site.
- Inside one: list, search or view modules, and view the project's details. Add or remove modules. Configuring a module and managing patches are listed as not available yet.

Each entry runs the command it stands for, so the menu and the commands cannot differ.

`drx init` with values missing is a guided run:

1. It asks for the directory, the starter when the registry has more than one, the layout, the engine with its database or URL, and whether to install.
2. It lists what it will do, from the directory it will create to the files it will remove.
3. It asks before it writes. Answer no, or press Ctrl-C at any prompt, and nothing has been written. The exit code is 1.

Every run that asked for something ends with the command that repeats it, with each choice as a flag:

```text
Repeat this with: drx init my-site --starter quickstart --layout monorepo --engine ddev --database mariadb --no-install --yes
```

### The wordmark and the header

The Druxt wordmark is drawn in two places only: at the start of a guided `init`, and above the menu. Other commands that print a report start with one line, `druxt` and the version. Both go to stderr.

The wordmark is not drawn with `--json`, without a terminal, under `CI`, or in a terminal narrower than its 58 columns. To turn it off yourself:

- `--no-banner` on `drx` or `drx init`, for one run.
- `"banner": false` in the [user configuration](#the-user-configuration), for every run.

### Colour and marks

Blue is the backend and green is the frontend: the wordmark runs from one to the other, and a part is printed in the colour of its role wherever parts are listed. The role is always there in words too. Each line on stderr starts with a mark, and the marks differ in shape as well as colour. A running step has one, a finished step another, and a warning and a failure have their own. `Warning:` and `Error:` are spelled out beside them.

| Setting              | What it does                                                              |
| -------------------- | ------------------------------------------------------------------------- |
| `NO_COLOR=1`         | No colour anywhere. It wins over `FORCE_COLOR`                            |
| `FORCE_COLOR=1`      | Colour with no terminal. `2` is 256 colours and `3` is 24-bit, `0` is off |
| `--json`             | Plain text, without marks or the wordmark                                 |
| No terminal, or `CI` | Plain text, without marks or the wordmark                                 |

A terminal with 16 colours gets its own blue and green. One that cannot draw Unicode gets `*`, `+`, `!` and `x` for the marks.

## CI and scripts

The CLI never asks anything when nobody is there to answer. Each of these is enough:

| Condition              | How                                              |
| ---------------------- | ------------------------------------------------ |
| No terminal            | stdin or stderr is not a terminal                |
| `CI` is set            | Most CI services set it                          |
| `DRX_NO_INTERACTIVE=1` | For a script run from a terminal                 |
| `--no-interactive`     | The same, as a flag, before or after the command |
| `--json`               | The command prints JSON and asks nothing         |

Prompts, the menu, the wordmark and animation are then all off. A value with a default takes it, and a value with none fails with a message naming the flag to pass. Bare `drx` prints its usage. `--yes` accepts the defaults and can be combined with any of them. `init` needs it only when no directory is given.

A complete unattended `init`:

```bash
npx @druxt/cli init my-site \
  --starter quickstart \
  --layout monorepo \
  --engine ddev \
  --no-install \
  --no-interactive \
  --json > result.json
```

stdout is the JSON result and nothing else. stderr has one plain line per step.

| Exit code | Meaning                                    |
| --------- | ------------------------------------------ |
| `0`       | The command did what it was asked          |
| `1`       | It did not. The message on stderr says why |

With `--json`, a failure prints `{ "ok": false, "error": { "code", "message" } }` on stdout, and `code` says which kind it was: `usage`, `not-available`, `registry`, `invalid-entry`, `unknown-starter`, `unknown-source`, `unknown-module`, `directory-not-empty`, `config`, `download`, `install`, `refused`, `step-failed` or `cancelled`. `refused` is `drx add` or `drx remove` declining before it takes a step. `step-failed` is a tool failing part way through one of them, and its error has the fields described under [`drx add`](#drx-add-module).

## The project configuration

`drx init` writes `drx.config.json` at the root of the site. Later commands find the project by it.

```json
{
  "layout": "monorepo",
  "line": "0.x",
  "starter": "quickstart",
  "source": "npm",
  "parts": [
    { "role": "frontend", "kind": "nuxt", "path": "nuxt" },
    {
      "role": "backend",
      "kind": "drupal",
      "path": "drupal",
      "engine": "ddev",
      "database": "mariadb"
    }
  ]
}
```

| Key       | What it holds                                                                                        |
| --------- | ---------------------------------------------------------------------------------------------------- |
| `layout`  | The arrangement of the parts: `monorepo`, `split` or `workspace`                                     |
| `line`    | The Druxt release line                                                                               |
| `starter` | The name of the starter the site was created from                                                    |
| `source`  | The name of the source its Druxt packages come from                                                  |
| `parts`   | Each part of the site: its `role` (`frontend` or `backend`), its `kind` and its `path` from the root |

A kind is `nuxt` or `drupal` in this version.

`drx add` keeps a record under `modules`, one entry for each module it added, of what it did and what it found in place:

```json
{
  "name": "breadcrumb",
  "package": "druxt-breadcrumb",
  "frontend": [{ "path": "nuxt", "installed": true, "listed": true }],
  "backend": [
    {
      "path": "drupal",
      "modules": [
        {
          "name": "decoupled_router",
          "package": "drupal/decoupled_router",
          "enabled": true,
          "required": false
        }
      ],
      "patches": []
    }
  ]
}
```

| Key                  | What it holds                                                                                                                   |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `frontend.installed` | `true` when `add` installed the package, `false` when the part had it                                                           |
| `frontend.listed`    | `true` when `add` wrote the entry in the config, `false` when it was there                                                      |
| `frontend.byHand`    | `true` when `add` could not write the entry and printed the line for you to add. Absent otherwise                               |
| `modules.enabled`    | `true` when `add` enabled the Drupal module, or Drupal enabled it along with one `add` did. `false` when it was enabled already |
| `modules.required`   | `true` when `add` added the Composer requirement. A core module has no `package`                                                |
| `patches`            | Each patch `add` wrote: its `package`, `description` and `url`, and the `module` it was written for                             |
| `patcher`            | Present when `add` brought the patches plugin: `required` for its Composer requirement, `allowed` for its `allow-plugins` key   |

The names in a record are handed to the same tools as those of the registry, and the file travels with a clone of the project. So they are checked as the file is read, by the rules for the same names in a registry. A value that breaks one makes the file invalid, and the message names the field.

Adding a module again adds to its entry and takes nothing from it. `drx remove` undoes what the entry says and keeps an entry for whatever it leaves behind. An entry written by an earlier version, with no `frontend` and no `enabled` or `required`, still reads: its modules count as both enabled and required by `add`.

A backend part also records the `engine` chosen at `init`, its `database` where the engine has one, and for the `none` engine the `baseUrl` of the backend. A file written before engines existed has none of the three and still reads. `drx info` prints them.

## The starter registry

A registry is a URL that answers `/<name>.json` for each starter, in the format [giget](https://github.com/unjs/giget) defines, and `/index.json` with the names. The public registry is the [`starters/`](starters/) directory of this repository.

```json
{
  "name": "quickstart",
  "tar": "https://codeload.github.com/druxt/quickstart/tar.gz/refs/heads/develop",
  "defaultDir": "my-druxt-site",
  "url": "https://github.com/druxt/quickstart",
  "druxt": {
    "line": "0.x",
    "layout": "monorepo",
    "parts": [
      { "role": "frontend", "kind": "nuxt", "path": "nuxt" },
      { "role": "backend", "kind": "drupal", "path": "drupal" }
    ],
    "requires": {
      "node": "16.18.1",
      "tools": ["PHP 8.3 or newer with Composer, or DDEV, or Lando"]
    },
    "maintained": "2026-11-15",
    "default": true,
    "steps": ["npm run setup", "npm run dev"],
    "backendUrl": {
      "file": ".env",
      "template": ".env.example",
      "variable": "BASE_URL"
    },
    "engines": [
      {
        "name": "ddev",
        "label": "DDEV",
        "commands": ["ddev"],
        "databases": ["mariadb"],
        "baseUrl": "http://quickstart-druxtsite.ddev.site",
        "steps": [
          "npm run setup",
          { "run": "ddev start", "dir": "drupal" },
          { "run": "ddev drupal-install", "dir": "drupal" },
          { "run": "ddev druxt-add-consumer", "dir": "drupal" },
          "npm run dev"
        ],
        "notes": [
          "ddev druxt-add-consumer prints OAUTH_CLIENT_ID. Copy it into .env before npm run dev."
        ],
        "files": ["drupal/.ddev"]
      }
    ],
    "install": {
      "runs": ["npm run setup"],
      "notes": ["npm run dev starts the backend again when it is not running."]
    }
  }
}
```

`name`, `tar`, `defaultDir`, `url`, `subdir` and `headers` are giget's fields. giget ignores the `druxt` object, so the same file works with `GIGET_REGISTRY=<url> npx giget quickstart`.

| Key in `druxt`      | What it holds                                                                                                       |
| ------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `line`              | The Druxt release line                                                                                              |
| `layout`            | The layout the starter has                                                                                          |
| `parts`             | The parts of the starter, as in the project configuration                                                           |
| `requires.node`     | The Node version the site runs on: a full version, or a major such as `22`                                          |
| `requires.tools`    | What else the site needs, each as a phrase to show the user                                                         |
| `requires.commands` | Superseded by `engines`. Still read from an entry that has no `engines`                                             |
| `maintained`        | The date the starter was last checked to work, as `YYYY-MM-DD`                                                      |
| `default`           | `true` for the starter `init` uses when none is named                                                               |
| `steps`             | Optional. The commands to run in the new site, in order, when no engine is chosen and for the `none` engine         |
| `engines`           | Optional. The ways the backend can be run, described below                                                          |
| `backendUrl`        | Optional. The `file` and `variable` the starter reads its backend URL from, and a `template` to start the file from |
| `install.runs`      | Optional. The steps the install runs itself, left out of "Next" after one, from an engine's steps too               |
| `install.notes`     | Optional. Lines printed under "Note" after an install                                                               |

`index.json` is `{ "revision": 3, "starters": ["quickstart"] }`. The revision is a whole number that goes up whenever the entries gain something a version of `drx` depends on. A `drx` whose bundled copy has a higher revision than the default registry reads the bundled copy, so a build made ahead of what is published keeps working.

An entry in `engines` has:

| Key         | What it holds                                                                                                                                                                                                                           |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `name`      | The name `--engine` takes. Lower case. `none` is taken                                                                                                                                                                                  |
| `label`     | The engine's name as the prompt shows it                                                                                                                                                                                                |
| `needs`     | Optional. What the engine needs on the machine, printed under "It needs". The label when absent                                                                                                                                         |
| `commands`  | The commands the engine needs on `PATH`, as bare names                                                                                                                                                                                  |
| `databases` | Optional. The databases it can be set up with, the default first                                                                                                                                                                        |
| `steps`     | What to run in the new site, in order. A step is a command, or `{ "run", "dir" }` for a command run in a directory                                                                                                                      |
| `notes`     | Optional. What to do by hand, printed after the steps                                                                                                                                                                                   |
| `files`     | Optional. Paths in the starter that the engine needs, relative to its root                                                                                                                                                              |
| `baseUrl`   | Optional. The URL the engine serves the backend at, when it is fixed                                                                                                                                                                    |
| `project`   | Optional. `{ "name", "files" }`: the project name the starter has, and the files that hold it. `init` writes a name made from the site's directory in its place, there and in `baseUrl`, so two sites from one starter are two projects |

A starter can also say what it still needs from a backend that exists already, in `druxt.existingBackend.notes`. `init` prints those lines when the `none` engine is chosen.

`init` removes the `files` of the engines that were not chosen. A path that two engines list is kept when either is chosen, and a directory that holds a kept path loses the rest of its contents. An absolute path, or one that leaves the starter, is refused when the entry is read, and again before anything is removed, which also stops a link in the starter from leading outside the site.

`init` looks each of the chosen engine's commands up on `PATH` without running it. On Windows it tries the extensions in `PATHEXT`. When one is missing it prints one warning and still creates the site:

```text
Warning: The ddev engine needs ddev. Not found on PATH: ddev. Install what is missing before you set up the site.
```

With `--json` the result has `engine`, `database`, `baseUrl`, `removed`, `notes` and a `commands` object with `satisfied`, `alternatives`, `found` and `missing`.

`requires.commands`, a list of alternatives such as `[["php", "composer"], ["ddev"]]`, is what an entry used before `engines`. It is read only from an entry with no `engines`, and warns when no alternative is complete.

`init` checks an entry before it downloads anything, and fails with a message naming the field that is wrong. It warns when the starter was last maintained more than a year ago, and when the running Node is not the one the starter needs.

The package includes a copy of the public registry. When the public registry cannot be read, `init` uses the copy and says so. A registry you name with `--registry` is never replaced by the copy.

## The module registry

The module commands read `https://cdn.jsdelivr.net/gh/druxt/modules@main/modules.json`, which the [druxt/modules](https://github.com/druxt/modules) repository publishes. The CLI reads `schemaVersion` 1. It refuses any other version with a message saying so, and ignores fields it has no use for.

The names in an entry become arguments of a package manager or a backend tool, so each is checked as the registry is read. A package name has to be one npm takes, and the name of a Drupal module has to be a machine name. A `composer.package` and the `package` of a patch have to be Composer names, as in `vendor/name`. A `composer.constraint` has to be a set of version constraints as Composer writes them, such as `^3.26 || ^4.0`, `>=1.0 <2.0` or `1.0 - 2.0`: versions with or without an operator, ranges, branches, aliases and stability flags. A word that is none of these is refused, and so is any word that begins with a hyphen. Anything else, such as a name that starts with a hyphen, makes the registry invalid, and the message names the entry and the field.

The registry is cached on disk:

- A copy under an hour old is used without a request. `--refresh` reads the registry anyway.
- An older copy is replaced by a new read.
- When the registry cannot be read, the copy is used whatever its age, and the command says so and how old it is.
- With no copy and no registry, the command fails.

`drx add` reads four optional fields of a Drupal module in an entry, and works without them:

| Field      | What it holds                                                                                                             |
| ---------- | ------------------------------------------------------------------------------------------------------------------------- |
| `core`     | `true` for a module that is part of Drupal core                                                                           |
| `composer` | The `package`, and a `constraint`, when the package is not `drupal/<name>`                                                |
| `patches`  | Each a `description` and a `url`, with the `package` it applies to, its `issue` and the version it is fixed in as `until` |
| `setup`    | Steps to do by hand once the module is enabled, each with a `title` and optionally a `command` and a `url`                |

The copy is kept in `~/.cache/drx`, or under `XDG_CACHE_HOME` when that is set. `DRX_CACHE_DIR` names another directory.

## The user configuration

`~/.config/drx/config.json` names starter registries, module registries and sources of your own. `DRX_CONFIG` points at another file, and `XDG_CONFIG_HOME` is used when it is set.

```json
{
  "registries": {
    "team": "https://example.com/starters"
  },
  "banner": false,
  "moduleRegistries": {
    "team": "https://example.com/modules.json"
  },
  "sources": {
    "next": { "type": "npm", "tag": "next" },
    "branch": { "type": "git", "url": "https://example.com/druxt.git", "ref": "main" }
  }
}
```

- `--registry team` reads starters from that URL. `GIGET_AUTH` is giget's own variable, and giget sends it as a bearer token with every tarball it downloads. The CLI also sends it to a registry you name, and never to the public registry.
- `--module-registry team` reads modules from that URL, with `GIGET_AUTH` sent to it in the same way.
- `"banner": false` stops the wordmark being drawn.
- `--source` takes `npm`, `git:<url>#<ref>`, or a name defined here. Only `npm` creates a site in this version. The others are read and answer that they are not available yet.

## Not there yet

- The `split` and `workspace` layouts. `--layout` accepts them and fails with a message.
- Sources other than `npm`.
- `drx module configure`. The command exists and fails with a message. `drx add` does not ask for a module's options.
- Commands to list, check and relock patches.
- Running a module's setup steps. They are printed.
- Adding to a Nuxt 4 site through Nuxt's own CLI. `drx add` edits `nuxt.config` itself, for Nuxt 2 and later alike.
- Making a wrapper component and upgrading a site.
- Kinds other than `nuxt` and `drupal`.
- `init --setup`, which would run the engine's steps. The flag exists and fails with a message, and `init` prints the steps.
- A database other than the one each quickstart engine is set up for. `--database` records the choice and does not change a file.
- A version check of the commands an engine needs. `init` checks that `php` is on `PATH`, not that it is 8.3 or newer.
- The same check in `drx info`. A project does not record what its starter requires, so `info` would have to read the registry again.
- A published public registry. Until this repository is public, `init` reads the copy in the package.

## Development

See [CONTRIBUTING.md](CONTRIBUTING.md).

```bash
npm install
npm run build
npm test
```

## Licence

[MIT](LICENSE)
