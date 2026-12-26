import { Description } from '@heroui/react/description'
import { Typography } from '@heroui/react/typography'
import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

const TONES = {
  default: 'text-muted',
  accent: 'text-accent',
  success: 'text-success-soft-foreground',
  warning: 'text-warning-soft-foreground',
  danger: 'text-danger-soft-foreground'
}

/** Typography binds the item label to React Aria's TextContext, as Description does. */
export function MenuOption({
  icon: Icon,
  label,
  description,
  tone = 'default'
}: {
  icon: LucideIcon
  label: ReactNode
  description: ReactNode
  tone?: keyof typeof TONES
}) {
  return (
    <div className="flex min-w-0 flex-1 items-start gap-2.5">
      <Icon className={`mt-0.5 size-4 shrink-0 ${TONES[tone]}`} aria-hidden="true" />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <Typography
          slot="label"
          type="body-sm"
          weight="medium"
          className={`line-clamp-2 leading-5 wrap-anywhere ${tone === 'danger' ? 'text-danger-soft-foreground' : ''}`}
          title={typeof label === 'string' ? label : undefined}
        >
          {label}
        </Typography>
        <Description
          className="line-clamp-3 text-xs leading-relaxed wrap-anywhere"
          title={typeof description === 'string' ? description : undefined}
        >
          {description}
        </Description>
      </div>
    </div>
  )
}
