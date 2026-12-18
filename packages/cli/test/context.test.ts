import { homedir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { cacheDirectory } from '../src/context.js'

describe('cacheDirectory', () => {
  test('is DRX_CACHE_DIR when it is set', () => {
    expect(cacheDirectory({ DRX_CACHE_DIR: '/c', XDG_CACHE_HOME: '/x' })).toBe(
      '/c'
    )
  })

  test('is drx under an absolute XDG_CACHE_HOME', () => {
    expect(cacheDirectory({ XDG_CACHE_HOME: '/x' })).toBe(join('/x', 'drx'))
  })

  test.each(['', 'relative/cache'])(
    'ignores an XDG_CACHE_HOME of %j, as the specification says',
    (value) => {
      expect(cacheDirectory({ XDG_CACHE_HOME: value, HOME: '/home/u' })).toBe(
        join('/home/u', '.cache', 'drx')
      )
    }
  )

  test('falls back to the home directory when HOME is not set', () => {
    expect(cacheDirectory({})).toBe(join(homedir(), '.cache', 'drx'))
  })
})
