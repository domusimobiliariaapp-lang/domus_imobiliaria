# Domus — Log de Correções de Bugs

> Registro de todos os bugs e erros corrigidos antes da venda do sistema.

---

## Sessão 1 — Upload, PIX e Bugs do QA inicial

### R2 — Upload de fotos em Vistorias falhava com CORS
- **Sintoma:** "Failed to fetch" ao tentar enviar imagem na tela de Vistorias
- **Causa:** Edge function `domus-r2-upload` tinha CORS fixo em `http://localhost:5173`
- **Fix:** CORS alterado para `'*'`; upload refeito via `fetch` manual com header `Authorization` em vez do client Supabase (que não suporta FormData corretamente)
- **Arquivos:** `supabase/functions/domus-r2-upload/index.ts`, `src/hooks/useR2Upload.ts`

---

### PIX — QR Code com formato inválido (BACEN EMV)
- **Sintoma:** QR Code gerado era rejeitado por apps de banco
- **Causa (3 bugs):**
  1. GUID em maiúsculas (`BR.GOV.BCB.PIX` → deve ser `br.gov.bcb.pix`)
  2. Campo `01` presente (reservado para QR dinâmico, proibido em QR estático)
  3. Descrição com caracteres não-ASCII (acentos quebravam o CRC)
- **Fix:** Corrigidos os três pontos em `src/lib/pix.ts`
- **Arquivo:** `src/lib/pix.ts`

---

### Bug 1 — CEP revertia para "00000-000" ao editar endereço
- **Sintoma:** Usuário preenchia o CEP, editava outro campo (rua, bairro) e o CEP sumia
- **Causa:** `updateAddressField` resetava `zip_code` para `''` em qualquer atualização que não fosse o próprio CEP
- **Fix:** Lógica alterada para sempre preservar `prev.zip_code`
- **Arquivo:** `src/components/PropertyModal.tsx`

---

### Bug 2 — Contagem da carteira no rodapé ficava desatualizada
- **Sintoma:** Após criar ou excluir imóvel, o rodapé da sidebar continuava mostrando a contagem antiga
- **Causa:** Evento `domus:plan-updated` não era disparado após operações CRUD de imóveis
- **Fix:** `window.dispatchEvent(new CustomEvent('domus:plan-updated'))` adicionado nos handlers de criar e excluir
- **Arquivo:** `src/pages/PropertiesAdmin.tsx`

---

### Bug 3 — Plural incorreto: "1 livres"
- **Sintoma:** Dashboard mostrava "1 livres" (deveria ser "1 livre")
- **Fix:** Lógica condicional `stats.available_properties === 1 ? ' livre' : ' livres'`
- **Arquivo:** `src/pages/DashboardAdmin.tsx`

---

### Bug 4 — Contagem de "Atrasados" divergia entre Dashboard e Financeiro
- **Sintoma:** Dashboard mostrava X atrasados, Financeiro mostrava Y (valor diferente)
- **Causa:** Critérios de "atrasado" diferentes entre os dois painéis
- **Fix:** Unificado para: `status === 'atrasado'` OU (`status !== 'pago'` E `due_date < hoje`)
- **Arquivo:** `src/pages/FinancialAdmin.tsx`

---

### Bug 5 — Coluna "Relação" mostrava '-' para locatários em Clientes
- **Sintoma:** Clientes adicionados como locatários via contrato apareciam sem relação definida
- **Causa:** `tipo_relacao` era nulo no banco para clientes criados pelo fluxo de contrato; label era buscado com `.replace()` em vez de mapear pelo array `RELATION_TYPES`
- **Fix:** Substituído por `RELATION_TYPES.find(r => r.value === c.tipo_relacao)?.label || '-'`
- **Arquivo:** `src/pages/ClientsAdmin.tsx`

---

## Sessão 2 — Bugs do QA completo

### Bug A — UUIDs exibidos em vez de nomes (crítico)
- **Sintoma:**
  - Dashboard > "Próximos Vencimentos": mostrava `Contrato f0d22b26`, `Imóvel: 56621cac`, `Locatário: 4319816d`
  - Dashboard > "Pendências Financeiras": mostrava `Pagamento c1807c50`, `Contrato: f0d22b26`
  - Financeiro > coluna CONTRATO: `#f0d22b26`, `#ec179d13`
- **Causa:** Componentes usavam `.id.slice(0,8)` diretamente em vez de buscar o dado relacionado
- **Fix:**
  - `DashboardAdmin`: adicionado `useProperties()`; lookup de `property.title` e `profile.full_name` nos dois painéis
  - `FinancialAdmin`: coluna Contrato usa `p.property?.title` (já disponível no fetchData enriquecido)
- **Arquivos:** `src/pages/DashboardAdmin.tsx`, `src/pages/FinancialAdmin.tsx`

---

### Bug B — Alerta de inadimplência mostrava "Inquilino" genérico
- **Sintoma:** Card de inadimplência no Dashboard mostrava "Inquilino" em vez do nome do locatário
- **Causa:** Código buscava `profiles.find(pr => pr.id === p.tenant_id)` — mas `payment` não tem `tenant_id`; a ligação é `payment.lease_id → lease.tenant_id`; e ainda usava `profile?.name` (campo inexistente, o correto é `full_name`)
- **Fix:** Busca via `leases.find(l => l.id === p.lease_id)?.tenant_id` + `profile?.full_name`
- **Arquivo:** `src/components/dashboard/SmartAlertsCard.tsx`

---

### Bug C — "0d atraso" para pagamentos atrasados
- **Sintoma:** Pagamentos marcados como atrasados apareciam com "0d atraso" no card de inadimplência
- **Causa:** `new Date('2026-12-10')` é parseado como UTC meia-noite; `today.setHours(0,0,0,0)` é meia-noite local (UTC-3 = 3h à frente do UTC), resultando em diferença de 3h → `Math.floor(0.125) = 0`
- **Fix:** `new Date(dueDate)` → `new Date(dueDate + 'T00:00:00')` para parsear como meia-noite local
- **Arquivo:** `src/components/dashboard/SmartAlertsCard.tsx`

---

### Bug D — Painel de Resolução mostrava todos os contratos, não só os próximos
- **Sintoma:** Texto "X contratos próximos da data de renovação" usava `upcomingContracts.length` que era o total dos 5 exibidos, não os vencendo em breve
- **Causa:** `upcomingContracts` era `.slice(0,5)` de TODOS os contratos ativos, sem filtro de prazo
- **Fix:** Criado `contractsExpiringSoonCount` (calculado antes do slice, filtrando `daysLeft >= 0 && <= 60`); stat card e Painel usam essa variável
- **Arquivo:** `src/pages/DashboardAdmin.tsx`

---

### Bug E — Formatação monetária inconsistente nos KPIs de Pagamentos
- **Sintoma:** "Total previsto" mostrava `R$ 69.300` sem centavos; outros cards mostravam `R$ 66.000,00`
- **Causa:** Card "Total previsto" usava `minimumFractionDigits: 0`, os outros não
- **Fix:** Removido `minimumFractionDigits: 0`
- **Arquivo:** `src/pages/FinancialAdmin.tsx`

---

### Bug F — Relatório de Repasse mostrava "—" nas colunas Imóvel e Contrato
- **Sintoma:** Todas as linhas do Relatório de Repasse exibiam "—" para Imóvel e Contrato
- **Causa:** Dados eram lidos de `r.termos[0]?.property_id` — se não houvesse `fee_terms` configurado para o contrato, `r.termos` era vazio e retornava `undefined`
- **Fix:** `property_title` e `lease_id` adicionados ao nível raiz do objeto `RepasseLocacao`; tabela passa a usar `r.property_title` e `r.lease_id` diretamente
- **Arquivos:** `src/lib/repasse.ts`, `src/pages/FinancialAdmin.tsx`

---

### Bug G — Divergência na contagem de pagamentos pendentes
- **Sintoma:** Administrativo mostrava "37 Pagamentos Pendentes"; Financeiro mostrava "36 Pendentes"
- **Causa:** `useDashboardStats` contava todos os `status = 'pendente'` sem filtro de data; `FinancialAdmin` excluía os com `due_date < hoje`
- **Fix:** `pending_payments` em `useSupabase.ts` passa a excluir entradas com `due_date` passado, igualando os critérios
- **Arquivo:** `src/hooks/useSupabase.ts`

---

---

## Sessão 3 — Vistorias (commit 697f1ec)

### Bug H — Foto sumia ao salvar vistoria
- **Sintoma:** Upload mostrava "Arquivo enviado com sucesso!" e foto chegava no R2, mas ao reabrir o laudo nenhuma foto aparecia
- **Causa:** Stale closure no `onChange` do input de foto — `const copy = [...checklistItems]` capturava o state do render anterior; ao completar o upload async (após re-render causado por `uploading: true`), `setChecklistItems(copy)` sobrescrevia o state com a cópia desatualizada, perdendo a URL recém-gravada
- **Fix:** Substituído por `setChecklistItems(prev => { const copy = [...prev]; copy[index] = { ...copy[index], photoUrl: result.url }; return copy })` — functional update garante leitura do state atual
- **Bônus:** Erro do insert de `inspection_items` agora mostra toast (antes era só `console.error` silencioso)
- **Arquivo:** `src/pages/InspectionsAdmin.tsx`

---

### Bug I — Data da vistoria mostrava -1 dia
- **Sintoma:** Vistoria criada em 10/12 aparecia como "09/12/2026" no card da lista e no laudo
- **Causa:** Mesmo problema de timezone do Bug C — `new Date('2026-12-10')` parseia como UTC meia-noite, que em UTC-3 é o dia anterior
- **Fix:** `new Date(date + 'T00:00:00')` nos dois locais de exibição: card da lista e cabeçalho do laudo modal
- **Arquivo:** `src/pages/InspectionsAdmin.tsx`

---

*Atualizado em 10/12/2026 — todos os fixes verificados manualmente pelo Rafael.*
