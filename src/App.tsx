import { useState, type CSSProperties } from 'react'
import { PortalProvider } from './portal/PortalProvider'
import { usePortal } from './portal/usePortal'
import { ACCENT, ACCENT_DARK } from './portal/data'
import Login from './components/Login'
import Sidebar from './components/Sidebar'
import Topbar from './components/Topbar'
import RequestModal from './components/RequestModal'
import WriteOffModal from './components/WriteOffModal'
import Toast from './components/Toast'
import Dashboard from './components/screens/Dashboard'
import Catalog from './components/screens/Catalog'
import Categories from './components/screens/Categories'
import ItemDetail from './components/screens/ItemDetail'
import Locations from './components/screens/Locations'
import Flow from './components/screens/Flow'
import Audit from './components/screens/Audit'
import Reports from './components/screens/Reports'
import System from './components/screens/System'

function Content() {
  const { state } = usePortal()
  switch (state.screen) {
    case 'dashboard':
      return <Dashboard />
    case 'catalog':
      return <Catalog />
    case 'categories':
      return <Categories />
    case 'item':
      return <ItemDetail />
    case 'locations':
      return <Locations />
    case 'inbound':
      return <Flow flowKey="inbound" />
    case 'outbound':
      return <Flow flowKey="outbound" />
    case 'transfers':
      return <Flow flowKey="transfers" />
    case 'audit':
      return <Audit />
    case 'reports':
      return <Reports />
    case 'system':
      return <System />
    default:
      return null
  }
}

function Root() {
  const { state, ar, mobile } = usePortal()
  const isLogin = state.screen === 'login'
  const [navOpen, setNavOpen] = useState(false)

  const rootStyle: CSSProperties = {
    ['--accent' as string]: ACCENT,
    ['--accent-dark' as string]: ACCENT_DARK,
    fontFamily: "'IBM Plex Sans', 'IBM Plex Sans Arabic', sans-serif",
    height: '100vh',
    display: 'flex',
    flexDirection: 'column',
    background: '#EEF3F6',
    color: '#112A38',
    overflow: 'hidden',
  }

  return (
    <div dir={ar ? 'rtl' : 'ltr'} style={rootStyle}>
      {isLogin ? (
        <Login />
      ) : (
        // keyed on the company so switching remounts every screen and refetches its data
        <div key={state.session?.companyId ?? 'none'} style={{ display: 'flex', flex: 1, minHeight: 0 }}>
          <Sidebar mobile={mobile} open={navOpen} onClose={() => setNavOpen(false)} />
          {mobile && navOpen && (
            <div
              onClick={() => setNavOpen(false)}
              style={{ position: 'fixed', inset: 0, background: 'rgba(11,42,59,0.45)', zIndex: 290 }}
            />
          )}
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
            <Topbar mobile={mobile} onMenu={() => setNavOpen(true)} />
            <main style={{ flex: 1, overflow: 'auto', padding: mobile ? '18px 16px' : '28px 32px' }}>
              <Content />
            </main>
          </div>
        </div>
      )}
      {!isLogin && <RequestModal />}
      {!isLogin && <WriteOffModal />}
      <Toast />
    </div>
  )
}

export default function App() {
  return (
    <PortalProvider defaultLang="en">
      <Root />
    </PortalProvider>
  )
}
