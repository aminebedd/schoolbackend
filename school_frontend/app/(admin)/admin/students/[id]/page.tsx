import StudentDetailPage from './StudentDetailPage'

export function generateStaticParams() {
  return [{ id: '_' }]
}

export default function Page() {
  return <StudentDetailPage />
}
