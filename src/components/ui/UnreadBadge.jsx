import { useUnreadCount } from '../../hooks/useUnreadChats'

// Globito verde tipo WhatsApp en la esquina superior derecha de la tarea.
// El contenedor padre debe tener position: relative.
export default function UnreadBadge({ taskId }) {
  const count = useUnreadCount(taskId)
  if (!count) return null
  return (
    <span
      title={`${count} mensaje${count === 1 ? '' : 's'} sin leer`}
      style={{
        position: 'absolute',
        top: -6,
        right: -6,
        zIndex: 3,
        minWidth: 22,
        height: 22,
        padding: '0 6px',
        borderRadius: 999,
        background: '#25D366',
        color: '#fff',
        fontSize: 12,
        fontWeight: 700,
        lineHeight: '22px',
        textAlign: 'center',
        boxShadow: '0 0 0 2px var(--bg-card, #fff), 0 2px 6px rgba(0,0,0,0.25)',
        pointerEvents: 'none',
        fontFamily: 'var(--font, inherit)',
      }}
    >
      {count > 99 ? '99+' : count}
    </span>
  )
}
