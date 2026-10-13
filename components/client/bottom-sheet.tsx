'use client'
import {useEffect,useId,useRef,type ReactNode} from 'react'
import {X} from 'lucide-react'
import {useSite} from '../site-provider'

export function BottomSheet({open,title,onClose,children}:{open:boolean;title:string;onClose:()=>void;children:ReactNode}){
 const dialog=useRef<HTMLDialogElement>(null),id=useId(),{t}=useSite()
 useEffect(()=>{
  if(!open)return
  const node=dialog.current,previous=document.activeElement as HTMLElement|null,overflow=document.body.style.overflow
  node?.showModal();document.body.style.overflow='hidden'
  return()=>{node?.close();document.body.style.overflow=overflow;if(previous?.isConnected)previous.focus()}
 },[open])
 return <dialog ref={dialog} className="client-sheet" aria-labelledby={id} onKeyDown={event=>{
  if(event.key!=='Tab')return
  const controls=[...event.currentTarget.querySelectorAll<HTMLElement>('button:not([disabled]),input:not([disabled]),select:not([disabled]),a[href]')].filter(node=>node.getClientRects().length>0)
  const first=controls[0],last=controls.at(-1)
  if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus()}
  else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus()}
 }} onCancel={event=>{event.preventDefault();onClose()}} onClick={event=>{if(event.target===dialog.current){const rect=event.currentTarget.getBoundingClientRect();if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)onClose()}}}>
  <div className="client-sheet-head"><h2 id={id}>{title}</h2><button type="button" className="client-icon-button" aria-label={t('close')} onClick={onClose} autoFocus><X aria-hidden="true"/></button></div>
  {open&&children}
 </dialog>
}
