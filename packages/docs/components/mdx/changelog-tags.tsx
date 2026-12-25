const CHANGELOG_TAGS = {
  feat: { label: 'Feat', color: 'text-sky-700 dark:text-sky-300' },
  fix: { label: 'Fix', color: 'text-emerald-700 dark:text-emerald-300' },
  refactor: { label: 'Refactor', color: 'text-violet-700 dark:text-violet-300' },
  breaking: { label: 'Breaking', color: 'text-rose-700 dark:text-rose-300' },
  perf: { label: 'Perf', color: 'text-amber-800 dark:text-amber-300' },
  docs: { label: 'Docs', color: 'text-cyan-800 dark:text-cyan-300' },
  types: { label: 'Types', color: 'text-blue-700 dark:text-blue-300' },
  behavior: { label: 'Behavior', color: 'text-orange-800 dark:text-orange-300' },
  chore: { label: 'Chore', color: 'text-slate-700 dark:text-slate-300' },
  test: { label: 'Test', color: 'text-lime-800 dark:text-lime-300' },
  ci: { label: 'CI', color: 'text-indigo-700 dark:text-indigo-300' },
  build: { label: 'Build', color: 'text-fuchsia-700 dark:text-fuchsia-300' },
  revert: { label: 'Revert', color: 'text-zinc-700 dark:text-zinc-300' },
  style: { label: 'Style', color: 'text-pink-700 dark:text-pink-300' },
  experimental: { label: 'Experimental', color: 'text-purple-700 dark:text-purple-300' }
} as const

export type ChangelogTag = keyof typeof CHANGELOG_TAGS

type ChangelogTagsProps = {
  tags: readonly ChangelogTag[]
  variant?: 'inline' | 'summary'
}

export function ChangelogTags({ tags, variant = 'inline' }: ChangelogTagsProps) {
  if (tags.length === 0) return null

  return (
    <span
      className={`not-prose max-w-full flex-wrap gap-y-1 text-xs leading-5 font-normal tracking-normal text-fd-muted-foreground ${variant === 'summary' ? '-mt-3 mb-4 flex [&+p]:mt-0' : 'ml-3 inline-flex align-middle'}`}
      role="group"
      aria-label={`变更类型：${tags.map((tag) => CHANGELOG_TAGS[tag].label).join(', ')}`}
    >
      {tags.map((tag) => (
        <span
          key={tag}
          aria-hidden="true"
          data-label={CHANGELOG_TAGS[tag].label}
          className={`inline-flex items-center whitespace-nowrap before:content-[attr(data-label)] not-last:after:mx-2 not-last:after:content-['·'] not-last:after:text-fd-muted-foreground ${CHANGELOG_TAGS[tag].color}`}
        />
      ))}
    </span>
  )
}
