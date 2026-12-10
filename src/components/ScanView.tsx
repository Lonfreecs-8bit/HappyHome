import { useEffect, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { Flashlight, Keyboard, X } from '@phosphor-icons/react'
import { BarcodeDetector as Ponyfill, prepareZXingModule } from 'barcode-detector/ponyfill'
import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url'
import { getUi, openAdd, setUi, useUi } from '../lib/ui-store'
import { lookupBarcode } from '../lib/off'
import { findProduct } from '../lib/actions'
import { cx } from './ui'

// Le moteur de lecture est servi par l'app elle-même : le scan marche aussi hors-ligne.
prepareZXingModule({
  overrides: {
    locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasmUrl : prefix + path),
  },
})

const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'] as const

type Detector = { detect: (src: HTMLVideoElement) => Promise<{ rawValue: string }[]> }

function makeDetector(): Detector {
  const Native = (globalThis as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector
  if (Native) {
    try {
      return new Native({ formats: [...FORMATS] })
    } catch {
      /* on retombe sur le polyfill */
    }
  }
  return new Ponyfill({ formats: [...FORMATS] }) as unknown as Detector
}

export default function ScanView() {
  const { burst } = useUi()
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const [status, setStatus] = useState<'starting' | 'scanning' | 'found' | 'error'>('starting')
  const [error, setError] = useState('')
  const [torch, setTorch] = useState(false)
  const [torchOk, setTorchOk] = useState(false)
  const [manual, setManual] = useState(false)
  const [code, setCode] = useState('')

  const close = () => setUi({ scanOpen: false })

  const handleCode = async (raw: string) => {
    const barcode = raw.trim()
    if (!barcode) return
    setStatus('found')
    navigator.vibrate?.(30)
    const backToScan = getUi().burst
    const known = await findProduct({ barcode })
    if (known) {
      openAdd({ productId: known.id, barcode, scanned: true, backToScan })
      return
    }
    const off = await lookupBarcode(barcode)
    if (off === null) {
      openAdd({ barcode, scanned: true, pendingLookup: true, backToScan })
    } else {
      openAdd({
        barcode,
        scanned: true,
        backToScan,
        name: off.found ? off.name : '',
        brand: off.brand,
        category: off.found ? off.category : undefined,
        image_url: off.image_url,
      })
    }
  }

  useEffect(() => {
    let stop = false
    let timer: ReturnType<typeof setTimeout>
    const detector = makeDetector()

    const start = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        })
        if (stop) {
          stream.getTracks().forEach((t) => t.stop())
          return
        }
        streamRef.current = stream
        const track = stream.getVideoTracks()[0]
        const caps = (track.getCapabilities?.() ?? {}) as { torch?: boolean }
        setTorchOk(Boolean(caps.torch))
        const v = videoRef.current!
        v.srcObject = stream
        await v.play()
        setStatus('scanning')
        const loop = async () => {
          if (stop) return
          try {
            if (v.readyState >= 2) {
              const found = await detector.detect(v)
              if (found[0]?.rawValue && !stop) {
                stop = true
                await handleCode(found[0].rawValue)
                return
              }
            }
          } catch {
            /* image illisible : on continue */
          }
          timer = setTimeout(loop, 180)
        }
        void loop()
      } catch (e) {
        setStatus('error')
        setError(
          (e as Error).name === 'NotAllowedError'
            ? "L'accès à la caméra est refusé. Autorise-le dans les réglages de Safari, ou tape le code."
            : "Impossible d'ouvrir la caméra. Tape le code à la place.",
        )
        setManual(true)
      }
    }
    void start()
    return () => {
      stop = true
      clearTimeout(timer)
      streamRef.current?.getTracks().forEach((t) => t.stop())
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0]
    if (!track) return
    try {
      await track.applyConstraints({ advanced: [{ torch: !torch } as MediaTrackConstraintSet] })
      setTorch(!torch)
    } catch {
      setTorchOk(false)
    }
  }

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label="Scanner un code-barres"
      className="fixed inset-0 z-50 flex flex-col bg-black"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.2 }}
    >
      <video ref={videoRef} playsInline muted className="absolute inset-0 h-full w-full object-cover" />
      <div className="absolute inset-0 bg-black/35" aria-hidden="true" />

      <div className="relative flex items-center justify-between px-5" style={{ paddingTop: 'calc(16px + env(safe-area-inset-top))' }}>
        <button onClick={close} aria-label="Fermer le scanner" className="press glass-bar flex h-11 w-11 items-center justify-center rounded-full">
          <X size={20} />
        </button>
        <button
          onClick={() => setUi({ burst: !burst })}
          aria-pressed={burst}
          className={cx('press glass-bar min-h-[44px] rounded-full px-4 text-[14px] font-semibold', burst && 'text-accent')}
        >
          {burst ? 'Rafale activée' : 'Mode rafale'}
        </button>
        {torchOk ? (
          <button onClick={toggleTorch} aria-label="Lampe" aria-pressed={torch} className={cx('press glass-bar flex h-11 w-11 items-center justify-center rounded-full', torch && 'text-accent')}>
            <Flashlight size={20} />
          </button>
        ) : (
          <span className="w-11" />
        )}
      </div>

      <div className="relative flex flex-1 items-center justify-center">
        <motion.div
          aria-hidden="true"
          className="rounded-[28px] border-2"
          animate={
            status === 'found'
              ? { width: 220, height: 110, borderColor: 'var(--accent)', boxShadow: '0 0 40px var(--accent-soft)' }
              : { width: 280, height: 160, borderColor: 'rgba(255,255,255,0.85)', boxShadow: '0 0 0 rgba(0,0,0,0)' }
          }
          transition={{ type: 'spring', stiffness: 300, damping: 26 }}
        />
      </div>

      <div className="relative flex flex-col items-center gap-3 px-5" style={{ paddingBottom: 'calc(28px + env(safe-area-inset-bottom))' }}>
        <p className="m-0 text-center text-[15px] text-white/90" aria-live="polite">
          {status === 'starting' && 'Ouverture de la caméra…'}
          {status === 'scanning' && 'Vise le code-barres'}
          {status === 'found' && 'Trouvé'}
          {status === 'error' && error}
        </p>
        {manual ? (
          <form
            className="flex w-full max-w-[420px] gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              void handleCode(code)
            }}
          >
            <input className="field glass-bar" inputMode="numeric" placeholder="Code-barres" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} aria-label="Code-barres" autoFocus />
            <button type="submit" className="press min-h-[48px] rounded-[14px] bg-accent px-5 font-semibold text-accent-ink">
              OK
            </button>
          </form>
        ) : (
          <button onClick={() => setManual(true)} className="press glass-bar inline-flex min-h-[44px] items-center gap-2 rounded-full px-4 text-[14px]">
            <Keyboard size={18} /> Taper le code
          </button>
        )}
        <button onClick={() => openAdd({})} className="press min-h-[44px] px-3 text-[14px] text-white/80 underline-offset-4">
          Pas de code-barres ? Ajouter à la main
        </button>
      </div>
    </motion.div>
  )
}
