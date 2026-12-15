import { GripVertical } from 'lucide-react'
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useMove } from 'react-aria/useMove'

import { createWidthResize } from '../lib/widthResize'

/** The content wrappers stay mounted when a column is hidden, so form and editor state survives. */
export function ResizableColumns({
  left,
  right,
  enabled = true,
  side,
  storageKey,
  defaultWidth,
  minimum,
  maximum,
  remaining,
  separatorLabel,
  className = ''
}: {
  left: ReactNode
  right: ReactNode
  enabled?: boolean
  side: 'left' | 'right'
  storageKey: string
  defaultWidth: number
  minimum: number
  maximum: number
  remaining: number
  separatorLabel: string
  className?: string
}) {
  const host = useRef<HTMLDivElement>(null)
  const separator = useRef<HTMLDivElement>(null)
  const controller = useRef<ReturnType<typeof createWidthResize> | null>(null)
  const [initialWidth] = useState(() => {
    try {
      const stored = window.localStorage.getItem(storageKey)
      const value = stored === null ? defaultWidth : Number(stored)
      return Number.isFinite(value) && value > 0 ? Math.min(maximum, Math.max(minimum, value)) : defaultWidth
    } catch {
      return defaultWidth
    }
  })
  const preferred = useRef(initialWidth)
  const [dragging, setDragging] = useState(false)
  const id = useId()
  useEffect(() => {
    if (!enabled) return
    const element = host.current!
    const resize = createWidthResize({
      measure: () => element.clientWidth - 6,
      preferred: preferred.current,
      minimum,
      maximum,
      remaining,
      side,
      render: (width, min, max) => {
        element.style.setProperty('--wb-column-width', `${width}px`)
        separator.current?.setAttribute('aria-valuenow', String(Math.round(width)))
        separator.current?.setAttribute('aria-valuemin', String(Math.round(min)))
        separator.current?.setAttribute('aria-valuemax', String(Math.round(max)))
        separator.current?.setAttribute('aria-valuetext', `${Math.round(width)} 像素`)
      },
      persist: (width) => {
        preferred.current = width
        try {
          window.localStorage.setItem(storageKey, String(width))
        } catch {
          // Resizing remains usable when storage is unavailable.
        }
      }
    })
    controller.current = resize
    const observer = new ResizeObserver(() => resize.resize())
    observer.observe(element)
    return () => {
      observer.disconnect()
      controller.current = null
    }
  }, [enabled, maximum, minimum, remaining, side, storageKey])
  const { moveProps } = useMove({
    onMoveStart: () => setDragging(true),
    onMove: (event) => controller.current?.move(event.deltaX, event.pointerType === 'keyboard'),
    onMoveEnd: () => {
      setDragging(false)
      controller.current?.end()
    }
  })
  const columns = side === 'left' ? 'var(--wb-column-width) 6px minmax(0,1fr)' : 'minmax(0,1fr) 6px var(--wb-column-width)'
  return (
    <div
      ref={host}
      className={`wb-columns group/columns grid min-h-0 min-w-0 overflow-hidden data-[dragging]:cursor-col-resize data-[dragging]:select-none data-[dragging]:[&_*]:cursor-col-resize data-[dragging]:[&_*]:select-none ${className}`}
      style={{ '--wb-column-width': `${initialWidth}px`, gridTemplateColumns: enabled ? columns : 'minmax(0,1fr)' } as CSSProperties}
      data-dragging={dragging || undefined}
    >
      <div id={`${id}-left`} className="flex min-h-0 min-w-0 flex-col overflow-hidden [&[hidden]]:hidden" hidden={!enabled}>
        {left}
      </div>
      <div
        {...moveProps}
        ref={separator}
        className="wb-column-resizer relative z-1 flex w-1.5 touch-none cursor-col-resize items-center justify-center bg-surface-secondary select-none before:absolute before:inset-y-0 before:-inset-x-0.5 before:content-[''] hover:bg-accent-soft group-data-[dragging]/columns:bg-accent-soft focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus [&[hidden]]:hidden"
        hidden={!enabled}
        role="separator"
        tabIndex={0}
        aria-orientation="vertical"
        aria-label={separatorLabel}
        aria-controls={`${id}-${side}`}
        aria-valuenow={initialWidth}
        aria-valuemin={minimum}
        aria-valuemax={maximum}
        title="拖动调整宽度，左右方向键微调，Home 最窄，End 最宽"
        onKeyDownCapture={(event) => {
          if (event.key !== 'Home' && event.key !== 'End') return
          event.preventDefault()
          event.stopPropagation()
          controller.current?.limit(event.key === 'Home' ? 'min' : 'max')
        }}
      >
        <GripVertical className="pointer-events-none size-3.5 shrink-0 text-muted" aria-hidden="true" />
      </div>
      <div id={`${id}-right`} className="flex min-h-0 min-w-0 flex-col overflow-hidden">
        {right}
      </div>
    </div>
  )
}
