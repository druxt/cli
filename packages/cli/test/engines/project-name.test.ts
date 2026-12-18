import { mkdirSync, readFileSync, symlinkSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, test } from 'vitest'
import {
  renameProject,
  siteProjectName,
} from '../../src/engines/project-name.js'
import { cleanTmp, tmp, writeTree } from '../helpers/tmp.js'

afterEach(cleanTmp)

describe('siteProjectName', () => {
  test('keeps a name that fits in a host name label', () => {
    expect(siteProjectName(`/tmp/${'a'.repeat(63)}`)).toBe('a'.repeat(63))
  })

  test('shortens a longer name to 63 characters, the same way each time', () => {
    const long = siteProjectName(`/tmp/${'a'.repeat(64)}`)
    expect(long).toHaveLength(63)
    expect(long).toMatch(/^a+-[0-9a-f]{8}$/)
    expect(siteProjectName(`/tmp/${'a'.repeat(64)}`)).toBe(long)
    expect(siteProjectName(`/tmp/${'a'.repeat(65)}`)).not.toBe(long)
  })
})

describe('renameProject', () => {
  const project = {
    name: 'starter',
    files: ['config.yaml', 'linked.yaml', 'dir/inner.yaml'],
  }

  test('changes no file outside the site through a link', async () => {
    const outside = tmp('drx-outside-')
    writeTree(outside, {
      'secret.yaml': 'name: starter\n',
      'inner.yaml': 'name: starter\n',
    })
    const site = tmp('drx-site-')
    writeTree(site, { 'config.yaml': 'name: starter\n' })
    symlinkSync(join(outside, 'secret.yaml'), join(site, 'linked.yaml'))
    symlinkSync(outside, join(site, 'dir'))
    expect(await renameProject(site, project, 'mine')).toEqual(['config.yaml'])
    expect(readFileSync(join(site, 'config.yaml'), 'utf8')).toBe('name: mine\n')
    expect(readFileSync(join(outside, 'secret.yaml'), 'utf8')).toBe(
      'name: starter\n'
    )
    expect(readFileSync(join(outside, 'inner.yaml'), 'utf8')).toBe(
      'name: starter\n'
    )
  })

  test('still changes a file in a directory of the site', async () => {
    const site = tmp('drx-site-')
    mkdirSync(join(site, 'dir'))
    writeTree(site, { 'dir/inner.yaml': 'name: starter\n' })
    expect(await renameProject(site, project, 'mine')).toEqual([
      'dir/inner.yaml',
    ])
  })
})
