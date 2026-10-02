'use client'
import { useCallback, useLayoutEffect, useRef, useState } from 'react'

export function revealContent(element:HTMLElement|null) {
  if(!element)return
  if(element instanceof HTMLDetailsElement)element.open=true
  const header=document.querySelector<HTMLElement>('.site-header')
  const headerBottom=header&&getComputedStyle(header).display!=='none'?Math.max(0,header.getBoundingClientRect().bottom):0
  element.style.scrollMarginTop=`${headerBottom+20}px`
  element.focus({preventScroll:true})
  element.scrollIntoView({block:'start',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
}

// Explicit requests run after React commits the newly opened content. Repeated
// clicks work too; ordinary field updates never request a scroll.
export function useContentReveal<T extends HTMLElement=HTMLDivElement>() {
  const ref=useRef<T>(null)
  const [request,setRequest]=useState(0)
  const reveal=useCallback(()=>setRequest(value=>value+1),[])
  useLayoutEffect(()=>{
    if(!request)return
    const frame=requestAnimationFrame(()=>revealContent(ref.current))
    return()=>cancelAnimationFrame(frame)
  },[request])
  return {ref,reveal}
}
