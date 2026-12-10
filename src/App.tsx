import { BrowserRouter, Routes, Route, Navigate, Outlet, useParams, useLocation } from 'react-router-dom'
import { lazy, Suspense, type ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AuthProvider, useAuth } from '@/hooks/useAuth'
import { ToastProvider } from '@/components/ui/toast'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import { AdminLayout } from '@/components/layout/AdminLayout'
import { PortalLayout } from '@/components/layout/PortalLayout'

// Páginas essenciais importadas diretamente para imunizar contra falhas de carregamento dinâmico
import { LandingPage } from '@/pages/LandingPage'
import { LoginAdmin } from '@/pages/LoginAdmin'
import { RecuperarSenha } from '@/pages/RecuperarSenha'
import { NotFound } from '@/pages/NotFound'
import { LoginPortal } from '@/pages/LoginPortal'
import { DashboardAdmin } from '@/pages/DashboardAdmin'
import { PropertiesAdmin } from '@/pages/PropertiesAdmin'
import { ContractsAdmin } from '@/pages/ContractsAdmin'
import { SalesAdmin } from '@/pages/SalesAdmin'
import { ClientsAdmin } from '@/pages/ClientsAdmin'

// Helper com auto-recarregamento: caso uma versão nova do app tenha sido publicada e o browser tente baixar um chunk renomeado, recarrega a página automaticamente
function lazyRetry<T extends React.ComponentType<any>>(factory: () => Promise<{ default: T }>) {
  return lazy(async () => {
    try {
      return await factory()
    } catch {
      window.location.reload()
      return new Promise<{ default: T }>(() => {})
    }
  })
}

const RenewalsAdmin = lazyRetry(() => import('@/pages/RenewalsAdmin').then(m => ({ default: m.RenewalsAdmin })))
const CrmAdmin = lazyRetry(() => import('@/pages/CrmAdmin').then(m => ({ default: m.CrmAdmin })))
const InspectionsAdmin = lazyRetry(() => import('@/pages/InspectionsAdmin').then(m => ({ default: m.InspectionsAdmin })))
const FinancialAdmin = lazyRetry(() => import('@/pages/FinancialAdmin').then(m => ({ default: m.FinancialAdmin })))
const LegalAdmin = lazyRetry(() => import('@/pages/LegalAdmin').then(m => ({ default: m.LegalAdmin })))
const AdministrativeAdmin = lazyRetry(() => import('@/pages/AdministrativeAdmin').then(m => ({ default: m.AdministrativeAdmin })))
const AdminSupport = lazyRetry(() => import('@/pages/AdminSupport').then(m => ({ default: m.AdminSupport })))
const AdminTeam = lazyRetry(() => import('@/pages/AdminTeam').then(m => ({ default: m.AdminTeam })))
const AdminUpgrade = lazyRetry(() => import('@/pages/AdminUpgrade').then(m => ({ default: m.AdminUpgrade })))
import { PlanFeatureGate } from '@/components/auth/PlanFeatureGate'
const PortalDashboard = lazyRetry(() => import('@/pages/portal/PortalDashboard').then(m => ({ default: m.PortalDashboard })))
const PortalProperties = lazyRetry(() => import('@/pages/portal/PortalProperties').then(m => ({ default: m.PortalProperties })))
const PortalLeases = lazyRetry(() => import('@/pages/portal/PortalLeases').then(m => ({ default: m.PortalLeases })))
const PortalPayments = lazyRetry(() => import('@/pages/portal/PortalPayments').then(m => ({ default: m.PortalPayments })))
const PortalDocuments = lazyRetry(() => import('@/pages/portal/PortalDocuments').then(m => ({ default: m.PortalDocuments })))
const PortalRepasses = lazyRetry(() => import('@/pages/portal/PortalRepasses').then(m => ({ default: m.PortalRepasses })))
const PublicPropertyDetail = lazyRetry(() => import('@/pages/PublicPropertyDetail').then(m => ({ default: m.PublicPropertyDetail })))
const PublicProperties = lazyRetry(() => import('@/pages/PublicProperties').then(m => ({ default: m.PublicProperties })))
const DevOrganizations = lazyRetry(() => import('@/pages/DevOrganizations').then(m => ({ default: m.DevOrganizations })))
const DevLayout = lazyRetry(() => import('@/pages/DevLayout').then(m => ({ default: m.DevLayout })))
const DevUsers = lazyRetry(() => import('@/pages/DevUsers').then(m => ({ default: m.DevUsers })))
const DevTickets = lazyRetry(() => import('@/pages/DevTickets').then(m => ({ default: m.DevTickets })))
const DevErrors = lazyRetry(() => import('@/pages/DevErrors').then(m => ({ default: m.DevErrors })))
const DevAudit = lazyRetry(() => import('@/pages/DevAudit').then(m => ({ default: m.DevAudit })))
const DevPlans = lazyRetry(() => import('@/pages/DevPlans').then(m => ({ default: m.DevPlans })))
const DevLeads = lazyRetry(() => import('@/pages/DevLeads').then(m => ({ default: m.DevLeads })))
const DevAsaas = lazyRetry(() => import('@/pages/DevAsaas').then(m => ({ default: m.DevAsaas })))
const DevContact = lazyRetry(() => import('@/pages/DevContact').then(m => ({ default: m.DevContact })))
const ChangePassword = lazyRetry(() => import('@/pages/ChangePassword').then(m => ({ default: m.ChangePassword })))
const TermsPage = lazyRetry(() => import('@/pages/TermsPage').then(m => ({ default: m.TermsPage })))
const PrivacyPage = lazyRetry(() => import('@/pages/PrivacyPage').then(m => ({ default: m.PrivacyPage })))
const PublicPortalXml = lazyRetry(() => import('@/pages/PublicPortalXml').then(m => ({ default: m.PublicPortalXml })))
import { getSubdomainInfo } from '@/lib/subdomain'

function PageLoading() {
  return (
    <div className="flex h-screen items-center justify-center bg-background">
      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#AD7B3B]" />
    </div>
  )
}

function RequireAuth({ children, allowedRoles }: { children: ReactNode; allowedRoles: string[] }) {
  const { profile, loading, requiresPasswordChange } = useAuth()
  const location = useLocation()

  if (loading) {
    return <PageLoading />
  }

  if (!profile) {
    // Redireciona para o login correto: cliente vai para o login do portal; equipe interna para /login
    const isPortalRoute = location.pathname.startsWith('/portal')
    return <Navigate to={isPortalRoute ? '/portal/login' : '/login'} replace />
  }

  // A troca de senha obrigatória só se aplica à equipe interna (admin, corretor, financeiro, juridico).
  // O DEV fica fora do admin e clientes acessam via código OTP sem senha — mandá-los para /admin/primeiro-acesso
  // geraria um loop infinito porque AdminRoutes recusa clientes e os devolve ao portal.
  if (
    requiresPasswordChange &&
    profile.role !== 'dev' &&
    profile.role !== 'cliente' &&
    location.pathname !== '/admin/primeiro-acesso'
  ) {
    return <Navigate to="/admin/primeiro-acesso" replace />
  }

  if (!allowedRoles.includes(profile.role)) {
    // Cada papel tem seu ambiente de destino sem loops circulares
    if (profile.role === 'cliente') {
      if (location.pathname !== '/portal/dashboard') {
        return <Navigate to="/portal/dashboard" replace />
      }
      return <Navigate to="/portal/login" replace />
    }
    if (profile.role === 'dev') {
      if (location.pathname !== '/dev') {
        return <Navigate to="/dev" replace />
      }
      return <Navigate to="/login" replace />
    }
    // Equipe interna tentando acessar área de cliente ou outra não permitida:
    if (!location.pathname.startsWith('/admin')) {
      return <Navigate to="/admin/dashboard" replace />
    }
    return <Navigate to="/login" replace />
  }

  return <>{children}</>
}

function AdminRoutes() {
  return (
    <RequireAuth allowedRoles={['admin', 'corretor', 'financeiro', 'juridico']}>
      <Outlet />
    </RequireAuth>
  )
}

function DevRoutes() {
  return (
    <RequireAuth allowedRoles={['dev']}>
      <Outlet />
    </RequireAuth>
  )
}

function PortalRoutes() {
  return (
    <RequireAuth allowedRoles={['cliente']}>
      <Outlet />
    </RequireAuth>
  )
}

/**
 * Links /imovel/:id existiam antes do multi-tenant, quando só havia a Domus.
 * Redireciona para o slug correspondente em vez de quebrar silenciosamente.
 */
function LegacyPropertyRedirect() {
  const { id } = useParams<{ id: string }>()
  return <Navigate to={`/domus/imovel/${id}`} replace />
}

/**
 * Roteador inteligente da raiz (/):
 * - Se acessado via subdomínio de imobiliária (ex: aurora.domus.com.br ou aurora.localhost:5173),
 *   redireciona para a vitrine pública daquela imobiliária (/aurora/imoveis).
 * - Se acessado no domínio principal (ex: domus.com.br ou localhost:5173), exibe a Landing Page.
 */
function RootRoute() {
  const subdomain = getSubdomainInfo()
  if (subdomain.isSubdomain && subdomain.slug) {
    return <Navigate to={`/${subdomain.slug}/imoveis`} replace />
  }
  return <LandingPage />
}

/**
 * Roteador de login do portal:
 * Se acessado via subdomínio da imobiliária, redireciona para o login do portal com o slug correspondente.
 */
function PortalLoginRoute() {
  const subdomain = getSubdomainInfo()
  if (subdomain.isSubdomain && subdomain.slug) {
    return <Navigate to={`/${subdomain.slug}/portal/login`} replace />
  }
  return <LoginPortal />
}

function AppRoutes() {
  return (
    <Suspense fallback={<PageLoading />}>
      <Routes>
        {/* Rota raiz inteligente: Landing Page no domínio principal ou Vitrine no subdomínio */}
        <Route path="/" element={<RootRoute />} />
        <Route path="/landing" element={<LandingPage />} />
        <Route path="/termos" element={<TermsPage />} />
        <Route path="/privacidade" element={<PrivacyPage />} />

        {/* Redirecionamentos de rotas auxiliares para o Financeiro da imobiliária */}
        <Route path="/financeiro" element={<Navigate to="/admin/financial" replace />} />
        <Route path="/financeiro/*" element={<Navigate to="/admin/financial" replace />} />
        <Route path="/financial" element={<Navigate to="/admin/financial" replace />} />
        <Route path="/solar" element={<Navigate to="/admin/dashboard" replace />} />
        <Route path="/solar/*" element={<Navigate to="/admin/dashboard" replace />} />

        {/* Public login routes */}
        <Route path="/login" element={<LoginAdmin />} />
        <Route path="/entrar" element={<Navigate to="/login" replace />} />
        <Route path="/recuperar-senha" element={<RecuperarSenha />} />
        <Route path="/portal/login" element={<PortalLoginRoute />} />
        {/* O portal identifica o cliente por CPF/telefone, o que não é único entre
            imobiliárias. O slug diz de quem é a carteira que está entrando. */}
        <Route path="/:slug/portal/login" element={<LoginPortal />} />

        {/* Área da conta DEV. Fica fora de /login de propósito: essa tela manda o
            usuário para /admin ou /portal conforme o papel, e o DEV não é dos dois. */}
        <Route path="/dev" element={<DevRoutes />}>
          <Route element={<DevLayout />}>
            <Route index element={<DevOrganizations />} />
            <Route path="leads" element={<DevLeads />} />
            <Route path="planos" element={<DevPlans />} />
            <Route path="asaas" element={<DevAsaas />} />
            <Route path="contato" element={<DevContact />} />
            <Route path="usuarios" element={<DevUsers />} />
            <Route path="chamados" element={<DevTickets />} />
            <Route path="erros" element={<DevErrors />} />
            <Route path="auditoria" element={<DevAudit />} />
          </Route>
        </Route>

        {/* Admin routes */}
        <Route path="/admin" element={<AdminRoutes />}>
          {/* Troca de senha obrigatória no 1º acesso (fora do AdminLayout) */}
          <Route path="primeiro-acesso" element={<ChangePassword />} />
          <Route
            element={
              <AdminLayout>
                <Outlet />
              </AdminLayout>
            }
          >
            <Route index element={<Navigate to="/admin/dashboard" replace />} />
            <Route path="dashboard" element={<DashboardAdmin />} />
            <Route path="properties" element={<PropertiesAdmin />} />
            <Route
              path="crm"
              element={
                <PlanFeatureGate
                  feature="crm"
                  title="CRM Imobiliário & Radar"
                  description="Acompanhe leads, qualifique clientes e cruze o perfil de busca com os imóveis da carteira em um funil inteligente."
                  benefits={[
                    'Funil Kanban com etapas de atendimento customizáveis',
                    'Radar que cruza clientes com imóveis disponíveis instantaneamente',
                    'Histórico de visitas, propostas e negociações em andamento',
                  ]}
                >
                  <CrmAdmin />
                </PlanFeatureGate>
              }
            />
            <Route path="clients" element={<ClientsAdmin />} />
            <Route path="sales" element={<SalesAdmin />} />
            <Route path="contracts" element={<ContractsAdmin />} />
            <Route
              path="inspections"
              element={
                <PlanFeatureGate
                  feature="vistorias"
                  title="Vistorias Digitais Fotográficas"
                  description="Gere laudos fotográficos com data, hora, assinatura digital das partes e comparativo de entrega das chaves."
                  benefits={[
                    'Upload de fotos por cômodo com notas de estado de conservação',
                    'Laudo em PDF pronto para assinatura do inquilino e proprietário',
                    'Histórico auditável para evitar contestações na devolução do imóvel',
                  ]}
                >
                  <InspectionsAdmin />
                </PlanFeatureGate>
              }
            />
            <Route path="renewals" element={<RenewalsAdmin />} />
            <Route path="financial" element={<FinancialAdmin />} />
            <Route path="legal" element={<LegalAdmin />} />
            <Route path="administrative" element={<AdministrativeAdmin />} />
            <Route path="configuracoes" element={<Navigate to="/admin/administrative?tab=configuracoes" replace />} />
            <Route path="upgrade" element={<AdminUpgrade />} />
            {/* Locações e Contratos são a mesma tabela (leases). Unificar evita duas telas divergentes. */}
            <Route path="leases" element={<Navigate to="/admin/contracts" replace />} />
            <Route path="chamados" element={<AdminSupport />} />
            <Route path="equipe" element={<AdminTeam />} />

          </Route>
        </Route>

        {/* Portal routes */}
        <Route path="/portal" element={<PortalRoutes />}>
          <Route
            element={
              <PortalLayout>
                <Outlet />
              </PortalLayout>
            }
          >
            <Route index element={<Navigate to="/portal/dashboard" replace />} />
            <Route path="dashboard" element={<PortalDashboard />} />
            <Route path="properties" element={<PortalProperties />} />
            <Route path="leases" element={<PortalLeases />} />
            <Route path="payments" element={<PortalPayments />} />
            <Route path="documents" element={<PortalDocuments />} />
            <Route path="repasses" element={<PortalRepasses />} />
          </Route>
        </Route>


        {/* Vitrine pública, por prefixo de caminho: /:slug/imoveis e /:slug/imovel/:id.
            Cada imobiliária tem o seu próprio slug, então uma vitrine nunca mostra
            os imóveis de outra. */}
        <Route path="/:slug/imoveis" element={<PublicProperties />} />
        <Route path="/:slug/imovel/:id" element={<PublicPropertyDetail />} />
        <Route path="/:slug/portais.xml" element={<PublicPortalXml />} />
        <Route path="/:slug/feed.xml" element={<PublicPortalXml />} />

        {/* Links antigos, sem o slug, ainda divulgadas pela Domus. */}
        <Route path="/imoveis" element={<Navigate to="/domus/imoveis" replace />} />
        <Route path="/imovel/:id" element={<LegacyPropertyRedirect />} />

        {/* 404 - rota não encontrada */}
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  )
}

const appQueryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5, // 5 minutos
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={appQueryClient}>
        <AuthProvider>
          <ToastProvider>
            <BrowserRouter>
              <AppRoutes />
            </BrowserRouter>
          </ToastProvider>
        </AuthProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  )
}

export default App
