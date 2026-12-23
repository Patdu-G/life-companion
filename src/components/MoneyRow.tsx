import { Link } from 'react-router-dom'
import type { Money } from '../lib/db'
import { categoryIcon, categoryName, formatAmount } from '../lib/money'
import { Icon } from './Icon'

/** One entry in a list of money, which opens its details. In a savings goal, what was put in shows as a plus. */
export function MoneyRow({ row, from, title, inGoal = false }: { row: Money; from: string; title?: string; inGoal?: boolean }) {
  const category = categoryName(row.kind, row.category)
  const plus = (row.kind === 'in') !== inGoal
  return (
    <li>
      <Link to={`/money/${row.id}`} state={{ from }} className="group flex min-h-13 items-center gap-[12px] rounded-control py-2">
        <span className="grid size-[min(2.5rem,48px)] shrink-0 place-items-center rounded-control bg-accent-soft text-accent"><Icon name={categoryIcon(row.category)} className="size-5" /></span>
        {/* With very big words the amount moves under the title. */}
        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3">
          <span className="min-w-0 flex-[1_1_6rem]">
            <span className="block text-row wrap-anywhere group-hover:underline">{title ?? (row.note || category)}</span>
            {!title && row.note && <span className="block text-caption text-muted">{category}</span>}
          </span>
          <span className={`text-row wrap-anywhere ${plus ? 'font-bold' : ''}`}>
            {plus ? `+${formatAmount(row.amount)}` : formatAmount(-row.amount)}
          </span>
        </span>
        <Icon name="chevron-right" className="size-5 shrink-0 text-muted" />
      </Link>
    </li>
  )
}
