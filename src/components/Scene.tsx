import type { ReactNode } from 'react'
import { Icon, type IconName } from './Icon'

export type SceneCard = { icon: IconName; small: string; title: string; done?: boolean; place: string }

/** The sun and hills behind the opening screens. The cards are samples, so screen readers skip them. */
function Illustration({ cards }: { cards: SceneCard[] }) {
  return (
    <div aria-hidden="true" className="relative min-h-72 flex-1 overflow-hidden bg-accent-soft lg:min-h-dvh">
      <svg viewBox="0 0 390 500" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 size-full">
        <circle cx="205" cy="300" r="290" className="fill-accent opacity-8" />
        <circle cx="205" cy="300" r="200" className="fill-accent opacity-12" />
        <circle cx="205" cy="300" r="112" className="fill-accent" />
        <ellipse cx="340" cy="500" rx="230" ry="150" className="fill-support-soft" />
        <ellipse cx="65" cy="522" rx="235" ry="140" className="fill-support" />
        <ellipse cx="195" cy="541" rx="265" ry="75" className="fill-page lg:hidden" />
      </svg>
      <div className="absolute inset-0 mx-auto w-[min(100%,390px)] lg:top-auto lg:bottom-1/4 lg:h-[500px]">
        {cards.map((card) => (
          <div key={card.title} className={`absolute flex items-center gap-2.5 rounded-control bg-surface py-2.5 pl-2.5 pr-4 text-[14px] leading-tight shadow-lg ${card.place}`}>
            <span className={`grid size-[38px] place-items-center rounded-[10px] ${card.done ? 'bg-support text-surface' : 'bg-accent-soft text-accent'}`}>
              <Icon name={card.icon} className="size-[20px]" />
            </span>
            <span className="grid gap-0.5">
              <span className="text-[13px] font-medium text-muted">{card.small}</span>
              <span className="text-[15px] font-bold">{card.title}</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

export function Scene({ cards, title, text, children }: { cards: SceneCard[]; title: ReactNode; text: string; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col lg:grid lg:grid-cols-2">
      <Illustration cards={cards} />
      <main className="relative -mt-px bg-page mx-auto flex w-full max-w-md flex-col justify-center px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <h1 className="text-[2.25rem] leading-[1.2] font-extrabold tracking-tight text-balance">{title}</h1>
        <p className="mt-2.5 text-muted">{text}</p>
        <div className="mt-8 grid gap-2">{children}</div>
      </main>
    </div>
  )
}
