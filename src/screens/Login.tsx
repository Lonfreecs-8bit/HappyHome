import { useState } from 'react'
import { GoogleLogo } from '@phosphor-icons/react'
import { signInWithGoogle, startDemo } from '../lib/session'
import { AuthLayout, BrandMark } from '../components/Brand'
import { Button } from '../components/ui'

export default function Login() {
  const [busy, setBusy] = useState(false)
  return (
    <AuthLayout>
      <div className="flex flex-col gap-4">
        <BrandMark size={64} />
        <h1 className="m-0 text-[34px] font-bold leading-[1.08] tracking-[-0.02em]">
          Le frigo, les placards
          <br />
          et les courses, à deux.
        </h1>
        <p className="m-0 text-[15px] text-muted">Scanne ce que tu ranges, coche ce que tu finis. La liste de courses se fait toute seule.</p>
      </div>
      <div className="flex flex-col gap-3">
        <Button
          variant="accent"
          size="lg"
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            try {
              await signInWithGoogle()
            } finally {
              setTimeout(() => setBusy(false), 4000)
            }
          }}
        >
          <GoogleLogo size={20} weight="bold" /> Continuer avec Google
        </Button>
        <Button variant="ghost" onClick={() => void startDemo()}>
          Essayer d'abord en mode démo
        </Button>
      </div>
    </AuthLayout>
  )
}
