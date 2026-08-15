'use client'
import { useState } from 'react'
import { ChevronLeft, ChevronRight, Search } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { Input } from './input'

export interface Column<T> {
  key: string
  header: string
  render?: (row: T) => React.ReactNode
  className?: string
}

interface DataTableProps<T> {
  data: T[]
  columns: Column<T>[]
  searchable?: boolean
  searchPlaceholder?: string
  onSearch?: (q: string) => void
  emptyText?: string
  isLoading?: boolean
  rowKey: (row: T) => string | number
}

const PAGE_SIZE = 10

export function DataTable<T>({
  data,
  columns,
  searchable,
  searchPlaceholder,
  onSearch,
  emptyText,
  isLoading,
  rowKey,
}: DataTableProps<T>) {
  const t = useTranslations('components.dataTable')
  const [page, setPage] = useState(1)
  const [localQ, setLocalQ] = useState('')

  const filtered = onSearch
    ? data
    : data.filter((row) => {
        if (!localQ) return true
        return Object.values(row as Record<string, unknown>).some((v) =>
          String(v ?? '').toLowerCase().includes(localQ.toLowerCase())
        )
      })

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  const handleSearch = (v: string) => {
    setLocalQ(v)
    setPage(1)
    onSearch?.(v)
  }

  return (
    <div className="space-y-3">
      {searchable && (
        <div className="relative max-w-xs">
          <Search className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-fg-3" />
          <Input
            placeholder={searchPlaceholder ?? t('searchDefault')}
            value={localQ}
            onChange={(e) => handleSearch(e.target.value)}
            className="ps-9 h-9 text-sm bg-foreground/5 border-border text-foreground placeholder:text-fg-3"
          />
        </div>
      )}

      <div className="rounded-xl overflow-hidden" style={{ border: '1px solid var(--tint-07)' }}>
        <table className="w-full text-sm">
          <thead>
            <tr style={{ background: 'var(--tint-04)', borderBottom: '1px solid var(--tint-07)' }}>
              {columns.map((col) => (
                <th key={col.key}
                  className={`px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-fg-2 ${col.className ?? ''}`}>
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <tr key={i} style={{ borderBottom: '1px solid var(--tint-04)' }}>
                  {columns.map((col) => (
                    <td key={col.key} className="px-4 py-3">
                      <div className="h-4 rounded animate-pulse" style={{ background: 'var(--tint-06)', width: '60%' }} />
                    </td>
                  ))}
                </tr>
              ))
            ) : paged.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="px-4 py-10 text-center text-fg-3 text-sm">
                  {emptyText ?? t('noRecords')}
                </td>
              </tr>
            ) : (
              paged.map((row) => (
                <tr key={rowKey(row)}
                  className="transition-colors hover:bg-foreground/[0.025]"
                  style={{ borderBottom: '1px solid var(--tint-04)' }}>
                  {columns.map((col) => (
                    <td key={col.key} className={`px-4 py-3 text-fg-1 ${col.className ?? ''}`}>
                      {col.render ? col.render(row) : String((row as Record<string, unknown>)[col.key] ?? '—')}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-fg-3">
          <span>{t('totalRecords', { count: filtered.length })}</span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setPage(p => Math.max(1, p - 1))}
              disabled={page === 1}
              className="p-1 rounded hover:bg-foreground/5 disabled:opacity-30 transition-colors"
            >
              <ChevronLeft className="w-4 h-4 rtl:rotate-180" />
            </button>
            <span className="text-fg-2">{t('pageOf', { page, total: totalPages })}</span>
            <button
              onClick={() => setPage(p => Math.min(totalPages, p + 1))}
              disabled={page === totalPages}
              className="p-1 rounded hover:bg-foreground/5 disabled:opacity-30 transition-colors"
            >
              <ChevronRight className="w-4 h-4 rtl:rotate-180" />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
