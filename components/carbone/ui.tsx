'use client'
import { createContext, useContext, useEffect, useId, useRef, useState, type ReactNode, type ComponentProps } from 'react'
import { AlertTriangle, Check, CheckCircle2, ChevronLeft, ChevronRight, Circle, Info, Search, X } from 'lucide-react'

type Tone = 'success' | 'warning' | 'info' | 'neutral' | 'danger'
const toneIcons = { success:CheckCircle2, warning:AlertTriangle, info:Info, neutral:Circle, danger:AlertTriangle }
export function Button({variant='secondary',className='',...props}:ComponentProps<'button'>&{variant?:'primary'|'secondary'|'ghost'|'danger'}) { return <button type="button" {...props} className={`cb-button cb-button-${variant} ${className}`}/> }
type FieldProps = {label:string;hint?:string;error?:string}
export function Input({label,hint,error,id,...props}:ComponentProps<'input'>&FieldProps) { const uid=useId(),field=id??uid;return <label className="cb-field" htmlFor={field}><span>{label}{props.required&&' *'}</span><input {...props} id={field} aria-invalid={Boolean(error)} aria-describedby={hint||error?`${field}-help`:undefined}/>{(hint||error)&&<small id={`${field}-help`}>{error??hint}</small>}</label> }
export function Select({label,hint,error,id,...props}:ComponentProps<'select'>&FieldProps) { const uid=useId(),field=id??uid;return <label className="cb-field" htmlFor={field}><span>{label}{props.required&&' *'}</span><select {...props} id={field} aria-invalid={Boolean(error)} aria-describedby={hint||error?`${field}-help`:undefined}/>{(hint||error)&&<small id={`${field}-help`}>{error??hint}</small>}</label> }
export function Textarea({label,hint,error,id,...props}:ComponentProps<'textarea'>&FieldProps) { const uid=useId(),field=id??uid;return <label className="cb-field" htmlFor={field}><span>{label}{props.required&&' *'}</span><textarea {...props} id={field} aria-invalid={Boolean(error)} aria-describedby={hint||error?`${field}-help`:undefined}/>{(hint||error)&&<small id={`${field}-help`}>{error??hint}</small>}</label> }
export function Checkbox({label,...props}:ComponentProps<'input'>&{label:string}) { return <label className="cb-check"><input {...props} type="checkbox"/>{label}</label> }
export function Switch({label,...props}:ComponentProps<'input'>&{label:string}) { return <label className="cb-switch"><input {...props} type="checkbox" role="switch" aria-label={label}/><span aria-hidden="true"/>{label}</label> }
export function Badge({tone='neutral',children}: {tone?:Tone;children:ReactNode}) {const Icon=toneIcons[tone];return <span className={`cb-badge cb-tone-${tone}`}><Icon size={13} aria-hidden="true"/>{children}</span>}
export function Card({className='',...props}:ComponentProps<'section'>) {return <section {...props} className={`cb-card ${className}`}/>}
export function StatCard({icon,label,value,loading=false}: {icon:ReactNode;label:string;value:string;loading?:boolean}) { return <Card className="cb-stat" data-long-value={value.length>10}><div className="cb-stat-top"><span>{label}</span><span className="cb-stat-icon" aria-hidden="true">{icon}</span></div>{loading?<Skeleton label={label}/>:<strong>{value}</strong>}</Card> }
export function Table({className='',...props}:ComponentProps<'table'>) {return <table {...props} className={`cb-table ${className}`}/>}
export function EmptyState({icon,children}: {icon?:ReactNode;children:ReactNode}) {return <div className="cb-empty">{icon&&<span aria-hidden="true">{icon}</span>}<p>{children}</p></div>}
export function Skeleton({label='Chargement…'}:{label?:string}) {return <span className="cb-skeleton" role="status" aria-label={label}/>}
export function Alert({tone='info',children}: {tone?:Tone;children:ReactNode}) {const Icon=toneIcons[tone];return <div className={`cb-alert cb-tone-${tone}`} role={tone==='danger'?'alert':'status'}><Icon size={18} aria-hidden="true"/><div>{children}</div></div>}
export function Toast(props:ComponentProps<typeof Alert>) {return <div className="cb-toast"><Alert {...props}/></div>}
export function Avatar({name,role}: {name:string;role:string}) {return <span className={`cb-avatar ${role==='owner'?'cb-avatar-owner':''}`} title={`${name} · ${role==='owner'?'Propriétaire':'Réceptionniste'}`}>{name.charAt(0).toUpperCase()}</span>}

// Native dialog handles focus trapping, Escape, inert background and focus restoration.
export function Modal({open,onClose,title,children,variant='modal'}:{open:boolean;onClose:()=>void;title:string;children:ReactNode;variant?:'modal'|'drawer'|'sheet'}) {
 const ref=useRef<HTMLDialogElement>(null),id=useId()
 useEffect(()=>{const el=ref.current;if(open&&!el?.open)el?.showModal();if(!open&&el?.open)el.close()},[open])
 return <dialog ref={ref} className={`cb-dialog cb-${variant}`} aria-labelledby={id} onCancel={onClose} onClick={event=>{if(event.target===event.currentTarget){const rect=event.currentTarget.getBoundingClientRect();if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)onClose()}}}><div className="cb-dialog-head"><h2 id={id}>{title}</h2><Button variant="ghost" aria-label="Fermer" onClick={onClose}><X size={20}/></Button></div><div className="cb-dialog-body">{children}</div></dialog>
}
export function Drawer(props:Omit<ComponentProps<typeof Modal>,'variant'>) {return <Modal {...props} variant="drawer"/>}
export function BottomSheet(props:Omit<ComponentProps<typeof Modal>,'variant'>) {return <Modal {...props} variant="sheet"/>}
export function Tabs({items,value,onChange,label}: {items:{value:string;label:string}[];value:string;onChange:(value:string)=>void;label:string}) {return <div className="cb-tabs" role="group" aria-label={label}>{items.map(item=><Button key={item.value} variant="ghost" aria-pressed={value===item.value} onClick={()=>onChange(item.value)}>{item.label}</Button>)}</div>}
export function Stepper({steps,current}:{steps:string[];current:number}) {return <ol className="cb-stepper">{steps.map((step,index)=><li key={step} aria-current={index===current?'step':undefined}><span>{index<current?<Check size={14}/>:index+1}</span>{step}</li>)}</ol>}
export function Pagination({page,totalPages,onChange}:{page:number;totalPages:number;onChange:(page:number)=>void}) {return <nav className="cb-pagination" aria-label="Pagination"><Button disabled={page<=1} aria-label="Page précédente" onClick={()=>onChange(page-1)}><ChevronLeft size={18}/></Button><span>Page {page} sur {totalPages}</span><Button disabled={page>=totalPages} aria-label="Page suivante" onClick={()=>onChange(page+1)}><ChevronRight size={18}/></Button></nav>}
export function BottomNav(props:ComponentProps<'nav'>) {return <nav {...props} className="cb-bottom-nav"/>}
export function FloatingActionButton(props:ComponentProps<typeof Button>) {return <Button {...props} variant="primary" className="cb-fab"/>}
export function CommandPalette({open,onClose,items,onNavigate}: {open:boolean;onClose:()=>void;items:{href:string;label:string}[];onNavigate:(href:string)=>void}) {
 const [query,setQuery]=useState('')
 const shown=items.filter(item=>item.label.toLocaleLowerCase().includes(query.toLocaleLowerCase()))
 return <Modal open={open} onClose={onClose} title="Rechercher une page"><div className="cb-command-search"><Search size={20}/><input autoFocus aria-label="Rechercher une page" placeholder="Rechercher une page…" value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&shown[0]){onNavigate(shown[0].href);onClose()}}}/></div><div className="cb-command-results">{shown.map(item=><Button key={item.href} variant="ghost" onClick={()=>{onNavigate(item.href);onClose()}}>{item.label}<ChevronRight size={16}/></Button>)}{!shown.length&&<EmptyState>Aucune page ne correspond à votre recherche.</EmptyState>}</div></Modal>
}
type Counts={alerts?:number;financial?:number}
const CountsContext=createContext<{counts:Counts;setCounts:(value:Counts)=>void}>({counts:{},setCounts:()=>{}})
export function CountsProvider({children}:{children:ReactNode}) {const [counts,setCounts]=useState<Counts>({});return <CountsContext.Provider value={{counts,setCounts}}>{children}</CountsContext.Provider>}
export function useCarboneCounts(){return useContext(CountsContext)}
