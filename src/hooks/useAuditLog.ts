import { useCallback } from 'react'
import { supabase } from '@/integrations/supabase/client'
import { useAuth } from '@/hooks/useAuth'

export function useAuditLog() {
  const { user } = useAuth()

  const log = useCallback(
    async (
      action: string,
      target_type?: string,
      target_id?: string,
      details?: Record<string, unknown>,
    ) => {
      try {
        await supabase.from('admin_audit_log').insert({
          actor_id: user?.id ?? null,
          action,
          target_type: target_type ?? null,
          target_id: target_id ?? null,
          details: details ?? null,
        })
      } catch {
        // Audit failures are silent — never block the main operation
      }
    },
    [user?.id],
  )

  return { log }
}
