import { useLiveQuery } from 'dexie-react-hooks'
import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigationType } from 'react-router-dom'
import { Button, Card, Field, LinkRow, PageHeader } from '../components/ui'
import { backTo } from '../lib/back'
import { dayOf, useNow } from '../lib/dates'
import { usePreferences } from '../lib/preferences'
import { around, markWords, prepare, readEverything, search, wordsOf, type Found, type Group } from '../lib/search'

/** How many each group shows at first. */
const FEW = 5

// The last search, for coming back from a result. Kept only while the app is open, and never in the
// address, because the words can be private.
let last = { typed: '', all: [] as Group[], scroll: 0, from: '/' }

export function Search() {
  const today = dayOf(useNow())
  const { hidden } = usePreferences().preferences
  const from: string | undefined = useLocation().state?.from
  // Opening Search from a screen starts a new one. Coming back from a result doesn't.
  const isNew = useNavigationType() === 'PUSH' && !!from
  const [start] = useState(() => (isNew ? (last = { typed: '', all: [], scroll: 0, from }) : last))
  const [typed, setTyped] = useState(start.typed)
  const [all, setAll] = useState(start.all)

  const everything = useLiveQuery(() => readEverything(today, hidden), [today, hidden])
  const ready = useMemo(() => everything && prepare(everything), [everything])
  const asked = useDeferredValue(typed)
  const words = useMemo(() => wordsOf(asked), [asked])
  const groups = useMemo(() => (ready ? search(ready, words) : undefined), [ready, words])
  const count = groups?.reduce((sum, group) => sum + group.found.length, 0) ?? 0

  const isReady = !!groups
  useEffect(() => {
    if (isReady && last.scroll) window.scrollTo(0, last.scroll)
  }, [isReady])

  const change = (value: string) => {
    last = { ...last, typed: value, all: [], scroll: 0 }
    setTyped(value)
    setAll([])
  }
  const showAll = (group: Group) => {
    last = { ...last, all: [...all, group] }
    setAll(last.all)
  }

  return (
    <>
      <PageHeader title="Search" back={backTo(last.from)} />
      <form role="search" onSubmit={(event) => { event.preventDefault(); (document.activeElement as HTMLElement | null)?.blur() }}>
        <Field id="words" type="search" label="Find a word" value={typed} onChange={(e) => change(e.target.value)} maxLength={100} autoComplete="off" autoCapitalize="none" enterKeyHint="search" autoFocus={isNew} />
        <p role="status" className="mt-3 text-muted wrap-anywhere">
          {!words.length ? 'Look through your tasks, plans, school, journal, goals, people, health, money and Home. Type at least two letters.'
            : !groups ? ''
            : count ? `${count} found`
            : `Nothing found for "${asked.trim()}". Try fewer words, or only part of one.`}
        </p>
      </form>
      {groups && groups.length > 0 && (
        <div className="flex flex-col gap-6" onClickCapture={() => { last = { ...last, scroll: window.scrollY } }}>
          {groups.map(({ group, found }) => (
            <Card key={group}>
              <h2 className="text-heading">{group} <span className="text-caption font-semibold text-muted">{found.length}</span></h2>
              {(all.includes(group) ? found : found.slice(0, FEW)).map((item) => <Result key={item.id} item={item} words={words} />)}
              {found.length > FEW && !all.includes(group) && <Button look="quiet" className="mt-1" onClick={() => showAll(group)}>Show all {found.length} in {group}</Button>}
            </Card>
          ))}
        </div>
      )}
    </>
  )
}

function Result({ item, words }: { item: Found; words: string[] }) {
  const part = around(item.text ?? '', words)
  return (
    <LinkRow
      to={item.to}
      from="/search"
      icon={item.icon}
      area={item.area}
      mood={item.mood}
      title={<Marked text={item.title} words={words} />}
      note={<>{item.note}{part && <span className="block text-ink"><Marked text={part} words={words} /></span>}</>}
    />
  )
}

function Marked({ text, words }: { text: string; words: string[] }) {
  return markWords(text, words).map((part, i) => (part.hit ? <mark key={i} className="bg-transparent font-bold text-inherit underline decoration-accent decoration-2 underline-offset-3">{part.text}</mark> : part.text))
}
