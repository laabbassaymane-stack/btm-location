'use client'
import {Children,cloneElement,isValidElement,type ComponentProps,type ReactElement,type ReactNode} from 'react'

function text(node:ReactNode):string{return Children.toArray(node).map(child=>typeof child==='string'||typeof child==='number'?String(child):isValidElement<{children?:ReactNode}>(child)?text(child.props.children):'').join('')}
// One accessible table, two presentations. Preserve every cell/action/handler.
export function DataTable({children,...props}:ComponentProps<'table'>){
 const sections=Children.toArray(children)
 const head=sections.find(child=>isValidElement(child)&&child.type==='thead') as ReactElement<{children:ReactNode}>|undefined
 const headerRow=Children.toArray(head?.props.children).find(isValidElement) as ReactElement<{children:ReactNode}>|undefined
 const labels=Children.toArray(headerRow?.props.children).map(text)
 return <table {...props} className="cb-data-table">{sections.map(section=>{
  if(!isValidElement<{children:ReactNode}>(section)||section.type!=='tbody')return section
  return cloneElement(section,{children:Children.toArray(section.props.children).map(row=>{
   if(!isValidElement<{children:ReactNode}>(row))return row
   return cloneElement(row,{children:Children.toArray(row.props.children).map((cell,index)=>isValidElement<ComponentProps<'td'>>(cell)?cloneElement(cell,{'data-label':labels[index]} as ComponentProps<'td'>):cell)})
  })})
 })}</table>
}
