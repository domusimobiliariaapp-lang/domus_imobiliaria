import * as React from 'react'
import { Copy, Check, QrCode, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { generatePixCode, pixQrCodeUrl, type PixParams } from '@/lib/pix'
import { formatBRL } from '@/lib/repasse'

interface PixModalProps {
  open: boolean
  onClose: () => void
  params: PixParams
  title?: string
  onConfirmPaid?: () => void
}

export function PixModal({ open, onClose, params, title, onConfirmPaid }: PixModalProps) {
  const [copied, setCopied] = React.useState(false)

  const pixCode = React.useMemo(() => {
    try { return generatePixCode(params) } catch { return '' }
  }, [params])

  const qrUrl = React.useMemo(() => pixCode ? pixQrCodeUrl(pixCode) : '', [pixCode])

  function handleCopy() {
    navigator.clipboard.writeText(pixCode).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    })
  }

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div
        className="bg-background rounded-xl shadow-xl max-w-sm w-full p-6 space-y-4"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <QrCode className="h-5 w-5 text-primary" />
            <h2 className="font-serif font-medium text-lg text-primary">
              {title ?? 'PIX — Copia e Cola'}
            </h2>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Amount */}
        {params.amount && (
          <p className="text-center text-2xl font-semibold text-primary">
            {formatBRL(params.amount)}
          </p>
        )}

        {/* QR Code */}
        {qrUrl && (
          <div className="flex justify-center">
            <img src={qrUrl} alt="QR Code PIX" className="rounded-lg border border-border" width={200} height={200} />
          </div>
        )}

        {/* Copia e Cola */}
        <div className="space-y-1">
          <p className="text-xs text-muted-foreground">Código Copia e Cola</p>
          <div className="flex gap-2">
            <code className="flex-1 text-[10px] bg-muted rounded p-2 break-all leading-relaxed select-all">
              {pixCode}
            </code>
            <Button size="icon" variant="outline" onClick={handleCopy} className="shrink-0 h-auto px-3">
              {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
            </Button>
          </div>
        </div>

        {/* Recipient info */}
        <p className="text-xs text-muted-foreground text-center">
          Chave: <span className="font-mono">{params.key}</span>
          {' · '}
          Favorecido: {params.merchantName}
        </p>

        {/* Confirm paid button */}
        {onConfirmPaid && (
          <Button className="w-full" onClick={() => { onConfirmPaid(); onClose() }}>
            Confirmar pagamento realizado
          </Button>
        )}
      </div>
    </div>
  )
}
