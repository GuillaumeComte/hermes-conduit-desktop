import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const css = readFileSync(join(__dirname, '../src/renderer/src/styles/plugins.css'), 'utf8').replace(/\r\n/g, '\n')

function rule(selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const match = css.match(new RegExp(`(?:^|\\n)${escaped}\\s*\\{([^}]*)\\}`))
  expect(match, `missing CSS rule ${selector}`).not.toBeNull()
  return match![1]
}

describe('Sidebar plugin pages (issue 1960)', () => {
  it('scroll in their own group, so Settings below them stays in reach', () => {
    const group = rule('.rail-plugins')
    expect(group).toMatch(/flex:\s*0 1 auto/)
    expect(group).toMatch(/min-height:\s*0/)
    expect(group).toMatch(/overflow-y:\s*auto/)
  })

  it("keeps each page's button its full size while the group shrinks", () => {
    expect(rule('.rail-plugins > .railbtn')).toMatch(/flex:\s*none/)
  })
})
