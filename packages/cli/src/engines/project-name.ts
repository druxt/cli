import { createHash } from 'node:crypto'
import { readFile, realpath, writeFile } from 'node:fs/promises'
import { basename, isAbsolute, join, relative, sep } from 'node:path'

/** The longest label a host name may have. */
const LABEL = 63

/** The name a starter gives its engine's project, and the files that hold it. */
export interface EngineProject {
  name: string
  files: string[]
}

/**
 * A project name for a site: its directory's name in lower case, with every
 * run of other characters as one hyphen. Engines use the name as a host name,
 * so a name longer than a label is cut short and ends in a hash of the whole,
 * which keeps two long names apart.
 */
export function siteProjectName(target: string): string {
  // One pass over the characters, so the time grows with the name's length
  // whatever it holds.
  let name = ''
  for (const char of basename(target).toLowerCase()) {
    const kept = /[a-z0-9]/.test(char)
    if (kept) name += char
    else if (name !== '' && !name.endsWith('-')) name += '-'
  }
  if (name.endsWith('-')) name = name.slice(0, -1)
  if (name.length > LABEL) {
    const hash = createHash('sha256').update(name).digest('hex').slice(0, 8)
    name = `${name.slice(0, LABEL - 9).replace(/-+$/, '')}-${hash}`
  }
  return name || 'druxt-site'
}

/** The text with the starter's project name replaced by the site's. */
export function renamed(text: string, project: EngineProject, name: string) {
  return text.split(project.name).join(name)
}

/**
 * Writes the site's project name where the starter had its own, in each file
 * the starter lists. A file that resolves outside the site, through a link,
 * is left alone. Returns the files it changed.
 */
export async function renameProject(
  target: string,
  project: EngineProject,
  name: string
): Promise<string[]> {
  const changed: string[] = []
  const site = await realpath(target)
  for (const file of project.files) {
    let path: string
    let text: string
    try {
      path = await realpath(join(target, file))
      text = await readFile(path, 'utf8')
    } catch {
      continue
    }
    const inside = relative(site, path)
    if (
      inside === '..' ||
      inside.startsWith(`..${sep}`) ||
      isAbsolute(inside)
    ) {
      continue
    }
    const next = renamed(text, project, name)
    if (next === text) continue
    await writeFile(path, next)
    changed.push(file)
  }
  return changed
}
