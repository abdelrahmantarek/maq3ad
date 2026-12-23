import { useEffect, useRef, useState } from 'react'
import { Note } from '../../../components/ui/States'
import { useText } from '../../../lib/prefs'
import { createDetector } from '../detector'

const EVERY = 200
/** A ticket still in front of the camera is not sent again within this time. */
const SAME_CODE_PAUSE = 4000

export function Scanner({ onCode }: { onCode: (code: string) => void }) {
  const { t } = useText()
  const video = useRef<HTMLVideoElement>(null)
  const report = useRef(onCode)
  const [denied, setDenied] = useState(false)
  useEffect(() => {
    report.current = onCode
  })

  useEffect(() => {
    let stream: MediaStream | null = null
    let timer: ReturnType<typeof setTimeout> | undefined
    let stopped = false
    let last = { code: '', at: 0 }

    async function run() {
      const [detector, camera] = await Promise.all([
        createDetector(),
        navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }),
      ])
      stream = camera
      const element = video.current
      if (stopped || !detector || !element) return stop()
      element.srcObject = camera
      await element.play()
      const look = async () => {
        if (stopped) return
        const found = await detector.detect(element).catch(() => [])
        const code = found[0]?.rawValue
        const now = performance.now()
        if (code && !stopped && (code !== last.code || now - last.at > SAME_CODE_PAUSE)) {
          last = { code, at: now }
          report.current(code)
        }
        timer = setTimeout(() => void look(), EVERY)
      }
      void look()
    }
    function stop() {
      stopped = true
      clearTimeout(timer)
      stream?.getTracks().forEach((track) => track.stop())
    }
    run().catch(() => {
      if (!stopped) setDenied(true)
      stop()
    })
    return stop
  }, [])

  if (denied) {
    return (
      <Note tone="warn" icon="camera">
        {t.gate.cameraDenied}
      </Note>
    )
  }
  return (
    <div className="relative aspect-4/3 overflow-hidden rounded-xl bg-black">
      <video ref={video} muted playsInline aria-label={t.gate.scan} className="size-full object-cover" />
      <span aria-hidden="true" className="absolute inset-[14%] rounded-2xl border-2 border-white/80" />
    </div>
  )
}
