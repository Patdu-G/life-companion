import { useLiveQuery } from 'dexie-react-hooks'
import { Navigate, useLocation, useParams } from 'react-router-dom'
import { ItemList } from '../components/ItemList'
import { ButtonLink, PageHeader } from '../components/ui'
import { backTo } from '../lib/back'
import { db } from '../lib/db'
import { useFamily } from '../lib/family'
import { THINGS } from '../lib/home'

/** Things to buy, or one of the lists the family named. */
export function HomeList() {
  const { id = '' } = useParams()
  const from: string = useLocation().state?.from ?? '/home'
  const family = useFamily()
  const list = useLiveQuery(async () => (id === THINGS ? { title: 'Things to buy', deletedAt: null } : (await db.lists.get(id)) ?? null), [id])
  if (family === null || list === null || list?.deletedAt) return <Navigate to="/home" replace />
  if (!family || !list) return null
  return (
    <>
      <PageHeader title={list.title} back={backTo(from)} />
      <ItemList key={id} list={id} family={family} />
      {id !== THINGS && <ButtonLink to={`/home/lists/${id}/edit`} state={{ from }} look="quiet">Rename or delete this list</ButtonLink>}
    </>
  )
}
