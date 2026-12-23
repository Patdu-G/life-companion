import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import '@fontsource-variable/manrope'
import './index.css'
import { App } from './App'
import { ToastProvider } from './components/Toast'
import { AccountProvider } from './lib/account'
import { keepOnDevice } from './lib/install'
import { SyncProvider } from './lib/SyncProvider'
import { PreferencesProvider } from './lib/preferences'

keepOnDevice()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PreferencesProvider>
      <AccountProvider>
        <SyncProvider>
          <BrowserRouter>
            <ToastProvider>
              <App />
            </ToastProvider>
          </BrowserRouter>
        </SyncProvider>
      </AccountProvider>
    </PreferencesProvider>
  </StrictMode>,
)
