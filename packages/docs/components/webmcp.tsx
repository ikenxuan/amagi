'use client'

import { useRouter } from 'fumadocs-core/framework'
import { useEffect } from 'react'
import { create, getByID, load, search } from 'zbsearch'

import { withBase } from '@/lib/site'

interface ModelContextTool<Input> {
  name: string
  title?: string
  description: string
  inputSchema?: object
  annotations?: { readOnlyHint?: boolean }
  execute: (input: Input, options: { signal: AbortSignal }) => Promise<unknown>
}

declare global {
  interface Document {
    modelContext?: {
      registerTool: <Input>(tool: ModelContextTool<Input>, options?: { signal?: AbortSignal }) => Promise<void>
    }
  }
}

const searchSchema = {
  content: 'string',
  page_id: 'string',
  type: 'string',
  breadcrumbs: 'string[]',
  tags: 'enum[]',
  url: 'string',
  locale: 'enum',
  embeddings: 'vector[512]'
} as const

const searchDatabase = create({ schema: searchSchema, language: 'multilingual' })
let searchDatabasePromise: Promise<typeof searchDatabase> | undefined

async function getSearchDatabase(signal: AbortSignal) {
  searchDatabasePromise ??= fetch(withBase('/api/search'), { signal })
    .then(async (response) => {
      if (!response.ok) throw new Error(`Failed to load search index: ${response.status}`)
      load(searchDatabase, await response.json())
      return searchDatabase
    })
    .catch((error: unknown) => {
      searchDatabasePromise = undefined
      throw error
    })

  return searchDatabasePromise
}

async function searchDocs(query: string, signal: AbortSignal) {
  const database = await getSearchDatabase(signal)
  const results = await search(database, {
    term: query,
    mode: 'fulltext',
    limit: 30,
    properties: ['content'],
    groupBy: { properties: ['page_id'], maxResult: 8 }
  })

  return (results.groups ?? []).map((group) => {
    const pageId = String(group.values[0])
    const page = getByID(database, pageId)

    return {
      title: page?.content ?? pageId,
      url: page?.url,
      breadcrumbs: page?.breadcrumbs ?? [],
      matches: group.result
        .filter((hit) => hit.document.type !== 'page')
        .map((hit) => ({ type: hit.document.type, content: hit.document.content, url: hit.document.url }))
    }
  })
}

function getDocsPath(rawUrl: string) {
  const url = new URL(rawUrl, window.location.origin)
  if (url.origin !== window.location.origin) throw new Error('Only pages on this documentation site can be opened.')

  const basePath = withBase('/').replace(/\/$/, '')
  const pathname = basePath && url.pathname.startsWith(`${basePath}/`) ? url.pathname.slice(basePath.length) : url.pathname
  if (!pathname.startsWith('/docs/')) throw new Error('The URL must point to a documentation page.')

  return { pathname, hash: url.hash }
}

async function fetchText(path: string, signal: AbortSignal) {
  const response = await fetch(path, { signal })
  if (!response.ok) throw new Error(`Failed to load ${path}: ${response.status}`)
  return response.text()
}

export function WebMCP() {
  const router = useRouter()

  useEffect(() => {
    const context = document.modelContext
    if (!context) return

    const controller = new AbortController()
    const options = { signal: controller.signal }
    const tools: ModelContextTool<never>[] = [
      {
        name: 'search_docs',
        title: 'Search Amagi Docs',
        description: 'Search the Amagi documentation and return matching pages and sections.',
        inputSchema: {
          type: 'object',
          properties: { query: { type: 'string' } },
          required: ['query']
        },
        annotations: { readOnlyHint: true },
        async execute({ query }: { query: string }, { signal }) {
          return searchDocs(query, signal)
        }
      },
      {
        name: 'list_docs',
        title: 'List Amagi Docs',
        description: 'List documentation pages, versions, and Markdown links.',
        annotations: { readOnlyHint: true },
        async execute(_, { signal }) {
          return fetchText(withBase('/llms.txt'), signal)
        }
      },
      {
        name: 'read_doc',
        title: 'Read Amagi Doc',
        description: 'Read an Amagi documentation page as Markdown by its URL.',
        inputSchema: {
          type: 'object',
          properties: { url: { type: 'string' } },
          required: ['url']
        },
        annotations: { readOnlyHint: true },
        async execute({ url }: { url: string }, { signal }) {
          const { pathname } = getDocsPath(url)
          const markdownPath = pathname.endsWith('.md') ? pathname : `${pathname.replace(/\.mdx$/, '')}.md`
          return fetchText(withBase(markdownPath), signal)
        }
      },
      {
        name: 'open_doc',
        title: 'Open Amagi Doc',
        description: 'Navigate to an Amagi documentation page by its URL.',
        inputSchema: {
          type: 'object',
          properties: { url: { type: 'string' } },
          required: ['url']
        },
        async execute({ url }: { url: string }) {
          const { pathname, hash } = getDocsPath(url)
          const path = pathname + hash
          await router.push(path)
          return `Opened ${path}`
        }
      }
    ]

    for (const tool of tools) {
      context.registerTool(tool, options).catch((error: unknown) => {
        if (error !== controller.signal.reason) console.error(error)
      })
    }

    return () => controller.abort()
  }, [router])

  return null
}
