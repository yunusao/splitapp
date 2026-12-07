import { useState } from 'react'
import { IMAGE_BASES, imageUrl } from '../lib/library'

/** A library photo. Falls back to a second host if the first fails, then hides itself. */
export default function ExImage({ path, alt, className }: { path: string; alt: string; className?: string }) {
  const [base, setBase] = useState(0)
  if (base >= IMAGE_BASES.length) return null
  return (
    <img src={imageUrl(path, base)} alt={alt} className={className} loading="lazy" decoding="async"
      onError={() => setBase(b => b + 1)} />
  )
}
