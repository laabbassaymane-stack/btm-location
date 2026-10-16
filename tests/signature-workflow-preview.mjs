// Actual React components with synthetic endpoints only. Never sends a message or writes agency data.
import {build} from 'esbuild'
import {readFileSync} from 'node:fs'
import {createServer} from 'node:http'
const fixture=JSON.parse(readFileSync('tmp/document-fixtures.json','utf8'))
const bundle=await build({stdin:{contents:`import React from 'react';import{createRoot}from'react-dom/client';import{ContractSigning}from'./components/contract-signing';import{ContractLink}from'./components/contract-link';import{AdminLogin}from'./components/admin-views';const view=new URLSearchParams(location.search).get('view');createRoot(document.getElementById('root')).render(view==='owner'?<ContractLink reservation="qa-reservation"/>:view==='login'?<AdminLogin/>:<ContractSigning reservation="qa-reservation" token="fake-qa-token"/>);`,resolveDir:process.cwd(),loader:'tsx'},bundle:true,write:false,platform:'browser',jsx:'automatic',plugins:[{name:'isolated-context',setup(b){
 b.onResolve({filter:/site-provider$/},()=>({path:'site',namespace:'fixture'}))
 b.onResolve({filter:/admin-shell$/},()=>({path:'admin',namespace:'fixture'}))
 b.onResolve({filter:/^next\/navigation$/},()=>({path:'navigation',namespace:'fixture'}))
 b.onResolve({filter:/^next\/link$/},()=>({path:'link',namespace:'fixture'}))
 b.onLoad({filter:/.*/,namespace:'fixture'},({path})=>({resolveDir:process.cwd(),loader:'tsx',contents:path==='site'?`const copy=${JSON.stringify(fixture.dictionary.fr)};export function useSite(){return{t:key=>copy[key]||key,locale:'fr'}}`:path==='admin'?`export function useAdmin(){return{user:new URLSearchParams(location.search).get('view')==='login'?null:{role:new URLSearchParams(location.search).get('role')||'owner'},loading:false,error:'',acceptSession:()=>{}}}export function AdminMessage({children}){return <p role="alert">{children}</p>}export function AdminHeading(){return null}`:path==='navigation'?`export function useRouter(){return{replace:()=>{}}}`:`export default function Link({href,children,...props}){return <a href={href} {...props}>{children}</a>}`}))
}}]})
const css=['app/globals.css','app/ui/design.css','app/ui/documents.css','app/gestion/admin.css','app/gestion/carbone.css','app/gestion/carbone-screens.css'].map(f=>readFileSync(f,'utf8')).join('\n')
let reads=0,posts=0
const server=createServer((req,res)=>{
 const url=new URL(req.url,'http://127.0.0.1:3159')
 if(url.pathname==='/bundle.js'){res.setHeader('Content-Type','text/javascript');res.end(bundle.outputFiles[0].text);return}
 if(url.pathname.startsWith('/api/')){
  reads++;res.setHeader('Content-Type','application/json');res.setHeader('Cache-Control','no-store')
  if(req.method!=='GET'){posts++;res.statusCode=405;res.end(JSON.stringify({message:'TEST ONLY: writes are blocked.'}));return}
  if(url.pathname==='/api/reservations/contract'){res.end(JSON.stringify({contract:fixture.contract,hash:fixture.hash,dateLabels:fixture.dateLabels}));return}
  if(url.pathname==='/api/gestion/contracts'){
   if(url.searchParams.has('details'))res.end(JSON.stringify({details:fixture.contract.details,defaults:{vehicleName:'QA Vehicle',registration:'QA-123',insuranceExcess:'4500'},pickupAt:fixture.contract.pickupAt,returnAt:fixture.contract.returnAt,signedContract:null}))
   else res.end(JSON.stringify({url:'http://127.0.0.1:3159/reservation/contrat?reservation=qa-reservation&token=fake-qa-token',reference:'QA-CONTRACT-0042'}))
   return
  }
  res.end('[]');return
 }
 const owner=url.searchParams.get('view')==='owner',login=url.searchParams.get('view')==='login'
 res.setHeader('Content-Type','text/html');res.end(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}body{font-family:Arial}#root{padding:20px}.qa-banner{background:#fff3cd;color:#111;padding:12px} </style></head><body><div class="qa-banner">LOCAL TEST ONLY — synthetic data; no messages or agency writes.</div><main id="root" class="${owner||login?'admin-root':'public-surface'}"></main><script src="/bundle.js"></script></body></html>`)
})
server.listen(3159,'127.0.0.1',()=>console.log('Synthetic component preview http://127.0.0.1:3159'))
process.on('SIGINT',()=>{console.log({reads,blockedWrites:posts});server.close();process.exit(0)})
