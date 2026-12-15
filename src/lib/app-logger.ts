import { supabase } from './supabase'

// Toda ação de interface deve passar por este ponto de registro.
export type AppLog = {
  screen: string
  action: string
  button?: string
  technicalError?: string
  bffRequest?: unknown
  bffAction?: string
  bffResponse?: unknown
  bffStatus?: number
  success?: boolean
  durationMs?: number
  metadata?: Record<string, unknown>
  requestId?: string
}

export function logAppEvent(log: AppLog) {
  if (!supabase) return

  void supabase.rpc('record_app_log', {
    p_screen: log.screen,
    p_action: log.action,
    p_button: log.button ?? null,
    p_technical_error: log.technicalError ?? null,
    p_bff_request: log.bffRequest ?? null,
    p_bff_action: log.bffAction ?? null,
    p_bff_response: log.bffResponse ?? null,
    p_bff_status: log.bffStatus ?? null,
    p_success: log.success ?? null,
    p_duration_ms: log.durationMs ?? null,
    p_metadata: log.metadata ?? {},
    p_request_id: log.requestId ?? undefined,
  }).then(({ error }) => {
    if (error) console.warn('Não foi possível registrar o evento técnico.', error.message)
  })
}
