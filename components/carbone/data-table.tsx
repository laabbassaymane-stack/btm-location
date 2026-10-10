'use client'
import {Children,cloneElement,isValidElement,useState,type ComponentProps,type ReactElement,type ReactNode} from 'react'
import {Badge,EmptyState,Pagination} from './ui'

function text(node:ReactNode):string{return Children.toArray(node).map(child=>typeof child==='string'||typeof child==='number'?String(child):isValidElement<{children?:ReactNode}>(child)?text(child.props.children):'').join('')}
function statusTone(label:string){const value=label.toLocaleLowerCase();return /refus|retard|non payé|impayé/.test(value)?'danger':/attente|vérifier|partiel|demande|maintenance/.test(value)?'warning':/payé|encaissé|termin|approuv|reçue|disponible|enregistré|^actif$/.test(value)?'success':/confirm|cours|location|loué|réservé/.test(value)?'info':'neutral'}
// One accessible table, two presentations. Preserve every cell/action/handler.
export function DataTable({children,paginate=true,showEmpty=true,...props}:ComponentProps<'table'>&{paginate?:boolean;showEmpty?:boolean}){
 const sections=Children.toArray(children)
 const head=sections.find(child=>isValidElement(child)&&child.type==='thead') as ReactElement<{children:ReactNode}>|undefined
 const headerRow=Children.toArray(head?.props.children).find(isValidElement) as ReactElement<{children:ReactNode}>|undefined
 const labels=Children.toArray(headerRow?.props.children).map(text)
 const body=sections.find(child=>isValidElement(child)&&child.type==='tbody') as ReactElement<{children:ReactNode}>|undefined
 const rows=Children.toArray(body?.props.children),[requestedPage,setPage]=useState(1),pageSize=paginate?25:Math.max(1,rows.length),totalPages=Math.max(1,Math.ceil(rows.length/pageSize)),page=Math.min(requestedPage,totalPages)
 return <><table {...props} className="cb-data-table">{sections.map(section=>{
  if(!isValidElement<{children:ReactNode}>(section)||section.type!=='tbody')return section
  return cloneElement(section,{children:rows.slice((page-1)*pageSize,page*pageSize).map(row=>{
   if(!isValidElement<{children:ReactNode}>(row))return row
   return cloneElement(row,{children:Children.toArray(row.props.children).map((cell,index)=>{
    if(!isValidElement<ComponentProps<'td'>>(cell))return cell
    const content=Children.toArray(cell.props.children),first=content[0],status=/^Statut$|^Paiement$|^Compte$/.test(labels[index]??'')&&typeof first==='string'
    return cloneElement(cell,{'data-label':labels[index],children:status?<><Badge tone={statusTone(first)}>{first}</Badge>{content.slice(1)}</>:cell.props.children} as ComponentProps<'td'>)
   })})
  })})
 })}</table>{!rows.length&&showEmpty&&<EmptyState>Aucune donnée à afficher.</EmptyState>}{totalPages>1&&<Pagination page={page} totalPages={totalPages} onChange={setPage}/>}</>
}
