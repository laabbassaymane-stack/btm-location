'use client'
import {Children,useRef,useState,type ReactNode} from 'react'
import {ChevronLeft,ChevronRight} from 'lucide-react'
import {Button} from './ui'
export function PlanningRail({children}:{children:ReactNode}){
 const days=Children.toArray(children),[selected,setSelected]=useState(0),start=useRef<number|null>(null)
 const day=Math.min(selected,Math.max(0,days.length-1))
 return <div className="cb-planning-rail" onTouchStart={event=>{start.current=event.touches[0]?.clientX??null}} onTouchEnd={event=>{if(start.current===null)return;const distance=(event.changedTouches[0]?.clientX??start.current)-start.current;if(Math.abs(distance)>60)setSelected(Math.min(days.length-1,Math.max(0,day+(distance<0?1:-1))));start.current=null}}>
  <div className="cb-planning-mobile-controls"><Button aria-label="Jour précédent" disabled={day===0} onClick={()=>setSelected(day-1)}><ChevronLeft size={18}/></Button><span>Jour {day+1} / {days.length}</span><Button aria-label="Jour suivant" disabled={day>=days.length-1} onClick={()=>setSelected(day+1)}><ChevronRight size={18}/></Button></div>
  <div className="cb-planning-days">{days.map((content,index)=><div className="cb-planning-slot" key={index} data-visible={index===day}>{content}</div>)}</div>
 </div>
}
