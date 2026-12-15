import { describe, expect, it, vi } from 'vitest'

import { createWidthResize } from '../src/lib/widthResize'

const setup = (side: 'left' | 'right' = 'left', preferred = 222) => {
  const bounds = { available: 1200 }
  const render = vi.fn<(width: number, min: number, max: number) => void>()
  const persist = vi.fn<(width: number) => void>()
  const controller = createWidthResize({
    measure: () => bounds.available,
    preferred,
    minimum: 192,
    maximum: 480,
    remaining: 600,
    side,
    render,
    persist
  })
  return { bounds, render, persist, controller }
}

describe('工作台列宽拖拽', () => {
  it('指针拖拽受两侧最小空间约束，结束时才保存宽度', () => {
    const { controller, render, persist } = setup()
    expect(render).toHaveBeenLastCalledWith(222, 192, 480)
    controller.move(800)
    expect(render).toHaveBeenLastCalledWith(480, 192, 480)
    expect(persist).not.toHaveBeenCalled()
    controller.end()
    expect(persist).toHaveBeenLastCalledWith(480)
    controller.move(-1000)
    expect(render).toHaveBeenLastCalledWith(192, 192, 480)
  })

  it('右侧列向左拖时变宽，方向键每次调整24px，Home/End到达边界', () => {
    const { controller, render, persist } = setup('right', 320)
    controller.move(-1, true)
    expect(render).toHaveBeenLastCalledWith(344, 192, 480)
    controller.move(1, true)
    expect(render).toHaveBeenLastCalledWith(320, 192, 480)
    controller.limit('min')
    expect(render).toHaveBeenLastCalledWith(192, 192, 480)
    controller.limit('max')
    expect(render).toHaveBeenLastCalledWith(480, 192, 480)
    expect(persist).toHaveBeenCalledTimes(2)
  })

  it('窗口变窄临时限制宽度，恢复时找回用户选择，不覆盖记忆值', () => {
    const { controller, bounds, render, persist } = setup('left', 440)
    bounds.available = 900
    controller.resize()
    expect(render).toHaveBeenLastCalledWith(300, 192, 300)
    bounds.available = 1200
    controller.resize()
    expect(render).toHaveBeenLastCalledWith(440, 192, 480)
    expect(persist).not.toHaveBeenCalled()
    bounds.available = 100
    controller.resize()
    expect(render).toHaveBeenLastCalledWith(0, 0, 0)
  })

  it.each([
    ['left', false],
    ['left', true],
    ['right', false],
    ['right', true]
  ] as const)('%s侧列无横向位移时保留受限前的记忆宽度（键盘：%s）', (side, keyboard) => {
    const { controller, bounds, render, persist } = setup(side, 440)
    bounds.available = 900
    controller.resize()
    expect(render).toHaveBeenLastCalledWith(300, 192, 300)
    controller.move(0, keyboard)
    controller.end()
    expect(persist).toHaveBeenLastCalledWith(440)
    bounds.available = 1200
    controller.resize()
    expect(render).toHaveBeenLastCalledWith(440, 192, 480)
  })

  it.each([NaN, Infinity, -Infinity])('坏的持久化数字 %s 不会产生NaN布局', (preferred) => {
    const { render } = setup('left', preferred)
    expect(render.mock.lastCall?.every(Number.isFinite)).toBe(true)
  })
})
