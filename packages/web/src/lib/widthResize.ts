interface WidthResizeOptions {
  measure: () => number
  preferred: number
  minimum: number
  maximum: number
  remaining: number
  side: 'left' | 'right'
  render: (width: number, min: number, max: number) => void
  persist: (width: number) => void
}

const finite = (value: number, fallback = 0): number => (Number.isFinite(value) ? value : fallback)

/** Remember the chosen size separately from temporary constraints imposed by a narrow window. */
export function createWidthResize(options: WidthResizeOptions) {
  const minimum = Math.max(0, finite(options.minimum))
  const maximum = Math.max(minimum, finite(options.maximum, minimum))
  let preferred = Math.min(maximum, Math.max(minimum, finite(options.preferred, minimum)))
  let width = preferred
  const bounds = () => {
    const max = Math.max(0, Math.min(maximum, finite(options.measure()) - Math.max(0, finite(options.remaining))))
    return { min: Math.min(minimum, max), max }
  }
  const render = (next: number) => {
    const { min, max } = bounds()
    width = Math.max(min, Math.min(max, next))
    options.render(width, min, max)
  }
  render(preferred)
  return {
    move(deltaX: number, keyboard = false) {
      const delta = keyboard ? Math.sign(finite(deltaX)) * 24 : finite(deltaX)
      if (delta === 0) return
      render(width + delta * (options.side === 'left' ? 1 : -1))
      preferred = width
    },
    end() {
      options.persist(preferred)
    },
    limit(edge: 'min' | 'max') {
      render(bounds()[edge])
      preferred = width
      options.persist(preferred)
    },
    resize() {
      render(preferred)
    }
  }
}
