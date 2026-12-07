import { createContext, createElement, useContext, useEffect, useState, useCallback, useRef } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { CHAT_READ_EVENT } from '../utils/chatReads'

// Contexto global con los mensajes sin leer de cada tarea:
// { [taskId]: número }. Se monta una sola vez en AppLayout.
const UnreadChatsContext = createContext({ counts: {}, clear: () => {} })

export function UnreadChatsProvider({ children }) {
  const { profile } = useAuth()
  const [counts, setCounts] = useState({})
  const channelId = useRef(`unread-chats-${Math.random().toString(36).slice(2)}`)

  const fetchCounts = useCallback(async () => {
    if (!profile?.id) { setCounts({}); return }
    const { data, error } = await supabase.rpc('get_my_unread_chat_counts')
    if (error) { console.warn('[chat no leídos]', error.message); return }
    const map = {}
    ;(data || []).forEach(r => { if (r.unread > 0) map[r.task_id] = r.unread })
    setCounts(map)
  }, [profile?.id])

  // Quita el globito al instante (antes de que responda el servidor)
  const clear = useCallback(taskId => {
    setCounts(prev => {
      if (!prev[taskId]) return prev
      const next = { ...prev }
      delete next[taskId]
      return next
    })
  }, [])

  useEffect(() => {
    fetchCounts()
    if (!profile?.id) return
    let timer
    const schedule = () => { clearTimeout(timer); timer = setTimeout(fetchCounts, 300) }

    const channel = supabase.channel(channelId.current)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'task_messages' }, payload => {
        const m = payload.new
        // +1 inmediato si lo escribió otra persona; luego se confirma con el servidor
        if (m?.task_id && m.user_id !== profile.id) {
          setCounts(prev => ({ ...prev, [m.task_id]: (prev[m.task_id] || 0) + 1 }))
        }
        schedule()
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'task_messages' }, schedule)
      .subscribe()

    const onRead = () => schedule()
    const onVisible = () => { if (document.visibilityState === 'visible') schedule() }
    window.addEventListener(CHAT_READ_EVENT, onRead)
    document.addEventListener('visibilitychange', onVisible)
    const poll = setInterval(fetchCounts, 30000) // respaldo si se cae el realtime

    return () => {
      clearTimeout(timer)
      clearInterval(poll)
      supabase.removeChannel(channel)
      window.removeEventListener(CHAT_READ_EVENT, onRead)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [profile?.id, fetchCounts])

  return createElement(UnreadChatsContext.Provider, { value: { counts, clear } }, children)
}

export function useUnreadChats() {
  return useContext(UnreadChatsContext)
}

export function useUnreadCount(taskId) {
  const { counts } = useContext(UnreadChatsContext)
  return taskId ? counts[taskId] || 0 : 0
}
