// LOCAL SYNTHETIC UI TEST ONLY. No hosted requests, real signature, money or data.
import {build} from 'esbuild'
import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
const port=3162
const booking={id:'00000000-0000-4000-8000-000000000001',booking_reference:'LOCAL-QA-ONLY',customerName:'SYNTHETIC TEST',vehicleName:'Fixture car',registration:'QA-001',status:'in_progress',pickup_at:'2026-10-14T10:00:00Z',return_at:'2026-10-17T10:00:00Z',total_amount:100}
const record=()=>({id:'00000000-0000-4000-8000-000000000002',kind:'inspection',revision:1,createdAt:'2026-10-14T10:00:00Z',updatedAt:'2026-10-14T10:00:00Z',createdBy:'fixture',files:[],data:{reservationId:booking.id,phase:'Départ',clientName:booking.customerName,date:'2026-10-14T10:00',mileage:'100',fuel:'4/4',damages:'LOCAL SYNTHETIC FIXTURE — no actual vehicle, person or signature',clientApproved:false,status:'Brouillon'}})
const cases=new Map()
const state=key=>{if(!cases.has(key))cases.set(key,{record:record(),writes:0,preparations:0,reads:0});return cases.get(key)}
const bundle=await build({stdin:{contents:`import React from 'react';import{createRoot}from'react-dom/client';import{OperationsPage}from'./components/operations-page';const native=globalThis.fetch;globalThis.fetch=(url,init)=>{const u=new URL(url,location.origin);u.searchParams.set('scenario',new URLSearchParams(location.search).get('scenario')||'normal');return native(u,init)};createRoot(document.getElementById('root')).render(<OperationsPage kind="inspection"/>);`,resolveDir:process.cwd(),loader:'tsx'},bundle:true,write:false,platform:'browser',jsx:'automatic',plugins:[{name:'local-fixtures',setup(b){
 b.onResolve({filter:/admin-shell$/},()=>({path:'admin',namespace:'fixture'}))
 b.onResolve({filter:/^next\/link$/},()=>({path:'link',namespace:'fixture'}))
 b.onLoad({filter:/operation-request\.ts$/},({path})=>({loader:'ts',contents:readFileSync(path,'utf8').replace('timeoutMs = 30_000','timeoutMs = 250')}))
 b.onLoad({filter:/.*/,namespace:'fixture'},({path})=>({loader:'tsx',resolveDir:process.cwd(),contents:path==='admin'?`export function useAdmin(){return{user:{role:'owner'}}}export function AdminMessage({children,kind}){return <p role={kind==='success'?'status':'alert'}>{children}</p>}export function AdminHeading({title,description,action}){return <header><h1>{title}</h1><p>{description}</p>{action}</header>}`:`export default function Link({href,children,...props}){return <a href={href} {...props}>{children}</a>`+'}'}))
}}]})
const css=['app/gestion/admin.css','app/gestion/carbone.css','app/gestion/carbone-screens.css'].map(f=>readFileSync(f,'utf8')).join('\n')
const server=createServer(async(req,res)=>{
 const url=new URL(req.url,`http://127.0.0.1:${port}`),scenario=url.searchParams.get('scenario')||'normal',s=state(scenario)
 if(url.pathname==='/bundle.js'){res.setHeader('Content-Type','text/javascript');res.end(bundle.outputFiles[0].text);return}
 if(url.pathname==='/stats'){res.setHeader('Content-Type','text/html');res.end(`<h1>LOCAL FIXTURE STATS ONLY</h1><pre>${JSON.stringify({scenario,writes:s.writes,preparations:s.preparations,reads:s.reads,revision:s.record.revision,status:s.record.data.status})}</pre>`);return}
 if(url.pathname.startsWith('/api/')){
  res.setHeader('Content-Type','application/json')
  if(req.method==='PUT'){
   let raw='';for await(const c of req)raw+=c
   const body=JSON.parse(raw)
   if(body.action==='prepareInspections'){
    s.preparations++
    if(scenario==='refresh-stall'&&s.writes>0)return // intentional local read stall
    res.end(JSON.stringify({items:[s.record]}));return
   }
   s.writes++
   if(scenario==='reject'){res.statusCode=409;res.end(JSON.stringify({message:'LOCAL fixture validation refused'}));return}
   s.record={...s.record,revision:s.record.revision+1,data:body.data,signature:body.signature||undefined,updatedAt:'2026-10-16T10:00:00Z'}
   if(scenario==='write-lost')return // committed fixture but intentionally no response
   res.end(JSON.stringify({record:s.record}));return
  }
  if(url.searchParams.get('mode')==='catalog'){res.end(JSON.stringify({vehicles:[],customers:[],reservations:[booking]}));return}
  s.reads++;res.end(JSON.stringify({record:s.record}));return
 }
 res.setHeader('Content-Type','text/html');res.end(`<!doctype html><html><head><meta charset="utf-8"><style>${css}body{font-family:Arial}#root{padding:20px}</style></head><body><p>LOCAL SYNTHETIC TEST ONLY — no agency connection; accelerated 250ms request deadline.</p><a href="/stats?scenario=${encodeURIComponent(scenario)}">Read-only fixture stats</a><main id="root" class="admin-root"></main><script src="/bundle.js"></script></body></html>`)
})
server.listen(port,'127.0.0.1',()=>console.log(`Local synthetic recovery preview http://127.0.0.1:${port}/?scenario=normal ; scenarios normal, refresh-stall, write-lost, reject`))
