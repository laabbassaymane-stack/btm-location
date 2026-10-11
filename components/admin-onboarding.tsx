'use client'
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Compass, ArrowRight } from 'lucide-react'
import type { StaffUser } from '@/lib/admin-types'
import { adminLessons } from '@/lib/admin-onboarding'
import { Button, Modal } from './carbone/ui'

export function AdminOnboarding({ user, pathname, pages }: { user: StaffUser; pathname: string; pages: { href: string; label: string }[] }) {
  const lesson = adminLessons[pathname]
  const page = pages.find(item => item.href === pathname)
  const [open, setOpen] = useState(false)
  const [step, setStep] = useState(0)
  const [peek, setPeek] = useState(false)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const key = `btm:first-steps:v1:${user.id}:${user.source ?? 'backend'}:${user.role}:${pathname}`
  const available = Boolean(lesson && (page || pathname === '/gestion/sauvegardes' && user.role === 'owner' && user.source !== 'cms'))
  useEffect(() => {
    setStep(0); setPeek(false)
    let seen = false
    try { seen = localStorage.getItem(key) === 'seen' } catch { /* Optional storage. */ }
    setOpen(available && !seen)
  }, [key, available])
  useEffect(() => { if (open) titleRef.current?.focus() }, [open, step])
  useEffect(() => {
    if (!peek) return
    const selector = step === 0 ? '.cb-bottom-nav' : step === 1 ? '.cb-page-heading' : '.cb-page .cb-toolbar, .cb-page .cb-panel'
    const target = document.querySelector<HTMLElement>(step === 0 && window.innerWidth >= 1024 ? '.cb-sidebar nav' : selector)
    target?.classList.add('btm-tour-target')
    target?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
    return () => target?.classList.remove('btm-tour-target')
  }, [peek, step])
  if (!available || !lesson) return null
  const name = page?.label ?? 'Sauvegardes / exports'
  const next = pages.find(item => item.href === lesson.next)
  const steps = [
    { title: 'Bienvenue dans votre espace', text: `Vous êtes connecté comme ${user.role === 'owner' ? 'propriétaire' : 'réceptionniste'}. Les pages du menu correspondent à vos accès. Sur mobile, utilisez les raccourcis du bas et Plus pour les autres pages.` },
    { title: `Découvrir : ${name}`, text: lesson.purpose },
    { title: 'Votre première action', text: lesson.steps[0] },
    { title: 'Et ensuite ?', text: lesson.steps[1] },
  ]
  function finish() {
    try { localStorage.setItem(key, 'seen') } catch { /* Help remains usable. */ }
    setOpen(false); setPeek(false)
  }
  return <>
    <div className="btm-tour-entry">
      <span><Compass size={18} aria-hidden="true"/>{peek ? `Étape ${step + 1} : repérez la zone encadrée, puis reprenez le tutoriel.` : `Besoin d’aide sur ${name.toLocaleLowerCase('fr')} ?`}</span>
      <Button variant="ghost" onClick={() => { if (!peek) setStep(0); setPeek(false); setOpen(true) }}>{peek ? 'Reprendre le tutoriel' : 'Premiers pas'}</Button>
      {peek && <Button variant="ghost" onClick={finish}>Terminer l’aide</Button>}
    </div>
    <Modal open={open} onClose={finish} title={`Premiers pas · ${name}`}>
      <div className="btm-tour">
        <p className="btm-tour-progress" aria-live="polite">Étape {step + 1} sur {steps.length}</p>
        <div className="btm-tour-dots" aria-hidden="true">{steps.map((_, index) => <span key={index} data-active={index <= step}/>)}</div>
        <h3 ref={titleRef} tabIndex={-1}>{steps[step].title}</h3>
        <p>{steps[step].text}</p>
        <p className="btm-tour-note">Avancez à votre rythme. Vous pouvez revoir cette aide avec « Premiers pas » sur chaque page.</p>
        <Button variant="secondary" onClick={() => { setOpen(false); setPeek(true) }}>Repérer sur la page</Button>
        <div className="btm-tour-actions">
          <Button variant="ghost" onClick={finish}>Passer le tutoriel</Button>
          <Button variant="secondary" disabled={step === 0} onClick={() => setStep(step - 1)}>Précédent</Button>
          <Button variant="primary" onClick={() => step === steps.length - 1 ? finish() : setStep(step + 1)}>{step === steps.length - 1 ? 'Compris, je commence' : 'Suivant'}<ArrowRight size={16} aria-hidden="true"/></Button>
        </div>
        {step === steps.length - 1 && next && <Link className="cb-button cb-button-ghost" href={next.href} onClick={finish}>Continuer vers {next.label}</Link>}
      </div>
    </Modal>
  </>
}
