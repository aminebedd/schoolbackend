'use client'
import { Component, type ReactNode } from 'react'
import { AlertTriangle, RefreshCw } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'

interface Props { children: ReactNode; fallback?: ReactNode; t: (key: string) => string }
interface State { hasError: boolean; message: string }

class ErrorBoundaryInner extends Component<Props, State> {
  state: State = { hasError: false, message: '' }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message }
  }

  render() {
    const { t } = this.props
    if (this.state.hasError) {
      if (this.props.fallback) return this.props.fallback
      return (
        <div className="flex flex-col items-center justify-center min-h-[400px] gap-4 text-center px-4">
          <div className="w-16 h-16 rounded-2xl flex items-center justify-center"
            style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.2)' }}>
            <AlertTriangle className="w-8 h-8 text-red-400" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-foreground mb-1">{t('somethingWentWrong')}</h2>
            <p className="text-sm text-fg-2 max-w-sm">{this.state.message || t('unexpectedError')}</p>
          </div>
          <Button
            onClick={() => { this.setState({ hasError: false, message: '' }); window.location.reload() }}
            variant="ghost"
            className="gap-2 text-fg-1 hover:text-foreground"
          >
            <RefreshCw className="w-4 h-4" />
            {t('refreshPage')}
          </Button>
        </div>
      )
    }
    return this.props.children
  }
}

export function ErrorBoundary({ children, fallback }: Omit<Props, 't'>) {
  const t = useTranslations('errors')
  return <ErrorBoundaryInner fallback={fallback} t={t}>{children}</ErrorBoundaryInner>
}
