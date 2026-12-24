const PLACES = [
  ['/school/subjects/', 'Subject'],
  ['/school', 'School'],
  ['/calendar', 'Calendar'],
  ['/journal', 'Journal'],
  ['/home/lists/', 'List'],
  ['/home', 'Home'],
  ['/money/savings/', 'Savings goal'],
  ['/money', 'Money'],
  ['/goals/', 'Goal'],
  ['/goals', 'Goals'],
  ['/people', 'People'],
  ['/health', 'Health'],
  ['/search', 'Search'],
  ['/more', 'More'],
] as const

/** Names the back link after the screen the person came from. */
export const backTo = (from: string) => ({ to: from, label: PLACES.find(([path]) => from.startsWith(path))?.[1] ?? 'Today' })
