import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { DataTable, type Column } from '@/components/ui/data-table'

interface Row { id: number; name: string; email: string }

const columns: Column<Row>[] = [
  { key: 'name', header: 'Name' },
  { key: 'email', header: 'Email' },
]

const data: Row[] = Array.from({ length: 15 }, (_, i) => ({
  id: i + 1,
  name: `User ${i + 1}`,
  email: `user${i + 1}@test.com`,
}))

describe('DataTable', () => {
  it('renders column headers', () => {
    render(<DataTable data={[]} columns={columns} rowKey={r => r.id} />)
    expect(screen.getByText('Name')).toBeInTheDocument()
    expect(screen.getByText('Email')).toBeInTheDocument()
  })

  it('renders rows', () => {
    render(<DataTable data={data.slice(0, 3)} columns={columns} rowKey={r => r.id} />)
    expect(screen.getByText('User 1')).toBeInTheDocument()
    expect(screen.getByText('user2@test.com')).toBeInTheDocument()
  })

  it('shows empty message when no data', () => {
    render(<DataTable data={[]} columns={columns} rowKey={r => r.id} emptyText="Nothing here" />)
    expect(screen.getByText('Nothing here')).toBeInTheDocument()
  })

  it('paginates at 10 rows', () => {
    render(<DataTable data={data} columns={columns} rowKey={r => r.id} />)
    expect(screen.getByText('User 1')).toBeInTheDocument()
    expect(screen.queryByText('User 11')).not.toBeInTheDocument()
  })

  it('shows page navigation when data > 10', () => {
    render(<DataTable data={data} columns={columns} rowKey={r => r.id} />)
    expect(screen.getByText(/Page 1 of/i)).toBeInTheDocument()
  })

  it('shows loading skeletons when isLoading=true', () => {
    const { container } = render(
      <DataTable data={[]} columns={columns} rowKey={r => r.id} isLoading />
    )
    const pulses = container.querySelectorAll('.animate-pulse')
    expect(pulses.length).toBeGreaterThan(0)
  })

  it('filters with local search', async () => {
    const user = userEvent.setup()
    render(<DataTable data={data.slice(0, 5)} columns={columns} rowKey={r => r.id} searchable />)
    await user.type(screen.getByPlaceholderText(/search/i), 'User 3')
    expect(screen.getByText('User 3')).toBeInTheDocument()
    expect(screen.queryByText('User 1')).not.toBeInTheDocument()
  })
})
