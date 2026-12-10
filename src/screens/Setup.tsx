import { useState } from 'react'
import { saveConfig } from '../lib/supabase'
import { startDemo } from '../lib/session'
import { AuthLayout, BrandMark } from '../components/Brand'
import { Button, Card } from '../components/ui'

/** Premier lancement sans configuration : relier l'app à Supabase, ou essayer la démo. */
export default function Setup() {
  const [url, setUrl] = useState('')
  const [key, setKey] = useState('')
  const valid = /^https:\/\/.+\.supabase\.co\/?$/.test(url.trim()) && key.trim().length > 20

  return (
    <AuthLayout>
      <div className="flex flex-col gap-4">
        <BrandMark />
        <h1 className="m-0 text-[30px] font-bold tracking-[-0.02em]">Relier HappyHome</h1>
        <p className="m-0 text-[15px] leading-relaxed text-muted">
          Colle l'adresse du projet et sa clé publique (« publishable », ou « anon » sur un ancien projet), trouvées dans Supabase, Project Settings, API Keys. À faire une fois par appareil, ou pour de bon via les variables GitHub.
        </p>
      </div>
      <Card className="flex flex-col gap-4 p-5">
        <label className="flex flex-col gap-2">
          <span className="text-[13px] text-muted">Project URL</span>
          <input className="field" placeholder="https://xxxx.supabase.co" value={url} onChange={(e) => setUrl(e.target.value)} autoCapitalize="off" autoCorrect="off" />
        </label>
        <label className="flex flex-col gap-2">
          <span className="text-[13px] text-muted">Clé publishable</span>
          <input className="field" placeholder="sb_publishable_…" value={key} onChange={(e) => setKey(e.target.value)} autoCapitalize="off" autoCorrect="off" />
        </label>
        <Button
          variant="accent"
          size="lg"
          disabled={!valid}
          onClick={() => {
            saveConfig({ url, key })
            window.location.reload()
          }}
        >
          Enregistrer
        </Button>
      </Card>
      <Button variant="ghost" onClick={() => void startDemo()}>
        Essayer sans compte, en mode démo
      </Button>
    </AuthLayout>
  )
}
