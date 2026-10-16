'use client'
import {Children,isValidElement,useState,type ReactElement,type ReactNode} from 'react'
import {SlidersHorizontal} from 'lucide-react'
import {Badge,BottomSheet,Button} from './ui'
function text(node:ReactNode):string{return Children.toArray(node).map(n=>typeof n==='string'||typeof n==='number'?String(n):isValidElement<{children:ReactNode}>(n)?text(n.props.children):'').join('')}
export function FilterSheet({label,children}:{label:string;children:ReactNode}){
 const [open,setOpen]=useState(false),field=children as ReactElement<{children:ReactNode}>
 const control=Children.toArray(field.props.children).find(node=>isValidElement(node)&&(node.type==='select'||node.type==='input')) as ReactElement<{value?:string;children?:ReactNode;disabled?:boolean}>|undefined
 const value=control?.props.value,options=Children.toArray(control?.props.children),selected=options.find(node=>isValidElement<{value:string}>(node)&&node.props.value===value) as ReactElement<{children:ReactNode}>|undefined
 const active=value&&value!=='all'?selected?text(selected.props.children):value:undefined
 return <div className="cb-filter-sheet"><div className="cb-filter-desktop">{!open&&children}</div><Button className="cb-filter-trigger" disabled={control?.props.disabled} onClick={()=>setOpen(true)}><SlidersHorizontal size={17}/>{label}</Button>{active&&<span className="cb-filter-chip"><Badge tone="info">{active}</Badge></span>}<BottomSheet open={open} onClose={()=>setOpen(false)} title={label}>{open&&children}<div className="cb-actions"><Button variant="primary" onClick={()=>setOpen(false)}>Fermer</Button></div></BottomSheet></div>
}
