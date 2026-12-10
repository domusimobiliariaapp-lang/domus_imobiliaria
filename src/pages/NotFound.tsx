import { Link } from 'react-router-dom'

export function NotFound() {
  return (
    <div className="min-h-screen bg-[#F5F0E8] flex items-center justify-center p-4">
      <div className="text-center">
        <p className="text-7xl font-bold text-[#AD7B3B] mb-4">404</p>
        <h1 className="text-2xl font-bold text-[#1C2B3A] mb-2">Página não encontrada</h1>
        <p className="text-gray-500 mb-8">O endereço que você acessou não existe.</p>
        <Link
          to="/"
          className="inline-flex items-center gap-2 bg-[#1C2B3A] text-white font-medium rounded-lg px-6 py-3 text-sm hover:bg-[#1C2B3A]/90 transition-colors"
        >
          ← Voltar ao início
        </Link>
      </div>
    </div>
  )
}
