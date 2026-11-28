/**
 * AuthedImage — shows a complaint photo. The photo endpoint needs the Bearer token, so
 * the image is fetched as a Blob and shown through an object URL (revoked on change
 * and unmount).
 */
import { useEffect, useState } from 'react'
import { getComplaintPhoto } from '../../api/complaints'

interface AuthedImageProps {
  src: string
  alt: string
  className?: string
}

export default function AuthedImage({ src, alt, className = '' }: AuthedImageProps) {
  const [result, setResult] = useState<{ src: string; url?: string; failed?: boolean } | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    let objectUrl: string | null = null
    getComplaintPhoto(src, controller.signal).then(
      (blob) => {
        if (controller.signal.aborted) return
        objectUrl = URL.createObjectURL(blob)
        setResult({ src, url: objectUrl })
      },
      () => {
        if (!controller.signal.aborted) setResult({ src, failed: true })
      },
    )
    return () => {
      controller.abort()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [src])

  const current = result?.src === src ? result : null
  if (current?.url) return <img src={current.url} alt={alt} className={`object-cover ${className}`} />
  return (
    <div
      role="img"
      aria-label={current?.failed ? `${alt} (could not load)` : `${alt} (loading)`}
      className={`flex items-center justify-center bg-surface/40 text-[0.65rem] text-ink-muted ${current ? '' : 'animate-pulse'} ${className}`}
    >
      {current?.failed ? 'No photo' : ''}
    </div>
  )
}
