import { createClient } from 'npm:@supabase/supabase-js@2.116.0'
import { AwsClient } from 'npm:aws4fetch@1.0.20'

const corsHeaders = {
  'Access-Control-Allow-Origin': import.meta.env.VITE_APP_URL ?? 'http://localhost:5173',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
})

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Método não permitido' }, 405)
  try {
    const authorization = req.headers.get('Authorization') || ''
    const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false },
    })
    const { data: { user }, error: authError } = await supabase.auth.getUser(authorization.replace(/^Bearer\s+/i, ''))
    if (authError || !user) return json({ error: 'Sessão inválida. Entre novamente.' }, 401)
    const { data: internal, error: roleError } = await supabase.rpc('is_internal_team')
    if (roleError || internal !== true) return json({ error: 'Apenas a equipe interna pode gerenciar arquivos.' }, 403)

    // Recorte por organização. is_internal_team() sozinho deixaria um corretor
    // da org A ler e apagar os arquivos da org B, já que os objetos ficam no
    // mesmo bucket.
    const { data: orgId, error: orgError } = await supabase.rpc('current_org_id')
    if (orgError) return json({ error: 'Falha ao verificar a organização.' }, 500)
    if (!orgId) return json({ error: 'Sua conta não está vinculada a uma imobiliária.' }, 403)
    const orgPrefix = `orgs/${orgId}/`

    const names = ['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET_NAME', 'R2_PUBLIC_URL']
    const missing = names.filter(name => !Deno.env.get(name))
    if (missing.length) return json({ error: `Configure os secrets da função: ${missing.join(', ')}` }, 503)
    const publicBase = new URL(Deno.env.get('R2_PUBLIC_URL')!)
    if (publicBase.protocol !== 'https:') return json({ error: 'R2_PUBLIC_URL deve usar HTTPS.' }, 503)
    const aws = new AwsClient({
      accessKeyId: Deno.env.get('R2_ACCESS_KEY_ID')!,
      secretAccessKey: Deno.env.get('R2_SECRET_ACCESS_KEY')!,
      region: 'auto', service: 's3',
    })
    const endpoint = `https://${Deno.env.get('R2_ACCOUNT_ID')}.r2.cloudflarestorage.com/${Deno.env.get('R2_BUCKET_NAME')}`
    const contentType = req.headers.get('content-type') || ''

    // ── Upload server-side via FormData (elimina CORS browser→R2) ──────────
    if (contentType.includes('multipart/form-data')) {
      let formData: FormData
      try { formData = await req.formData() } catch { return json({ error: 'FormData inválido.' }, 400) }
      const fileField = formData.get('file')
      if (!(fileField instanceof File)) return json({ error: 'Campo "file" ausente ou inválido.' }, 400)
      const folder = (formData.get('folder') as string) || 'documents'
      if (!['images', 'videos', 'documents'].includes(folder)) return json({ error: 'Pasta inválida.' }, 400)
      const fileType = fileField.type || 'application/octet-stream'
      const types: Record<string, string[]> = {
        images: ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif', 'image/heic', 'image/heif'],
        videos: ['video/mp4', 'video/quicktime', 'video/webm', 'video/x-msvideo'],
        documents: ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'image/jpeg', 'image/png'],
      }
      if (!types[folder]?.includes(fileType)) return json({ error: 'Tipo de arquivo não permitido para esta pasta.' }, 400)
      const limit = (folder === 'videos' ? 50 : 10) * 1024 * 1024
      if (fileField.size <= 0 || fileField.size > limit) return json({ error: `O arquivo deve ter entre 1 byte e ${limit / 1024 / 1024} MB.` }, 400)
      const key = `${orgPrefix}${folder}/${crypto.randomUUID()}-${fileField.name.replace(/[^a-zA-Z0-9.-]/g, '_')}`
      const buffer = await fileField.arrayBuffer()
      const r2res = await aws.fetch(`${endpoint}/${key}`, {
        method: 'PUT', headers: { 'Content-Type': fileType }, body: buffer,
      })
      if (!r2res.ok) return json({ error: `Falha no upload para o R2 (HTTP ${r2res.status}).` }, 502)
      return json({ key, publicUrl: `${publicBase.href.replace(/\/$/, '')}/${key}` })
    }

    // ── Operações JSON (delete) ─────────────────────────────────────────────
    let body
    try { body = await req.json() } catch { return json({ error: 'JSON inválido.' }, 400) }
    if (!body || typeof body !== 'object') return json({ error: 'Requisição inválida.' }, 400)
    if (body.action === 'delete') {
      const key = body.key
      if (typeof key !== 'string' || !key.startsWith(orgPrefix)) {
        return json({ error: 'Arquivo não pertence à sua imobiliária.' }, 403)
      }
      const rest = key.slice(orgPrefix.length)
      if (!/^(images|videos|documents)\/[a-zA-Z0-9._-]+$/.test(rest) || key.includes('..')) {
        return json({ error: 'Caminho de arquivo inválido.' }, 400)
      }
      const response = await aws.fetch(`${endpoint}/${key}`, { method: 'DELETE' })
      if (!response.ok) return json({ error: `Não foi possível excluir do R2 (HTTP ${response.status}).` }, 502)
      return json({ success: true })
    }
    return json({ error: 'Operação inválida.' }, 400)
  } catch (error) {
    console.error('Falha na integração R2:', error instanceof Error ? error.name : 'Erro desconhecido')
    return json({ error: 'Falha na integração R2. Verifique a configuração da função.' }, 500)
  }
})
