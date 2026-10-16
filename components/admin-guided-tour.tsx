'use client'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowRight, X } from 'lucide-react'
import { Button } from './carbone/ui'

export type TourStep = { title: string; text: string; selector: string; action?: { label: string; run: () => void } }
type Bounds = { top: number; left: number; width: number; height: number }
const focusable = 'a[href],button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex="0"]'
export function GuidedTour({ steps, onClose, host, label }: { steps: TourStep[]; onClose: () => void; host: HTMLElement; label: string }) {
  const [index, setIndex] = useState(0)
  const [bounds, setBounds] = useState<Bounds | null>(null)
  const [size, setSize] = useState({ width: 390, height: 800, cardHeight: 300 })
  const card = useRef<HTMLDivElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const target = useRef<HTMLElement | null>(null)
  const close = useRef(onClose)
  close.current = onClose
  const step = steps[index]
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    return () => { if (previous?.isConnected) previous.focus({ preventScroll: true }) }
  }, [])
  useEffect(() => {
    let frame = 0, revealed: HTMLElement | null = null
    function measure() {
      if (host.matches('.cb-app') && host.querySelector('dialog[open]')) { close.current(); return }
      const candidates = step.selector.split(',').flatMap(selector => [...host.querySelectorAll<HTMLElement>(selector.trim())])
      const element = candidates.find(node => { const rect = node.getBoundingClientRect(); return rect.width > 0 && rect.height > 0 && getComputedStyle(node).visibility !== 'hidden' }) ?? null
      target.current = element
      if (element && revealed !== element) { revealed = element; element.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' }) }
      const width = document.documentElement.clientWidth, height = window.visualViewport?.height ?? window.innerHeight
      const offset = window.visualViewport?.offsetTop ?? 0
      const rect = element?.getBoundingClientRect()
      setBounds(rect ? { top: Math.max(offset, rect.top - 5), left: Math.max(0, rect.left - 5), width: Math.min(width, rect.right + 5) - Math.max(0, rect.left - 5), height: Math.max(0, Math.min(offset + height, rect.bottom + 5) - Math.max(offset, rect.top - 5)) } : null)
      setSize({ width, height: height + offset, cardHeight: card.current?.getBoundingClientRect().height ?? 300 })
    }
    function schedule() { cancelAnimationFrame(frame); frame = requestAnimationFrame(measure) }
    const observer = new MutationObserver(schedule)
    observer.observe(host, { childList: true, subtree: true })
    const resize = new ResizeObserver(schedule)
    resize.observe(host)
    if (card.current) resize.observe(card.current)
    window.addEventListener('resize', schedule)
    window.addEventListener('scroll', schedule, true)
    window.visualViewport?.addEventListener('resize', schedule)
    schedule(); title.current?.focus({ preventScroll: true })
    return () => { cancelAnimationFrame(frame); observer.disconnect(); resize.disconnect(); window.removeEventListener('resize', schedule); window.removeEventListener('scroll', schedule, true); window.visualViewport?.removeEventListener('resize', schedule) }
  }, [host, step])
  useEffect(() => {
    function key(event: KeyboardEvent) {
      if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); close.current() }
      if (event.key !== 'Tab') return
      const nodes = [...(target.current?.matches(focusable) ? [target.current] : target.current?.querySelectorAll<HTMLElement>(focusable) ?? []), ...(card.current?.querySelectorAll<HTMLElement>(focusable) ?? [])].filter(node => node.getBoundingClientRect().width > 0)
      if (!nodes.length) return
      const current = nodes.indexOf(document.activeElement as HTMLElement)
      const next = current === -1 ? (event.shiftKey ? nodes.length - 1 : 0) : (current + (event.shiftKey ? -1 : 1) + nodes.length) % nodes.length
      event.preventDefault(); nodes[next].focus()
    }
    document.addEventListener('keydown', key, true)
    return () => document.removeEventListener('keydown', key, true)
  }, [])
  const width = Math.min(360, size.width - 24)
  const viewportTop = (window.visualViewport?.offsetTop ?? 0) + 12
  const below = bounds ? bounds.top + bounds.height + 14 : 100
  const above = bounds ? bounds.top - size.cardHeight - 14 : 12
  const belowSpace = size.height - 12 - below
  const aboveSpace = bounds ? bounds.top - 14 - viewportTop : size.height - 24
  const placeBelow = belowSpace >= size.cardHeight || (aboveSpace < size.cardHeight && belowSpace >= aboveSpace)
  const maxHeight = Math.max(120, Math.min(size.height - viewportTop - 12, placeBelow ? belowSpace : aboveSpace))
  const top = Math.max(viewportTop, Math.min(placeBelow ? below : above, size.height - Math.min(size.cardHeight, maxHeight) - 12))
  const left = Math.max(12, Math.min(bounds?.left ?? (size.width - width) / 2, size.width - width - 12))
  const hole = bounds && bounds.height > 0 ? bounds : { top: 0, left: 0, width: 0, height: 0 }
  return createPortal(<div className="btm-guided-layer">
    <div className="btm-tour-shade" style={{ top: 0, left: 0, width: '100%', height: hole.top }}/>
    <div className="btm-tour-shade" style={{ top: hole.top + hole.height, left: 0, width: '100%', bottom: 0 }}/>
    <div className="btm-tour-shade" style={{ top: hole.top, left: 0, width: hole.left, height: hole.height }}/>
    <div className="btm-tour-shade" style={{ top: hole.top, left: hole.left + hole.width, right: 0, height: hole.height }}/>
    {bounds && <div className="btm-tour-spotlight" aria-hidden="true" style={bounds}/>}
    <div ref={card} className="btm-tour-bubble" role="region" aria-label={label} style={{ top, left, width, maxHeight }}>
      <span className="btm-tour-arrow" aria-hidden="true" data-direction={bounds && top > bounds.top ? 'up' : 'down'}/>
      <div className="btm-tour-bubble-head"><span aria-live="polite">Étape {index + 1} sur {steps.length}</span><Button variant="ghost" aria-label="Fermer la visite guidée" onClick={onClose}><X size={18}/></Button></div>
      <h3 ref={title} tabIndex={-1}>{step.title}</h3><p>{step.text}</p>
      {!bounds && <p className="btm-tour-note">Cette zone n’est pas affichée pour le moment. Vous pouvez continuer la visite.</p>}
      {step.action && <Button variant="secondary" onClick={step.action.run}>{step.action.label}</Button>}
      <div className="btm-tour-actions"><Button variant="ghost" onClick={onClose}>Passer</Button><Button variant="secondary" disabled={index === 0} onClick={() => setIndex(index - 1)}>Précédent</Button><Button variant="primary" onClick={() => index === steps.length - 1 ? onClose() : setIndex(index + 1)}>{index === steps.length - 1 ? 'Terminer' : 'Suivant'}<ArrowRight size={15}/></Button></div>
    </div>
  </div>, host)
}
