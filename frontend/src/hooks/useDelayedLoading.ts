import { useState, useEffect } from 'react'

/**
 * Returns true only if `isLoading` has been true for longer than `delayMs`.
 * Fast responses (<150ms by default) never flip the flag, so no spinner flash.
 */
export function useDelayedLoading(isLoading: boolean, delayMs = 150): boolean {
  const [show, setShow] = useState(false)

  useEffect(() => {
    if (!isLoading) { setShow(false); return }
    const id = setTimeout(() => setShow(true), delayMs)
    return () => clearTimeout(id)
  }, [isLoading, delayMs])

  return show
}
