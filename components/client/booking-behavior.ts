'use client'
import {useEffect,useState} from 'react'

// Capture history changes before the app router unmounts the form. The
// Navigation API protects other client navigation; beforeunload covers reload.
export function useBookingLeaveGuard(dirty:boolean,message:string){
 useEffect(()=>{
  if(!dirty)return
  const sourceUrl=new URL(location.href)
  type BookingNavigation=EventTarget&{currentEntry:{index:number}}
  type NavigateEvent=Event&{destination:{url:string};canIntercept:boolean;hashChange:boolean}
  const navigation=(window as Window&{navigation?:BookingNavigation}).navigation
  const sourceIndex=navigation?.currentEntry.index
  let approved=false,restoring=false
  const samePage=(url:URL)=>url.pathname===sourceUrl.pathname&&url.search===sourceUrl.search
  const unload=(event:BeforeUnloadEvent)=>{if(approved)return;event.preventDefault();event.returnValue=''}
  const click=(event:MouseEvent)=>{
   const anchor=(event.target as Element)?.closest('a')
   if(!anchor||anchor.target==='_blank'||anchor.hasAttribute('download')||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return
   const url=new URL(anchor.href,sourceUrl)
   if((url.protocol!=='http:'&&url.protocol!=='https:')||samePage(url))return
   if(!window.confirm(message)){event.preventDefault();event.stopImmediatePropagation()}
   else approved=true
  }
  const navigate=(event:Event)=>{
   const next=event as NavigateEvent
   if(approved||restoring||!next.canIntercept||next.hashChange||samePage(new URL(next.destination.url)))return
   if(!window.confirm(message))next.preventDefault()
   else approved=true
  }
  const pop=(event:PopStateEvent)=>{
   if(samePage(new URL(location.href))){restoring=false;return}
   if(approved||restoring)return
   if(window.confirm(message)){approved=true;return}
   event.stopImmediatePropagation();restoring=true
   const currentIndex=navigation?.currentEntry.index
   history.go(sourceIndex!==undefined&&currentIndex!==undefined&&sourceIndex!==currentIndex?sourceIndex-currentIndex:1)
  }
  window.addEventListener('beforeunload',unload)
  window.addEventListener('popstate',pop,true)
  if(navigation)navigation.addEventListener('navigate',navigate,true)
  document.addEventListener('click',click,true)
  return()=>{window.removeEventListener('beforeunload',unload);window.removeEventListener('popstate',pop,true);navigation?.removeEventListener('navigate',navigate,true);document.removeEventListener('click',click,true)}
 },[dirty,message])
}

export function useBookingKeyboard(){
 const [open,setOpen]=useState(false)
 useEffect(()=>{
  const viewport=window.visualViewport
  const update=()=>{
   const editing=document.activeElement?.matches('input:not([type=checkbox]),textarea,select')
   setOpen(Boolean(editing&&viewport&&window.innerHeight-viewport.height>120))
  }
  viewport?.addEventListener('resize',update);document.addEventListener('focusin',update);document.addEventListener('focusout',update)
  return()=>{viewport?.removeEventListener('resize',update);document.removeEventListener('focusin',update);document.removeEventListener('focusout',update)}
 },[])
 return open
}
