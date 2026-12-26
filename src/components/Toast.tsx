import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

type ToastMessage = { text: string; undo?: () => unknown }

const ToastContext = createContext<(message: ToastMessage) => void>(() => {})
export const useToast = () => useContext(ToastContext)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<ToastMessage | null>(null)

  useEffect(() => {
    if (!message) return
    const timer = setTimeout(() => setMessage(null), message.undo ? 10_000 : 5_000)
    return () => clearTimeout(timer)
  }, [message])

  return (
    <ToastContext.Provider value={setMessage}>
      {children}
      <div role="status" className="message pointer-events-none fixed inset-x-0 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-20 px-4 lg:bottom-6 lg:left-60">
        {message && (
          <div className="pointer-events-auto mx-auto flex max-w-lg items-center gap-3 rounded-control bg-ink py-1.5 pl-4 pr-2 text-page shadow-lg">
            <span className="min-w-0 flex-1 py-2 text-row wrap-anywhere">{message.text}</span>
            {message.undo && (
              <button
                type="button"
                className="min-h-11 rounded-control px-3 text-row font-bold underline focus-visible:outline-page"
                onClick={() => {
                  message.undo?.()
                  setMessage(null)
                }}
              >
                Undo
              </button>
            )}
          </div>
        )}
      </div>
    </ToastContext.Provider>
  )
}
