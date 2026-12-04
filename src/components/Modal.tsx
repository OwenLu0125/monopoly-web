import { useLayoutEffect, useRef } from 'react'
import type { MouseEvent, ReactNode } from 'react'

export function Modal({ titleId, className = '', onClose, children }: {
  titleId: string
  className?: string
  onClose?: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])

  function closeFromBackdrop(event: MouseEvent<HTMLDialogElement>) {
    if (event.target !== event.currentTarget) return
    const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect()
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) onClose?.()
  }

  return <dialog ref={ref} className={`modal ${className}`} aria-labelledby={titleId}
    onClick={closeFromBackdrop} onCancel={(event) => { event.preventDefault(); onClose?.() }}>
    {children}
  </dialog>
}
