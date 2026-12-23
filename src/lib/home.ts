import { change, db, fresh, type Item, type NamedList } from './db'

// Lists the whole family shares. Sync sends them to everyone in the family (see syncFamily).
export const GROCERIES = 'groceries'
export const THINGS = 'things'
/** Groceries, things to buy, or a list the family named. Each asks for something a little different. */
export const kindOf = (list: string) => (list === GROCERIES || list === THINGS ? list : 'own')

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
const onListOf = (list: string) => db.items.where('list').equals(list).filter((item) => !item.deletedAt).toArray()

/** What's on a list now, oldest first, with ticked ones at the end. */
export async function listItems(list: string) {
  const items = await onListOf(list)
  return items
    .filter((item) => item.onList)
    .sort((a, b) => Number(!!a.tickedBy) - Number(!!b.tickedBy) || a.createdAt.localeCompare(b.createdAt))
}

/** Things bought before that aren't on the list now, the latest first. */
export async function boughtBefore(list: string) {
  const items = await onListOf(list)
  const found: Item[] = []
  for (const item of items.filter((i) => !i.onList).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))) {
    if (!found.some((f) => same(f.title, item.title)) && !items.some((i) => i.onList && same(i.title, item.title))) found.push(item)
  }
  return found
}

/** Adds something, or brings back the one bought before. Returns false when it's already waiting on the list. */
export const addItem = (list: string, title: string, amount: string, me: string, { price = null, link = null }: Pick<Item, 'price' | 'link'> = {}) =>
  db.transaction('rw', db.items, async () => {
    const matches = (await onListOf(list)).filter((item) => same(item.title, title))
    const waiting = matches.find((item) => item.onList && !item.tickedBy)
    if (waiting) {
      const more = { ...(amount && { amount }), ...(price && { price }), ...(link && { link }) }
      if (Object.entries(more).some(([key, value]) => waiting[key as keyof Item] !== value)) await change(db.items, waiting.id, more)
      return false
    }
    const now = fresh()
    const before = matches.find((item) => item.onList) ?? matches[0]
    if (before) {
      // A new createdAt puts it at the end of the list, like anything else just added.
      await db.items.update(before.id, { createdAt: now.createdAt })
      await change(db.items, before.id, { title: title.trim(), amount, price, link, onList: true, addedBy: me, tickedBy: null })
    } else await db.items.add({ ...now, list, title: title.trim(), amount, price, link, onList: true, addedBy: me, tickedBy: null })
    return true
  })

export const changeItem = (id: string, part: Partial<Pick<Item, 'title' | 'amount' | 'price' | 'link' | 'tickedBy' | 'deletedAt'>>) => change(db.items, id, part)

/** Takes ticked things off the list but remembers them. Returns their ids, for Undo. */
export const clearTicked = (list: string) =>
  db.transaction('rw', db.items, async () => {
    const ids = (await listItems(list)).filter((item) => item.tickedBy).map((item) => item.id)
    for (const id of ids) await change(db.items, id, { onList: false })
    return ids
  })
export const putBack = (ids: string[]) =>
  db.transaction('rw', db.items, async () => {
    for (const id of ids) await change(db.items, id, { onList: true })
  })

/** The lists the family named, oldest first. */
export async function namedLists() {
  const lists = await db.lists.filter((list) => !list.deletedAt).toArray()
  return lists.sort((a, b) => a.createdAt.localeCompare(b.createdAt))
}
export const addList = (title: string, me: string) => db.lists.add({ ...fresh(), title: title.trim(), addedBy: me })
export const changeList = (id: string, part: Partial<Pick<NamedList, 'title' | 'deletedAt'>>) => change(db.lists, id, part)

/** How many things are still waiting on each list. */
export async function waitingOn() {
  const counts: Record<string, number> = {}
  await db.items.each((item) => { if (!item.deletedAt && item.onList && !item.tickedBy) counts[item.list] = (counts[item.list] ?? 0) + 1 })
  return counts
}

/** A web address from what someone typed or pasted, or null when there isn't one. Shops often share a sentence with the link inside. */
export function webLink(text: string) {
  const typed = text.match(/https?:\/\/\S+/i)?.[0] ?? `https://${text.trim()}`
  try {
    const url = new URL(typed)
    return url.hostname.includes('.') ? url.href : null
  } catch {
    return null
  }
}
