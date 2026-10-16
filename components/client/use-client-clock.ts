'use client'
import {useEffect,useState} from 'react'

// Recheck an idle form and a resumed/backgrounded mobile tab. Click handlers
// still validate against a fresh Date.now(), never the last timer tick.
export function useClientClock() {
  const [now,setNow]=useState<number|null>(null)
  useEffect(()=>{
    const update=()=>setNow(Date.now())
    update()
    const timer=window.setInterval(update,15_000)
    window.addEventListener('focus',update)
    document.addEventListener('visibilitychange',update)
    return()=>{window.clearInterval(timer);window.removeEventListener('focus',update);document.removeEventListener('visibilitychange',update)}
  },[])
  return now
}
