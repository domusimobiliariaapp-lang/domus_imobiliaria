import * as React from 'react'
import { Copy, Check, QrCode, X, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { generatePixCode, pixQrCodeUrl, type PixParams } from '@/lib/pix'
import { formatBRL } from '@/lib/repasse'
import { useR2Upload } from '@/hooks/useR2Upload'

interface PixModalProps {
  open: boolean
  onClose: () => void
  params: PixParams
  title?: string
  onConfirmPaid?: (comprovavanteUrl?: string) => void | Promise<void>
}

export function PixModal({ open, onClose, params, title, onConfirmPaid }: PixModalProps) {
  const [copied, setCopied] = React.useState(false)
  const [comprovavanteFile, setComprovavanteFile] = React.useState<File | null>(null)
  const [confirming, setConfirming] = React.useState(false)
  const { uploadFile, uploading } = useR2Upload()

  React.useEffect(() => {
    if (!open) {
      setCopied(false)
      setComprovavanteFile(null)
      setConfirming(false)
    }
  }, [open])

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

  async function handleConfirm() {
    if (!onConfirmPaid) return
    setConfirming(true)
    try {
      let url: string | undefined
      if (comprovavanteFile) {
        const result = await uploadFile(comprovavanteFile, 'comprovantes')
        url = result?.url
      }
      await onConfirmPaid(url)
      onClose()
    } finally {
      setConfirming(false)
    }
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

        {/* Confirm paid section */}
        {onConfirmPaid && (
          <div className="space-y-3 pt-1 border-t border-border">
            <p className="text-xs text-muted-foreground text-center">
              Pague no app do seu banco com o código ou QR acima e depois confirme aqui.
            </p>

            {/* Comprovante upload */}
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground block">
                Comprovante (opcional — imagem ou PDF)
              </label>
              <label className="flex items-center gap-2 cursor-pointer rounded-md border border-dashed border-border hover:border-primary/50 px-3 py-2 text-xs text-muted-foreground hover:text-primary transition-colors">
                <Upload className="h-4 w-4 shrink-0" />
                <span className="truncate">
                  {comprovavanteFile ? comprovavanteFile.name : 'Selecionar arquivo…'}
                </span>
                <input
                  type="file"
                  accept="image/*,.pdf"
                  className="sr-only"
                  onChange={e => setComprovavanteFile(e.target.files?.[0] ?? null)}
                />
              </label>
            </div>

            <Button
              className="w-full"
              onClick={handleConfirm}
              disabled={confirming || uploading}
            >
              {(confirming || uploading) ? (
                <>
                  <svg className="animate-spin -ml-1 mr-2 h-4 w-4" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                  </svg>
                  Salvando…
                </>
              ) : 'Marcar como pago'}
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}
