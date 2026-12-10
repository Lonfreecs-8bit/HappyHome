import { useEffect } from 'react'
import { toast } from 'sonner'
import { useRegisterSW } from 'virtual:pwa-register/react'

/** Propose la nouvelle version sans jamais recharger de force. */
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, reg) {
      if (reg) setInterval(() => void reg.update(), 60 * 60 * 1000)
    },
  })
  useEffect(() => {
    if (!needRefresh) return
    toast('Nouvelle version disponible', {
      duration: Infinity,
      action: { label: 'Recharger', onClick: () => void updateServiceWorker(true) },
    })
  }, [needRefresh, updateServiceWorker])
  return null
}
