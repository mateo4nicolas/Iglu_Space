import { supabase } from '../lib/supabase'

export const CHAT_READ_EVENT = 'iglu:chat-read'

// Marca el chat de una tarea como leído para el usuario actual.
// El servidor ignora la llamada si quien la hace es Admin (is_super_admin).
export async function markTaskChatRead(taskId) {
  if (!taskId) return
  const { error } = await supabase.rpc('mark_task_chat_read', { p_task_id: taskId })
  if (!error) window.dispatchEvent(new CustomEvent(CHAT_READ_EVENT, { detail: { taskId } }))
}
