import { lazy, Suspense } from 'react'

import { useWorkbenchNarrow } from '../lib/viewport'
import type { PaneShellProps } from './PaneShell'
import { ResizableColumns } from './ResizableColumns'

const OverlayDrawer = lazy(() => import('./OverlayDrawer').then((module) => ({ default: module.OverlayDrawer })))
const ResponseDock = lazy(() => import('./ResponseDock').then((module) => ({ default: module.ResponseDock })))

export function WorkbenchLayout({ nav, panes, history, navigationOpen, onNavigationClose, responseKey, requestKey }: PaneShellProps) {
  const narrow = useWorkbenchNarrow()
  const content = panes[1]?.children
  return (
    <div
      className="wb-shell group/workbench m-3 flex min-h-0 min-w-0 flex-1 overflow-hidden rounded-[10px] border border-border bg-surface max-[1100px]:m-2 max-[500px]:m-[5px] max-[500px]:rounded-[7px]"
      data-nav-closed={narrow || nav === undefined || undefined}
    >
      {narrow && navigationOpen && (
        <Suspense
          fallback={
            <span className="sr-only" role="status">
              正在打开接口目录…
            </span>
          }
        >
          <OverlayDrawer title="接口目录" placement="left" navigation close={() => onNavigationClose?.()}>
            {nav}
          </OverlayDrawer>
        </Suspense>
      )}
      <ResizableColumns
        className="wb-navigation-columns flex-1"
        enabled={!narrow && nav !== undefined}
        side="left"
        storageKey="amagi.console.sidebar.width"
        defaultWidth={222}
        minimum={192}
        maximum={480}
        remaining={600}
        separatorLabel="调整接口目录宽度"
        left={narrow ? undefined : nav}
        right={
          <>
            <div
              id="workbench-content"
              className="wb-main grid min-h-0 min-w-0 flex-1 grid-rows-[minmax(0,1fr)] overflow-hidden"
              tabIndex={-1}
            >
              {panes.length === 1 ? (
                <div className="wb-start flex min-h-0 min-w-0 overflow-hidden [&>section]:flex-1">{panes[0]?.node}</div>
              ) : (
                <Suspense
                  fallback={
                    <div className="wb-start flex min-h-0 min-w-0 overflow-hidden p-4 text-muted" role="status">
                      正在打开请求面板…
                    </div>
                  }
                >
                  <ResponseDock
                    request={panes[0]?.node}
                    response={content?.[0]?.node}
                    inspector={content?.[1]?.node}
                    responseKey={responseKey}
                    requestKey={requestKey}
                    narrow={narrow}
                  />
                </Suspense>
              )}
            </div>
            {history}
          </>
        }
      />
    </div>
  )
}
