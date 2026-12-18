import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { defineCommand, type ArgsDef } from 'citty'
import { assertKnownOptions } from '../args.js'
import {
  checkCommands,
  describeAlternatives,
  type CommandCheck,
} from '../commands-on-path.js'
import type { Choice, CliContext, Prompter } from '../context.js'
import { writeBackendUrl } from '../engines/backend-url.js'
import {
  assertBaseUrl,
  chooseEngine,
  missingCommandsWarning,
  stepLines,
  type EngineChoice,
} from '../engines/choose.js'
import { removeEngineFiles } from '../engines/files.js'
import {
  renamed,
  renameProject,
  siteProjectName,
} from '../engines/project-name.js'
import { DrxError } from '../errors.js'
import {
  assertLayoutAvailable,
  AVAILABLE_LAYOUTS,
  isLayout,
  LAYOUTS,
  type Layout,
} from '../layouts.js'
import { columns, createOutput, type Output } from '../output.js'
import {
  CONFIG_FILE,
  loadProjectConfig,
  writeProjectConfig,
  type ModuleRecord,
  type ProjectConfig,
} from '../project.js'
import type { StarterEntry, StarterInstall } from '../registry/entry.js'
import { repeatCommand, shellQuote } from '../repeat.js'
import {
  defaultStarter,
  openRegistry,
  type Registry,
} from '../registry/registry.js'
import {
  assertSourceAvailable,
  DEFAULT_SOURCE,
  resolveSource,
} from '../sources.js'
import { loadUserConfig, resolveRegistryUrl } from '../user-config.js'

/** A starter not maintained for this long gets a warning. */
const STALE_AFTER_DAYS = 365

const args = {
  dir: {
    type: 'positional',
    required: false,
    description: 'The directory to create the site in',
  },
  starter: {
    type: 'string',
    valueHint: 'name',
    description:
      'The starter to create the site from (default: the default of the registry)',
  },
  layout: {
    type: 'enum',
    options: [...LAYOUTS],
    description: `How the parts of the site are put together (available: ${AVAILABLE_LAYOUTS.join(', ')})`,
  },
  registry: {
    type: 'string',
    valueHint: 'url',
    description:
      'A starter registry: a URL, or a name from the user configuration',
  },
  source: {
    type: 'string',
    valueHint: 'name',
    description: `Where the Druxt packages come from (default: ${DEFAULT_SOURCE})`,
  },
  engine: {
    type: 'string',
    valueHint: 'name',
    description:
      'How the backend runs: an engine of the starter, or none for a backend that exists already',
  },
  database: {
    type: 'string',
    valueHint: 'name',
    description: 'The database, where the engine offers a choice',
  },
  'base-url': {
    type: 'string',
    valueHint: 'url',
    description: 'With --engine none: the URL of the backend',
  },
  'keep-engines': {
    type: 'boolean',
    description: 'Keep the files of the engines that were not chosen',
  },
  banner: {
    type: 'boolean',
    description: 'Draw the wordmark at the start of a guided run',
    negativeDescription: 'Do not draw the wordmark',
  },
  setup: {
    type: 'boolean',
    description:
      'Run the steps of the engine after creating the site (not available yet)',
  },
  install: {
    type: 'boolean',
    description: 'Install the dependencies of the site after creating it',
    negativeDescription: 'Do not install the dependencies of the site',
  },
  force: {
    type: 'boolean',
    description: 'Write into a directory that exists and is not empty',
  },
  yes: {
    type: 'boolean',
    alias: 'y',
    description: 'Accept the default for everything not given, and ask nothing',
  },
  json: {
    type: 'boolean',
    description: 'Print the result as JSON on stdout',
  },
} satisfies ArgsDef

interface InitOptions {
  dir?: string
  starter?: string
  layout?: Layout
  registry?: string
  source?: string
  engine?: string
  database?: string
  baseUrl?: string
  keepEngines: boolean
  setup: boolean
  /** False when --no-banner was given. */
  banner?: boolean
  install?: boolean
  force: boolean
  yes: boolean
}

/** A string option's value, or an error when it was given with none. */
function valueOf(name: string, value: unknown): string | undefined {
  if (value === undefined) return undefined
  if (typeof value !== 'string' || value.trim() === '') {
    throw new DrxError('usage', `--${name} needs a value.`)
  }
  return value
}

/** One starter as a choice: its line, the Node it needs and what it is. */
function starterChoice(entry: StarterEntry): Choice<string> {
  const { line, requires, description } = entry.druxt
  const about = description ?? requires.tools.join('; ')
  return {
    value: entry.name,
    label: entry.name,
    hint: `${line}, Node ${requires.node}. ${about}`.trim(),
  }
}

/** The starter the flags name, or the default of the registry. */
async function namedOrDefaultStarter(
  registry: Registry,
  options: InitOptions
): Promise<StarterEntry> {
  if (options.starter) return registry.entry(options.starter)
  const entry = await defaultStarter(registry)
  if (!entry) {
    const names = await registry.names()
    throw new DrxError(
      'unknown-starter',
      `The registry marks no starter as the default. Pass --starter with one of: ${names.join(', ')}.`
    )
  }
  return entry
}

async function askStarter(
  registry: Registry,
  names: string[],
  context: CliContext
): Promise<StarterEntry> {
  const entries: StarterEntry[] = []
  for (const name of names) entries.push(await registry.entry(name))
  const initial = entries.find((entry) => entry.druxt.default)?.name
  const chosen = await context.prompter.select({
    message: 'Which starter?',
    choices: entries.map(starterChoice),
    ...(initial ? { initial } : {}),
  })
  return entries.find((entry) => entry.name === chosen) as StarterEntry
}

async function chooseLayout(
  entry: StarterEntry,
  options: InitOptions,
  context: CliContext,
  canAsk: boolean
): Promise<Layout> {
  const own = entry.druxt.layout
  let layout = options.layout
  if (!layout && canAsk) {
    layout = await context.prompter.select({
      message: 'Which layout?',
      choices: LAYOUTS.map((value) => ({
        value,
        label: value,
        ...(AVAILABLE_LAYOUTS.includes(value)
          ? {}
          : { hint: 'not available yet', disabled: true }),
      })),
      initial: own,
    })
  }
  layout ??= own
  assertLayoutAvailable(layout)
  if (layout !== own) {
    throw new DrxError(
      'not-available',
      `The ${entry.name} starter has the ${own} layout and cannot be created as ${layout}.`
    )
  }
  return layout
}

/** The directory to create, checked against what is already there. */
function targetDirectory(cwd: string, dir: string, force: boolean): string {
  const target = resolve(cwd, dir)
  if (!existsSync(target)) return target
  if (!statSync(target).isDirectory()) {
    throw new DrxError(
      'directory-not-empty',
      `${target} is a file, not a directory.`
    )
  }
  if (!force && readdirSync(target).length > 0) {
    throw new DrxError(
      'directory-not-empty',
      `${target} exists and is not empty. Choose another directory, or pass --force to write into it.`
    )
  }
  return target
}

/** True when `running` is the version `needed` names, or one inside it. */
function nodeSatisfies(running: string, needed: string): boolean {
  const version = needed.replace(/^v/, '')
  return running === version || running.startsWith(`${version}.`)
}

function warnAboutStarter(
  entry: StarterEntry,
  engine: EngineChoice | undefined,
  target: string,
  context: CliContext,
  output: Output
): CommandCheck | null {
  const { requires, maintained, parts } = entry.druxt
  if (!nodeSatisfies(context.nodeVersion, requires.node)) {
    output.warn(
      `The ${entry.name} starter needs Node ${requires.node} and this is Node ${context.nodeVersion}. Switch before you install or run the site.`
    )
  }
  const age = context.now().getTime() - new Date(maintained).getTime()
  if (age > STALE_AFTER_DAYS * 24 * 60 * 60 * 1000) {
    output.warn(
      `The ${entry.name} starter was last maintained on ${maintained} and may no longer work.`
    )
  }
  for (const part of parts) {
    if (!existsSync(join(target, part.path))) {
      output.warn(
        `The starter has no ${part.path}/ directory, which its registry entry names as the ${part.role} part.`
      )
    }
  }

  if (engine) {
    // The chosen engine's commands are the ones that matter. An engine with
    // none, such as a backend that exists already, has nothing to check.
    if (engine.commands.length === 0) return null
    const check = checkCommands([engine.commands], context.findCommand)
    if (!check.satisfied) {
      output.warn(
        missingCommandsWarning(engine.name, engine.commands, check.missing)
      )
    }
    return check
  }

  if (!requires.commands) return null
  const commands = checkCommands(requires.commands, context.findCommand)
  if (!commands.satisfied) {
    const advice =
      commands.alternatives.length > 1
        ? 'Install the commands of one alternative'
        : 'Install what is missing'
    output.warn(
      `The ${entry.name} starter needs ${describeAlternatives(commands.alternatives)}. Not found on PATH: ${commands.missing.join(', ')}. ${advice} before you set up the site.`
    )
  }
  return commands
}

/** Everything `init` has settled before it writes anything. */
interface Plan {
  entry: StarterEntry
  layout: Layout
  engine: EngineChoice | undefined
  dir: string
  target: string
  /** True when the directory holds files already, which are the user's. */
  held: boolean
  install: boolean
}

/** The nearest directory above a path that is a git repository, if any. */
function enclosingRepository(target: string): string | undefined {
  for (let dir = dirname(target); ; dir = dirname(dir)) {
    if (existsSync(join(dir, '.git'))) return dir
    if (dirname(dir) === dir) return undefined
  }
}

/**
 * Whether the install ran the steps its entry says it runs. An entry with no
 * `done` check is taken at its word.
 */
function installFinished(target: string, install: StarterInstall): boolean {
  if (!install.done) return true
  let text: string
  try {
    text = readFileSync(join(target, install.done.file), 'utf8')
  } catch {
    return false
  }
  return (install.done.contains ?? []).every((piece) => text.includes(piece))
}

/** What a guided run is about to do, for the user to confirm. */
function summary(plan: Plan, options: InitOptions, output: Output): string[] {
  const { entry, engine } = plan
  const rows = [
    ['Create', plan.target],
    [
      'From',
      `the ${entry.name} starter (${entry.druxt.line}), ${plan.layout} layout`,
    ],
  ]
  if (engine) {
    rows.push([
      'Backend',
      engine.baseUrl
        ? `a backend that exists already, at ${engine.baseUrl}`
        : `${engine.name} engine${engine.database ? `, ${engine.database} database` : ''}`,
    ])
    if (engine.remove.length > 0) {
      rows.push(
        options.keepEngines
          ? ['Keep', 'the files of every engine']
          : plan.held
            ? ['Keep', 'the files of every engine: the directory is not empty']
            : ['Remove', 'the files of the other engines']
      )
    }
    const where = entry.druxt.backendUrl
    if (engine.writeUrl && where) {
      rows.push(
        plan.held && existsSync(join(plan.target, where.file))
          ? [
              'Keep',
              `${where.file} as it is: set ${where.variable}=${engine.writeUrl} in it yourself`,
            ]
          : ['Write', `${where.variable}=${engine.writeUrl} to ${where.file}`]
      )
    }
  }
  rows.push(['Install', plan.install ? 'yes' : 'no'])

  return [
    'This will:',
    // The label of the backend row is in the colour of a backend part.
    ...columns(rows, '  ').map((line) =>
      line.replace(
        /^( +)(Backend)/,
        (_, indent: string, label: string) =>
          `${indent}${output.err.role('backend', label)}`
      )
    ),
  ]
}

/** The arguments that run the same `init` again with nothing to ask. */
function repeatArguments(plan: Plan, options: InitOptions): string[] {
  const { engine } = plan
  return [
    'init',
    // A relative name that starts with a hyphen would be read as an option.
    !isAbsolute(plan.dir) && plan.dir.startsWith('-')
      ? `./${plan.dir}`
      : plan.dir,
    '--starter',
    plan.entry.name,
    '--layout',
    plan.layout,
    ...(engine ? ['--engine', engine.name] : []),
    ...(engine?.database ? ['--database', engine.database] : []),
    ...(engine?.baseUrl ? ['--base-url', engine.baseUrl] : []),
    ...(options.registry ? ['--registry', options.registry] : []),
    ...(options.source ? ['--source', options.source] : []),
    ...(options.keepEngines ? ['--keep-engines'] : []),
    plan.install ? '--install' : '--no-install',
    ...(options.force ? ['--force'] : []),
    '--yes',
  ]
}

/**
 * Settles every choice, asking for what the flags left out. Nothing is
 * written here, so cancelling a prompt leaves the disk as it was.
 */
async function plan(
  registry: Registry,
  options: InitOptions,
  context: CliContext,
  canAsk: boolean
): Promise<Plan> {
  // With one starter, or one named, there is no starter to ask about and the
  // directory prompt can offer that starter's own default.
  const names = options.starter ? [] : await registry.names()
  const askForStarter = canAsk && names.length > 1
  let entry = askForStarter
    ? undefined
    : await namedOrDefaultStarter(registry, options)

  const defaultDir = (entry ?? (await defaultStarter(registry)))?.defaultDir
  const dir =
    options.dir ??
    (canAsk
      ? await context.prompter.text({
          message: 'Where should the site be created?',
          initial: defaultDir ?? entry?.name ?? 'my-druxt-site',
        })
      : (defaultDir ?? (entry as StarterEntry).name))
  const target = targetDirectory(context.cwd, dir, options.force)
  // Looked at before the download, which fills the directory.
  const held = existsSync(target) && readdirSync(target).length > 0

  entry ??= await askStarter(registry, names, context)
  const layout = await chooseLayout(entry, options, context, canAsk)
  const chosen = await chooseEngine(entry, options, context, canAsk)
  // The starter's project name gives way to the site's, in the URL too.
  const projectName = chosen?.project ? siteProjectName(target) : undefined
  const engine =
    chosen?.project && projectName
      ? {
          ...chosen,
          projectName,
          ...(chosen.writeUrl
            ? {
                writeUrl: renamed(chosen.writeUrl, chosen.project, projectName),
              }
            : {}),
          ...(chosen.baseUrl
            ? { baseUrl: renamed(chosen.baseUrl, chosen.project, projectName) }
            : {}),
        }
      : chosen
  const install =
    options.install ??
    (canAsk
      ? await context.prompter.confirm({
          message: 'Install its dependencies now?',
          initial: false,
        })
      : false)

  return { entry, layout, engine, dir, target, held, install }
}

async function runInit(
  options: InitOptions,
  shared: CliContext,
  output: Output
): Promise<void> {
  // --json never asks: a script reading stdout cannot answer.
  const canAsk = shared.interactive && !options.yes && !output.json
  if (!options.dir && !canAsk && !options.yes) {
    // Why nothing was asked: the terminal may be there and the questions off.
    const why = shared.questionsOff
      ? `, and ${shared.questionsOff} turns the questions off`
      : shared.interactive
        ? ', and nothing is asked with --json'
        : ' and there is no terminal to ask on'
    throw new DrxError(
      'usage',
      `No directory was given${why}. Pass a directory, as in "drx init my-site", or --yes to use the default of the starter.`
    )
  }
  if (options.setup) {
    throw new DrxError(
      'not-available',
      '--setup is not available yet. init prints the steps for you to run.'
    )
  }
  if (options.baseUrl) assertBaseUrl(options.baseUrl)

  // Everything that can fail without the network is checked before it is used.
  const userConfig = await loadUserConfig(shared.env)
  const source = resolveSource(options.source ?? DEFAULT_SOURCE, userConfig)
  assertSourceAvailable(source)
  if (options.layout) assertLayoutAvailable(options.layout)
  const registryUrl = options.registry
    ? resolveRegistryUrl(options.registry, userConfig)
    : undefined

  // A run that will ask for the basics is a guided one, and opens with the
  // wordmark. Any other run gets the small header.
  const guided =
    canAsk && (!options.dir || !options.layout || options.install === undefined)
  const drawn =
    guided &&
    output.banner({
      ...(options.banner === undefined ? {} : { flag: options.banner }),
      ...(userConfig.banner === undefined
        ? {}
        : { configured: userConfig.banner }),
    })
  if (!drawn) output.header()

  // The prompts are counted, so a run that asked for something can end by
  // saying how to repeat it without being asked.
  let asked = 0
  const counting =
    <T extends unknown[], R>(ask: (...args: T) => Promise<R>) =>
    (...args: T) => {
      asked += 1
      return ask(...args)
    }
  const context: CliContext = {
    ...shared,
    prompter: {
      text: counting(shared.prompter.text),
      select: counting(shared.prompter.select) as Prompter['select'],
      search: counting(shared.prompter.search) as Prompter['search'],
      pickMany: shared.prompter.pickMany,
      confirm: counting(shared.prompter.confirm),
    },
  }

  const registry = await openRegistry({
    ...(registryUrl ? { url: registryUrl } : {}),
    defaultUrl: context.defaultRegistry,
    bundledDir: context.bundledRegistryDir,
    fetch: context.fetch,
    ...(context.env.GIGET_AUTH ? { auth: context.env.GIGET_AUTH } : {}),
  })
  if (registry.origin === 'bundled') {
    // One line: the fallback is routine while a registry cannot be read.
    output.note(
      `Reading starters from the copy bundled with this version. ${registry.fallbackReason}`
    )
  } else if (output.decorated) {
    output.done(`Read the starters from ${registry.location}.`)
  } else {
    output.note(`Reading starters from ${registry.location}.`)
  }

  let settled: Plan
  try {
    settled = await plan(registry, options, context, canAsk)
    if (asked > 0) {
      output.line()
      for (const line of summary(settled, options, output)) output.line(line)
      output.line()
      const go = await context.prompter.confirm({
        message: 'Create the site?',
        initial: true,
      })
      if (!go) throw new DrxError('cancelled', 'Cancelled.')
    }
  } catch (error) {
    if (error instanceof DrxError && error.code === 'cancelled') {
      throw new DrxError('cancelled', 'Cancelled. Nothing was written.')
    }
    throw error
  }
  const { entry, layout, engine, target, install } = settled
  // The questions may have waited a while, and the directory may have filled
  // in the meantime. Without --force that is refused as it is up front, and
  // with it the files there are kept as anyone's are.
  targetDirectory(context.cwd, target, options.force)
  const held =
    settled.held || (existsSync(target) && readdirSync(target).length > 0)

  // The record of what `drx add` did is the project's own. A starter knows
  // nothing of it, and without it nothing that was added could be removed.
  let kept: ModuleRecord[] = []
  if (held && existsSync(join(target, CONFIG_FILE))) {
    try {
      kept = (await loadProjectConfig(target)).modules ?? []
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error)
      output.warn(
        `The ${CONFIG_FILE} that was in ${target} could not be read, so no record of added modules was kept from it. ${detail}`
      )
    }
  }

  const repository = enclosingRepository(target)
  if (repository) {
    output.warn(
      `${target} is inside the git repository at ${repository}. The site will be part of that repository's tree, and may pick up its tool versions.`
    )
  }

  // Looked at before the download, which fills the directory: a file of the
  // user's own that the backend URL would be written to.
  const urlFile = entry.druxt.backendUrl?.file
  const urlFileHeld =
    held && urlFile !== undefined && existsSync(join(target, urlFile))

  output.note(`Fetching the ${entry.name} starter from ${entry.tar}.`)
  try {
    await context.download(`starter:${entry.name}`, {
      // The entry is already read and checked, so giget is handed it as it
      // is and looks nothing up.
      providers: {
        starter: () => ({
          name: entry.name,
          // giget keeps the archive under the name and the version, and
          // unpacks the kept one when a fetch fails. The version is the
          // address, so the kept archive is only ever this entry's own.
          version: createHash('sha256').update(entry.tar).digest('hex'),
          tar: entry.tar,
          ...(entry.subdir ? { subdir: entry.subdir } : {}),
          ...(entry.headers ? { headers: entry.headers } : {}),
        }),
      },
      registry: false,
      dir: target,
      // The directory was checked above, with --force taken into account.
      force: true,
      silent: true,
    })
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error)
    throw new DrxError(
      'download',
      `Could not fetch the ${entry.name} starter: ${detail}`
    )
  }
  output.done(`Fetched the ${entry.name} starter.`)

  let removed: string[] = []
  if (engine && !options.keepEngines) {
    // In a directory that held files, a path of another engine may be the
    // user's own, and --force was a yes to writing, not to deleting.
    const paths = await removeEngineFiles(
      target,
      engine.remove,
      engine.keep,
      held
    )
    if (held && paths.length > 0) {
      output.warn(
        `${target} was not empty, so the files of the engines not chosen were left in place: ${paths.join(', ')}. --force writes the files of the starter and deletes nothing.`
      )
    } else if (paths.length > 0) {
      removed = paths
      output.did(
        `Removed the files of the engines not chosen: ${removed.join(', ')}.`
      )
    }
  }
  if (engine?.project && engine.projectName) {
    const files = await renameProject(
      target,
      engine.project,
      engine.projectName
    )
    if (files.length > 0) {
      output.did(
        `Named the ${engine.name} project ${engine.projectName}, in ${files.join(', ')}.`
      )
    }
  }
  if (engine?.writeUrl) {
    const where = entry.druxt.backendUrl
    if (where && urlFileHeld) {
      // --force is a yes to writing the starter's files, and the user's own
      // settings are not one of them.
      output.warn(
        `${where.file} was in ${target} already, so it was left as it is. Set ${where.variable}=${engine.writeUrl} in it yourself.`
      )
    } else if (where) {
      await writeBackendUrl(target, where, engine.writeUrl)
      output.did(`Wrote ${where.variable}=${engine.writeUrl} to ${where.file}.`)
    } else if (engine.baseUrl) {
      output.warn(
        `The ${entry.name} starter does not say where it reads its backend URL from. Point it at ${engine.baseUrl} yourself.`
      )
    }
  }

  const config: ProjectConfig = {
    layout,
    line: entry.druxt.line,
    starter: entry.name,
    source: source.name,
    // The choice is recorded on every backend part, for the commands that
    // will run tools in it.
    parts: entry.druxt.parts.map((part) =>
      engine && part.role === 'backend'
        ? {
            ...part,
            engine: engine.name,
            ...(engine.database ? { database: engine.database } : {}),
            ...(engine.baseUrl ? { baseUrl: engine.baseUrl } : {}),
          }
        : part
    ),
    ...(kept.length > 0 ? { modules: kept } : {}),
  }
  await writeProjectConfig(target, config)
  if (kept.length > 0) {
    output.note(
      `Kept the record of the ${kept.length} module${kept.length === 1 ? '' : 's'} drx add put in this project.`
    )
  }
  const commands = warnAboutStarter(entry, engine, target, context, output)

  if (install) {
    output.note('Installing dependencies. This can take a few minutes.')
    try {
      await context.install(target)
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error)
      throw new DrxError(
        'install',
        `The site was created in ${target}, but installing its dependencies failed: ${detail}`
      )
    }
    output.done('Installed dependencies.')
  }

  const fromCwd = relative(context.cwd, target)
  const inside = fromCwd !== '' && !fromCwd.startsWith('..')
  // A step the install ran is not left to run: running a setup twice can
  // undo the first.
  const declared = install ? entry.druxt.install : undefined
  const finished = declared ? installFinished(target, declared) : false
  const ran = finished ? declared : undefined
  const shown = inside && !isAbsolute(fromCwd) ? fromCwd : target
  const next = [
    // A name that starts with a hyphen is written as a path: a shell reads
    // "cd -" as the previous directory, and "cd -x" as an option.
    `cd ${shellQuote(shown.startsWith('-') ? `./${shown}` : shown)}`,
    ...stepLines(
      (engine ? engine.steps : (entry.druxt.steps ?? [])).filter(
        (step) => !(typeof step === 'string' && ran?.runs?.includes(step))
      )
    ),
  ]
  const { requires } = entry.druxt
  const needs = engine ? [engine.needs] : requires.tools
  const notes = [
    ...(engine?.notes ?? []),
    ...(ran?.notes ?? []),
    ...(declared && !finished
      ? [
          'The install did not finish the setup, so it is still listed. It needs what the lines above name.',
        ]
      : []),
  ]

  output.result(
    {
      ok: true,
      directory: target,
      registry: { origin: registry.origin, location: registry.location },
      ...config,
      installed: install,
      requires,
      engine: engine?.name ?? null,
      database: engine?.database ?? null,
      baseUrl: engine?.baseUrl ?? null,
      removed,
      commands,
      next,
      notes,
    },
    [
      `Created a Druxt site in ${target} from the ${entry.name} starter.`,
      '',
      'It needs:',
      `  Node ${requires.node}`,
      ...needs.map((tool) => `  ${tool}`),
      '',
      'Next:',
      ...next.map((step) => `  ${step}`),
      ...(notes.length > 0
        ? ['', 'Note:', ...notes.map((note) => `  ${note}`)]
        : []),
    ].join('\n')
  )

  if (asked > 0) {
    output.line()
    output.line(
      `Repeat this with: ${repeatCommand(repeatArguments(settled, options))}`
    )
  }
}

export function initCommand(context: CliContext) {
  return defineCommand({
    meta: {
      name: 'init',
      description: 'Create a Druxt site from a starter',
    },
    args,
    async run({ args: parsed, rawArgs }) {
      assertKnownOptions(rawArgs, args, 'init')
      const options: InitOptions = {
        force: parsed.force === true,
        yes: parsed.yes === true,
        keepEngines: parsed['keep-engines'] === true,
        setup: parsed.setup === true,
      }
      const engine = valueOf('engine', parsed.engine)
      const database = valueOf('database', parsed.database)
      const baseUrl = valueOf('base-url', parsed['base-url'])
      if (engine) options.engine = engine
      if (database) options.database = database
      if (baseUrl) options.baseUrl = baseUrl
      const dir = valueOf('dir', parsed.dir)
      const starter = valueOf('starter', parsed.starter)
      const registry = valueOf('registry', parsed.registry)
      const source = valueOf('source', parsed.source)
      if (dir) options.dir = dir
      if (starter) options.starter = starter
      if (registry) options.registry = registry
      if (source) options.source = source
      if (isLayout(parsed.layout)) options.layout = parsed.layout
      if (typeof parsed.install === 'boolean') options.install = parsed.install
      if (typeof parsed.banner === 'boolean') options.banner = parsed.banner

      await runInit(
        options,
        context,
        createOutput(context, parsed.json === true)
      )
    },
  })
}
