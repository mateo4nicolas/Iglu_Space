import { Outlet } from 'react-router-dom'
import Sidebar from './Sidebar'
import styles from './AppLayout.module.css'
import { UnreadChatsProvider } from '../../hooks/useUnreadChats'

export default function AppLayout() {
  return (
    <UnreadChatsProvider>
      <div className={styles.layout}>
        <Sidebar />
        <main className={styles.main}>
          <Outlet />
        </main>
      </div>
    </UnreadChatsProvider>
  )
}
