import ClassDetailPage from './ClassDetailPage'

export function generateStaticParams() {
  return [{ id: '_' }]
}

export default function Page() {
  return <ClassDetailPage />
}
