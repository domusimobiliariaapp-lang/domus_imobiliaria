import { useCallback, useState } from 'react'
import { supabase } from '@/integrations/supabase/client'
import { useToast } from '@/components/ui/toast'

export interface UploadResult {
  url: string
  path: string
}

async function invokeR2Json(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke('domus-r2-upload', { body })
  if (error) {
    let message = error.message
    if (error.context instanceof Response) {
      const details = await error.context.json().catch(() => null)
      message = details?.error || message
    }
    throw new Error(message)
  }
  if (data?.error) throw new Error(data.error)
  return data
}

async function invokeR2Upload(file: File, folder: string) {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session?.access_token) throw new Error('Sessão inválida. Entre novamente.')
  const form = new FormData()
  form.append('file', file)
  form.append('folder', folder)
  const fnUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/domus-r2-upload`
  const response = await fetch(fnUrl, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${session.access_token}`,
      'apikey': import.meta.env.VITE_SUPABASE_ANON_KEY,
    },
    body: form,
  })
  const data = await response.json().catch(() => null)
  if (!response.ok) throw new Error(data?.error || `Erro na edge function (HTTP ${response.status}).`)
  if (data?.error) throw new Error(data.error)
  return data as { key: string; publicUrl: string }
}

export function useR2Upload() {
  const { addToast } = useToast()
  const [pending, setPending] = useState(0)

  const uploadFile = useCallback(async (file: File, folder = 'documents'): Promise<UploadResult> => {
    setPending(count => count + 1)
    try {
      const fallbackTypes: Record<string, string> = {
        pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png',
        webp: 'image/webp', mp4: 'video/mp4', mov: 'video/quicktime',
        doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      }
      const ext = file.name.split('.').pop()?.toLowerCase() || ''
      const fileType = file.type || fallbackTypes[ext] || 'application/octet-stream'
      const typedFile = fileType !== file.type ? new File([file], file.name, { type: fileType }) : file
      const result = await invokeR2Upload(typedFile, folder)
      if (!result?.key || !result?.publicUrl) throw new Error('Resposta inválida da função de upload R2.')
      addToast('Arquivo enviado com sucesso!', 'success')
      return { url: result.publicUrl, path: result.key }
    } finally {
      setPending(count => count - 1)
    }
  }, [addToast])

  const deleteFile = useCallback(async (path: string): Promise<void> => {
    await invokeR2Json({ action: 'delete', key: path })
  }, [])

  const uploadImages = useCallback(async (files: File[]): Promise<string[]> => {
    const results = await Promise.all(files.map(file => uploadFile(file, 'images')))
    return results.map(result => result.url)
  }, [uploadFile])

  return { uploadFile, uploadImages, deleteFile, uploading: pending > 0 }
}
