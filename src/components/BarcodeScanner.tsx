import { useEffect, useRef, useState } from 'react'
import { Icon } from './Icon'

interface Props {
  onResult: (isbn: string) => void
  onClose: () => void
}

const isIsbn = (code: string) => /^97[89]\d{10}$/.test(code)

export function BarcodeScanner({ onResult, onClose }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [error, setError] = useState<string | null>(null)
  const done = useRef(false)

  useEffect(() => {
    let stop = () => {}
    let cancelled = false

    const finish = (code: string) => {
      if (done.current || !isIsbn(code)) return
      done.current = true
      navigator.vibrate?.(60)
      stop()
      onResult(code)
    }

    async function start() {
      const video = videoRef.current
      if (!video) return
      if (!navigator.mediaDevices?.getUserMedia) {
        setError('Este navegador não permite usar a câmera. Digite o ISBN na busca.')
        return
      }
      try {
        const { BrowserMultiFormatReader } = await import('@zxing/browser')
        if (cancelled) return
        const reader = new BrowserMultiFormatReader()
        const controls = await reader.decodeFromConstraints(
          { video: { facingMode: { ideal: 'environment' } } },
          video,
          (result) => { if (result) finish(result.getText()) },
        )
        stop = () => controls.stop()
        if (cancelled) stop()
      } catch (e) {
        const name = e && typeof e === 'object' && 'name' in e ? String((e as { name: string }).name) : ''
        setError(name === 'NotAllowedError'
          ? 'Sem permissão para usar a câmera. Libere o acesso nas configurações do navegador.'
          : 'Não foi possível abrir a câmera. Digite o ISBN na busca.')
      }
    }
    start()
    return () => {
      cancelled = true
      stop()
    }
  }, [onResult])

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black text-white" role="dialog" aria-label="Ler código de barras">
      <div className="safe-top flex items-center justify-between px-4 pb-3">
        <p className="font-semibold">Aponte para o código de barras</p>
        <button type="button" onClick={onClose} aria-label="Fechar" className="grid h-11 w-11 place-items-center rounded-2xl bg-white/15">
          <Icon name="x" />
        </button>
      </div>
      <div className="relative flex-1 overflow-hidden">
        <video ref={videoRef} className="absolute inset-0 h-full w-full object-cover" playsInline muted />
        <div className="absolute inset-x-8 top-1/2 h-32 -translate-y-1/2 rounded-2xl border-2 border-white/80 shadow-[0_0_0_9999px_rgba(0,0,0,.45)]" />
        {error && <p className="absolute inset-x-6 bottom-10 rounded-2xl bg-black/80 p-4 text-center text-sm">{error}</p>}
      </div>
      <p className="safe-bottom px-6 pt-3 text-center text-sm text-white/75">Funciona com o código que começa com 978 ou 979, no verso do livro.</p>
    </div>
  )
}
