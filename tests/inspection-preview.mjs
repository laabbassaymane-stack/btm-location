// Isolated UI fixture: no Supabase connection, money, messages or agency writes.
import {build} from 'esbuild'
import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
const reservation={id:'00000000-0000-4000-8000-000000000001',booking_reference:'QA-INSPECTION',customerName:'QA CLIENT',vehicleName:'QA Vehicle',registration:'QA-001',status:'confirmed',pickup_at:'2026-10-14T14:05:00Z',return_at:'2026-10-17T14:05:00Z',total_amount:1170}
const catalog={vehicles:[],customers:[],reservations:[reservation]}
const items=['Départ','Retour'].map((phase,i)=>({id:`00000000-0000-4000-8000-00000000000${i+2}`,kind:'inspection',revision:1,createdAt:'2026-10-13T17:00:00Z',updatedAt:'2026-10-13T17:00:00Z',createdBy:'qa',files:[],data:{reservationId:reservation.id,phase,clientName:reservation.customerName,date:'',mileage:'',fuel:'',damages:'',clientApproved:false,status:'Brouillon'}}))
const bundle=await build({stdin:{contents:`import React from 'react';import{createRoot}from'react-dom/client';import{OperationsPage}from'./components/operations-page';createRoot(document.getElementById('root')).render(<OperationsPage kind="inspection"/>);`,resolveDir:process.cwd(),loader:'tsx'},bundle:true,write:false,platform:'browser',jsx:'automatic',plugins:[{name:'fixture',setup(b){
 b.onResolve({filter:/admin-shell$/},()=>({path:'admin',namespace:'fixture'}))
 b.onResolve({filter:/^next\/link$/},()=>({path:'link',namespace:'fixture'}))
 b.onLoad({filter:/.*/,namespace:'fixture'},({path})=>({loader:'tsx',resolveDir:process.cwd(),contents:path==='admin'?`export function useAdmin(){return{user:{role:new URLSearchParams(location.search).get('role')||'owner'}}}export function AdminMessage({children}){return <p role="status">{children}</p>}export function AdminHeading({title,description,action}){return <header><h1>{title}</h1><p>{description}</p>{action}</header>}`:`export default function Link({href,children,...props}){return <a href={href} {...props}>{children}</a>}`}))
}}]})
const css=['app/gestion/admin.css','app/gestion/carbone.css','app/gestion/carbone-screens.css'].map(f=>readFileSync(f,'utf8')).join('\n')
let preparations=0
createServer(async(req,res)=>{
 const url=new URL(req.url,'http://127.0.0.1:3160')
 if(url.pathname==='/bundle.js'){res.setHeader('Content-Type','text/javascript');res.end(bundle.outputFiles[0].text);return}
 if(url.pathname.startsWith('/api/')){
  res.setHeader('Content-Type','application/json')
  if(req.method==='PUT'){
   let body='';for await(const chunk of req)body+=chunk
   const data=JSON.parse(body)
   if(data.action!=='prepareInspections'){res.statusCode=405;res.end('{}');return}
   preparations++;res.end(JSON.stringify({items}));return
  }
  if(req.method!=='GET'){res.statusCode=405;res.end('{}');return}
  res.end(JSON.stringify(url.searchParams.get('mode')==='catalog'?catalog:url.searchParams.has('id')?{record:items.find(x=>x.id===url.searchParams.get('id'))}:{items}));return
 }
 res.setHeader('Content-Type','text/html');res.end(`<!doctype html><html><head><meta charset="utf-8"><style>${css}body{font-family:Arial}#root{padding:20px}</style></head><body><p>LOCAL SYNTHETIC TEST — no agency data</p><main id="root" class="admin-root"></main><script src="/bundle.js"></script></body></html>`)
}).listen(3160,'127.0.0.1',()=>console.log('Synthetic inspection preview http://127.0.0.1:3160'))
process.on('SIGINT',()=>{console.log({preparations});process.exit(0)})
