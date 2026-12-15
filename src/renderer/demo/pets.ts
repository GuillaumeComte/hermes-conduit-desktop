/**
 * A pretend petdex pet for the demo, behind `?pets` in the address: a sheet
 * drawn here in the petdex/Codex layout (8 frames by 9 rows of 192×208), a
 * round creature that bobs, runs, waves, jumps and droops by row, so the
 * desktop's pets can be looked at without a real Hermes.
 */
const W = 192
const H = 208
const ROWS = ['idle', 'running-right', 'running-left', 'waving', 'jumping', 'failed', 'waiting', 'running', 'review']
const FRAMES: Record<string, number> = { idle: 6, run: 8, wave: 4, jump: 5, failed: 8, waiting: 6, review: 6 }

export const demoPets = () => new URLSearchParams(globalThis.location?.search ?? '').has('pets')

let sheet: string | null = null
function drawSheet(): string {
  if (sheet) return sheet
  const canvas = document.createElement('canvas')
  canvas.width = W * 8
  canvas.height = H * ROWS.length
  const g = canvas.getContext('2d')!
  ROWS.forEach((row, r) => {
    for (let f = 0; f < 8; f++) {
      const phase = (f / 8) * Math.PI * 2
      const cx = f * W + W / 2 + (row.startsWith('running') ? Math.sin(phase) * 8 : 0)
      let cy = r * H + H * 0.6
      if (row === 'idle' || row === 'waiting' || row === 'review') cy += Math.sin(phase) * 4
      if (row === 'jumping') cy -= Math.abs(Math.sin(phase)) * 40
      if (row === 'failed') cy += 10
      g.fillStyle = row === 'failed' ? '#8a8fa3' : row === 'waiting' ? '#f2b13c' : '#ef7b5a'
      g.beginPath()
      g.ellipse(cx, cy, 58, row === 'failed' ? 44 : 52, 0, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = '#2b2233'
      const eyeY = cy - 10
      const blink = row === 'review' && f % 3 === 0 ? 2 : 8
      g.fillRect(cx - 24, eyeY, 10, blink)
      g.fillRect(cx + 14, eyeY, 10, blink)
      if (row === 'waving') {
        g.fillStyle = '#ef7b5a'
        g.save()
        g.translate(cx + 50, cy - 30)
        g.rotate(Math.sin(phase) * 0.6)
        g.fillRect(-8, -40, 16, 44)
        g.restore()
      }
      if (row === 'waiting') {
        g.fillStyle = '#2b2233'
        g.font = 'bold 44px sans-serif'
        g.fillText('?', cx + 40, cy - 50 + Math.sin(phase) * 4)
      }
    }
  })
  sheet = canvas.toDataURL('image/png').split(',')[1]!
  return sheet
}

export function demoPetRpc(method: string, params: Record<string, unknown> = {}): unknown {
  switch (method) {
    case 'pet.info.meta':
      return { enabled: true, slug: 'ember', displayName: 'Ember', scale: 0.33, spritesheetRevision: 'demo-1' }
    case 'pet.info':
      return {
        enabled: true,
        slug: 'ember',
        displayName: 'Ember',
        mime: 'image/png',
        spritesheetBase64: drawSheet(),
        spritesheetRevision: 'demo-1',
        frameW: W,
        frameH: H,
        framesPerState: 6,
        framesByState: FRAMES,
        loopMs: 1100,
        scale: 0.33,
        stateRows: ROWS
      }
    case 'pet.gallery':
      return {
        enabled: true,
        active: 'ember',
        pets: [
          { slug: 'ember', displayName: 'Ember', installed: true },
          { slug: 'sprout', displayName: 'Sprout', installed: true, generated: true }
        ]
      }
    // Hatching: four looks (the demo creature each time) after a moment, then a hatched pet.
    case 'pet.generate.status':
      return { available: true, providers: [] }
    case 'pet.generate':
      return new Promise(resolve =>
        setTimeout(() => resolve({ ok: true, token: 'demo', drafts: [0, 1, 2, 3].map(index => ({ index, dataUri: `data:image/png;base64,${drawSheet()}` })) }), 1200)
      )
    case 'pet.hatch':
      return new Promise(resolve =>
        setTimeout(() => resolve({ ok: true, slug: 'hatched', displayName: String(params.name ?? 'Pet'), pet: demoPetRpc('pet.info') }), 1500)
      )
    case 'pet.export':
      return { ok: true, filename: 'sprout.zip', zipBase64: btoa('demo') }
    case 'pet.rename':
      return { ok: true, slug: String(params.slug ?? ''), displayName: String(params.name ?? '') }
    case 'pet.thumb':
      return { ok: true, slug: 'ember', dataUri: `data:image/png;base64,${drawSheet()}` }
    default:
      return { ok: true }
  }
}
