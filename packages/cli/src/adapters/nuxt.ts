import { existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import {
  addModuleNotAvailable,
  type KindAdapter,
  type PackageVersion,
} from './adapter.js'
import { readJsonObject, stringMap } from './read-json.js'

const CONFIG_FILES = ['js', 'ts', 'mjs', 'cjs', 'mts'].map(
  (extension) => `nuxt.config.${extension}`
)

/** The framework itself, then the Druxt packages of either naming scheme. */
const FRAMEWORK = 'nuxt'
const DRUXT_PACKAGE = /^(druxt|druxt-.+|@druxt\/.+)$/

/** The package that is Druxt itself, under each naming scheme. */
const DRUXT_CORE = ['druxt', '@druxt/core']

async function declared(dir: string): Promise<Record<string, string>> {
  const manifest = await readJsonObject(join(dir, 'package.json'))
  return {
    ...stringMap(manifest, 'devDependencies'),
    ...stringMap(manifest, 'dependencies'),
  }
}

/**
 * The package.json of an installed package, as Node finds it from `dir`: in
 * the nearest node_modules on the way up, which is the project's root when
 * its workspaces are hoisted.
 */
async function installedManifest(dir: string, name: string) {
  for (let from = resolve(dir); ; from = dirname(from)) {
    const manifest = await readJsonObject(
      join(from, 'node_modules', name, 'package.json')
    )
    if (manifest || dirname(from) === from) return manifest
  }
}

/** The version of a package installed for the part, or null. */
async function installedVersion(
  dir: string,
  name: string
): Promise<string | null> {
  const manifest = await installedManifest(dir, name)
  return typeof manifest?.version === 'string' ? manifest.version : null
}

async function packageVersion(
  dir: string,
  name: string
): Promise<PackageVersion | undefined> {
  const ranges = await declared(dir)
  // Own keys only, so a name such as `constructor` is not read off the prototype.
  const range = Object.hasOwn(ranges, name) ? (ranges[name] ?? null) : null
  const installed = await installedVersion(dir, name)
  if (range === null && installed === null) return undefined
  return { name, range, installed }
}

export const nuxtAdapter: KindAdapter = {
  kind: 'nuxt',
  role: 'frontend',

  async detect(dir) {
    if (CONFIG_FILES.some((file) => existsSync(join(dir, file)))) return true
    return FRAMEWORK in (await declared(dir))
  },

  async packages(dir) {
    const ranges = await declared(dir)
    const names = Object.keys(ranges)
      .filter((name) => name === FRAMEWORK || DRUXT_PACKAGE.test(name))
      .sort((a, b) =>
        a === FRAMEWORK ? -1 : b === FRAMEWORK ? 1 : a.localeCompare(b)
      )

    const versions: PackageVersion[] = []
    for (const name of names) {
      versions.push({
        name,
        range: ranges[name] ?? null,
        installed: await installedVersion(dir, name),
      })
    }
    return versions
  },

  async druxt(dir) {
    const found: PackageVersion[] = []
    for (const name of DRUXT_CORE) {
      const version = await packageVersion(dir, name)
      if (version) found.push(version)
    }
    // The package the part asks for, before one that is only installed, which
    // may belong to another part or the root of the workspace.
    return found.find(({ range }) => range !== null) ?? found[0]
  },

  package: packageVersion,

  addModule: addModuleNotAvailable,
}
