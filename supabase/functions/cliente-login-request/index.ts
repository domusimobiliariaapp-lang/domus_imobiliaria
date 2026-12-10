import { serve } from 'https://deno.land/std@0.177.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

// Simple in-memory rate limiter (not suitable for production multi-instance)
// In production, use Redis or a dedicated rate limiting service
const rateLimitMap = new Map<string, { count: number; resetTime: number }>()
const RATE_LIMIT_WINDOW = 60 * 1000 // 1 minute
const MAX_REQUESTS = 3 // max 3 requests per window

function isRateLimited(key: string): boolean {
  const now = Date.now()
  const entry = rateLimitMap.get(key)

  if (!entry) {
    rateLimitMap.set(key, { count: 1, resetTime: now + RATE_LIMIT_WINDOW })
    return false
  }

  if (now > entry.resetTime) {
    // Reset the window
    rateLimitMap.set(key, { count: 1, resetTime: now + RATE_LIMIT_WINDOW })
    return false
  }

  if (entry.count >= MAX_REQUESTS) {
    return true
  }

  // Increment count
  rateLimitMap.set(key, { count: entry.count + 1, resetTime: entry.resetTime })
  return false
}

// Clean up old entries periodically (every 5 minutes)
setInterval(() => {
  const now = Date.now()
  for (const [key, entry] of rateLimitMap.entries()) {
    if (now > entry.resetTime) {
      rateLimitMap.delete(key)
    }
  }
}, 5 * 60 * 1000)

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function maskEmail(email: string): string {
  const [local, domain] = email.split('@')
  if (local.length <= 2) {
    return `${local[0]}***@${domain}`
  }
  return `${local.slice(0, 2)}***@${domain}`
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Método não permitido' }), {
      status: 405,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

    // Client with anon key for auth operations
    const supabase = createClient(supabaseUrl, supabaseAnonKey)

    // Admin client for reading configs
    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey)

    const { cpf_cnpj, slug } = await req.json()

    // Rate limiting por IP e identificador
    const clientIp = req.headers.get('x-forwarded-for')?.split(',')[0].trim() ||
                     req.headers.get('x-real-ip') ||
                     'unknown'
    const cleanId = typeof cpf_cnpj === 'string' ? cpf_cnpj.replace(/\D/g, '') : 'unknown'
    const rateLimitKey = `${clientIp}:${cleanId}`

    if (isRateLimited(rateLimitKey)) {
      return new Response(JSON.stringify({ error: 'Muitas tentativas. Aguarde 1 minuto antes de tentar novamente.' }), {
        status: 429,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    if (!cpf_cnpj) {
      return new Response(JSON.stringify({ error: 'CPF/CNPJ é obrigatório' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    // Clean CPF/CNPJ (remove non-digits)
    const cpfCnpjLimpo = cpf_cnpj.replace(/\D/g, '')

    // O slug é obrigatório: sem ele, um mesmo CPF/CNPJ cadastrado em duas
    // imobiliárias seria ambíguo e o código cairia na carteira errada.
    if (!slug || typeof slug !== 'string') {
      return new Response(JSON.stringify({ error: 'Imobiliária não informada. Acesse o link recebido da sua imobiliária.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const { data: org, error: orgError } = await supabaseAdmin
      .from('organizations')
      .select('id, slug, name, active')
      .eq('slug', slug)
      .maybeSingle()

    if (orgError || !org || !org.active) {
      return new Response(JSON.stringify({ error: 'Imobiliária não encontrada.' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    // Busca perfil por CPF/CNPJ dentro da organização
    const { data: profiles, error: profileError } = await supabaseAdmin
      .from('profiles')
      .select('id, email, full_name')
      .eq('org_id', org.id)
      .eq('cpf_cnpj_limpo', cpfCnpjLimpo)
      .eq('role', 'cliente')
      .limit(2)

    if (profileError || !profiles || profiles.length === 0) {
      return new Response(JSON.stringify({ error: 'CPF/CNPJ não encontrado. Verifique os dados cadastrados e tente novamente.' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    if (profiles.length > 1) {
      return new Response(JSON.stringify({ error: 'Mais de um cadastro encontrado para este CPF/CNPJ. Entre em contato com a imobiliária.' }), {
        status: 409,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const profile = profiles[0]

    // Gera magic link sem enviar e-mail; retorna token_hash para o front
    // O front usa verifyOtp({ token_hash, type: 'magiclink' }) e entra direto.
    const { data: linkData, error: linkError } = await supabaseAdmin.auth.admin.generateLink({
      type: 'magiclink',
      email: profile.email ?? '',
    })

    if (linkError || !linkData?.properties?.hashed_token) {
      console.error('generateLink error', linkError)
      return new Response(JSON.stringify({ error: 'Erro ao autenticar. Tente novamente.' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    return new Response(
      JSON.stringify({
        token_hash: linkData.properties.hashed_token,
      }),
      {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    )
  } catch (err) {
    console.error('Error in cliente-login-request:', err)
    return new Response(JSON.stringify({ error: 'Erro interno do servidor' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})