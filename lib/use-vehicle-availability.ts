'use client'

import { useEffect, useState } from 'react'
import { checkAvailability } from './payment-service'
import { MIN_RENTAL_MS, MAX_RENTAL_MS } from './rental-period'
import { rentalTimestamp } from './casablanca-time'

type CheckState = {key:string;status:'checking'|'error'|'ready';availability:Record<string,boolean>|null}

export function useVerifiedVehicleAvailability(start:string,end:string) {
  const [attempt,setAttempt]=useState(0)
  const [result,setResult]=useState<CheckState|null>(null)
  const startTime=rentalTimestamp(start),endTime=rentalTimestamp(end)
  const valid=Number.isFinite(startTime)&&Number.isFinite(endTime)&&endTime-startTime>=MIN_RENTAL_MS&&endTime-startTime<=MAX_RENTAL_MS
  const key=JSON.stringify([start,end,attempt])
  // A result for old dates or a previous retry cannot authorize a click,
  // including the render before effect cleanup runs.
  const current=valid&&result?.key===key?result:null
  useEffect(()=>{
    if(!valid)return
    const controller=new AbortController()
    setResult({key,status:'checking',availability:null})
    const timer=window.setTimeout(async()=>{
      try {
        const response=await checkAvailability(new Date(startTime).toISOString(),new Date(endTime).toISOString(),controller.signal)
        if(!controller.signal.aborted)setResult({key,status:'ready',availability:response.availability})
      } catch {
        if(!controller.signal.aborted)setResult({key,status:'error',availability:null})
      }
    },300)
    return()=>{controller.abort();window.clearTimeout(timer)}
  },[key,valid,startTime,endTime])
  return {status:!valid?'idle' as const:current?.status??'checking' as const,
    availability:current?.status==='ready'?current.availability:null,
    retry:()=>setAttempt(value=>value+1),
    reject:()=>setResult({key,status:'error',availability:null}),
    replace:(availability:Record<string,boolean>)=>setResult({key,status:'ready',availability})}
}

// Neutral catalogue cards do not authorize booking progression.
export function useVehicleAvailability(start:string,end:string) {
  return useVerifiedVehicleAvailability(start,end).availability
}
