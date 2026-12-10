import * as React from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { TrendingUp } from 'lucide-react'
import { supabase } from '@/integrations/supabase/client'
import { formatBRL } from '@/lib/repasse'
import { useToast } from '@/components/ui/toast'
import type { Lease } from '@/types'

const INDICES = [
  { value: 'ipca', label: 'IPCA (referência: 4,83%)', pct: 4.83 },
  { value: 'igpm', label: 'IGP-M (referência: 6,30%)', pct: 6.30 },
  { value: 'inpc', label: 'INPC (referência: 4,65%)', pct: 4.65 },
  { value: 'manual', label: 'Percentual manual', pct: null },
]

interface ReajusteDialogProps {
  lease: Lease | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
}

export function ReajusteDialog({ lease, open, onOpenChange, onSuccess }: ReajusteDialogProps) {
  const { addToast } = useToast()
  const [indice, setIndice] = React.useState('ipca')
  const [pctManual, setPctManual] = React.useState('')
  const [loading, setLoading] = React.useState(false)

  React.useEffect(() => {
    if (open) {
      setIndice('ipca')
      setPctManual('')
    }
  }, [open])

  if (!lease) return null

  const pctSelecionado = indice === 'manual'
    ? parseFloat(pctManual.replace(',', '.')) || 0
    : INDICES.find(i => i.value === indice)?.pct ?? 0

  const valorAtual = lease.rent_amount ?? 0
  const valorNovo = valorAtual * (1 + pctSelecionado / 100)
  const diferenca = valorNovo - valorAtual

  const handleAplicar = async () => {
    if (pctSelecionado <= 0) {
      addToast('Informe um percentual válido.', 'error')
      return
    }
    setLoading(true)
    try {
      const { error: errLease } = await supabase
        .from('leases')
        .update({ rent_amount: parseFloat(valorNovo.toFixed(2)) })
        .eq('id', lease.id)
      if (errLease) throw errLease

      const { error: errPayments } = await supabase
        .from('payments')
        .update({ amount: parseFloat(valorNovo.toFixed(2)) })
        .eq('lease_id', lease.id)
        .eq('status', 'pendente')
      if (errPayments) throw errPayments

      addToast(`Reajuste de ${pctSelecionado.toFixed(2)}% aplicado com sucesso.`, 'success')
      onSuccess()
      onOpenChange(false)
    } catch (err: unknown) {
      addToast(err instanceof Error ? err.message : 'Erro ao aplicar reajuste.', 'error')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-2 mb-1">
            <span className="p-2 rounded-lg bg-[#17323D]/10 text-[#17323D] dark:bg-[#AD7B3B]/10 dark:text-[#AD7B3B]">
              <TrendingUp className="w-5 h-5" />
            </span>
            <DialogTitle className="text-lg font-serif">Reajuste de Aluguel</DialogTitle>
          </div>
        </DialogHeader>

        <div className="space-y-5 py-2">
          <div className="flex justify-between items-center p-3 rounded-xl bg-muted/40 border border-border">
            <span className="text-sm text-muted-foreground">Valor atual</span>
            <span className="text-lg font-serif font-bold text-foreground">{formatBRL(valorAtual)}</span>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-semibold">Índice de Reajuste</Label>
            <select
              value={indice}
              onChange={e => setIndice(e.target.value)}
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              {INDICES.map(i => (
                <option key={i.value} value={i.value}>{i.label}</option>
              ))}
            </select>
            <p className="text-[11px] text-muted-foreground">
              Percentuais de referência do último índice divulgado — atualize manualmente se necessário.
            </p>
          </div>

          {indice === 'manual' && (
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Percentual (%)</Label>
              <Input
                value={pctManual}
                onChange={e => setPctManual(e.target.value)}
                placeholder="Ex: 5,00"
                className="text-sm"
              />
            </div>
          )}

          {pctSelecionado > 0 && (
            <div className="p-4 rounded-xl bg-gradient-to-r from-[#17323D]/5 to-transparent border border-[#17323D]/20 dark:border-[#AD7B3B]/20 space-y-2">
              <p className="text-xs font-semibold text-foreground">Simulação</p>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Reajuste aplicado</span>
                <span className="font-medium text-[#AD7B3B]">+{pctSelecionado.toFixed(2)}%</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Acréscimo mensal</span>
                <span className="font-medium">+{formatBRL(diferenca)}</span>
              </div>
              <div className="flex justify-between items-center border-t border-border/50 pt-2">
                <span className="text-sm font-semibold">Novo valor mensal</span>
                <span className="text-xl font-serif font-bold text-[#17323D] dark:text-[#EEECE5]">{formatBRL(valorNovo)}</span>
              </div>
            </div>
          )}

          <p className="text-[11px] text-muted-foreground">
            O reajuste atualiza o valor do contrato e as parcelas com status <strong>Pendente</strong>.
          </p>
        </div>

        <DialogFooter>
          <Button variant="ghost" size="sm" onClick={() => onOpenChange(false)} disabled={loading}>
            Cancelar
          </Button>
          <Button
            size="sm"
            onClick={handleAplicar}
            disabled={loading || pctSelecionado <= 0}
            className="bg-[#17323D] hover:bg-[#17323D]/90 text-white dark:bg-[#AD7B3B] dark:hover:bg-[#AD7B3B]/90"
          >
            {loading ? 'Aplicando…' : 'Aplicar Reajuste'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
