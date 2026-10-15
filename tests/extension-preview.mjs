// Browser presentation fixture only. Every mutation is simulated; no real
// customer, signature, WhatsApp message or agency database can be changed.
import {build} from 'esbuild'
import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
const doc={originalContractId:'TEST-ORIGINAL',originalContractHash:'TEST-HASH',reference:'TEST-EXTENSION',customerName:'TEST CLIENT',vehicleName:'Hyundai Accent',registration:'DEMO-001',agencyName:'BTM DRIVE TEST',agencySignature:{name:'TEST AGENCY',image:''},oldReturnAt:'2026-11-13T10:00:00Z',returnAt:'2026-11-15T10:00:00Z',days:2,dailyRate:390,dailyOptions:40,extraAmount:860,oldTotal:1170,total:2030,documentHash:'TEST-DOC-HASH',reviewHash:'TEST-REVIEW-HASH'}
const extension={id:'11111111-1111-4111-8111-111111111111',reservation_id:'TEST',status:'awaiting_signature',created_at:'2026-10-14T10:00:00Z',expires_at:'2026-11-13T10:00:00Z',signed_at:null,signature:null,document:doc,url:'http://127.0.0.1:3163/reservation/prolongation?id=TEST&token=TEST'}
let offered=false
const bundle=await build({stdin:{contents:`import React from'react';import{createRoot}from'react-dom/client';import{RentalExtensions}from'./components/rental-extensions';import{ExtensionSigning}from'./components/extension-signing';createRoot(document.getElementById('root')).render(location.pathname.includes('prolongation')?<ExtensionSigning id="TEST" token="TEST"/>:<RentalExtensions reservation="TEST"/>);`,resolveDir:process.cwd(),loader:'tsx'},bundle:true,write:false,platform:'browser',jsx:'automatic',plugins:[{name:'extension-presentation',setup(b){
 b.onResolve({filter:/admin-shell$/},()=>({path:'admin',namespace:'fixture'}))
 b.onResolve({filter:/document-unavailable$/},()=>({path:'unavailable',namespace:'fixture'}))
 b.onLoad({filter:/.*/,namespace:'fixture'},({path})=>({loader:'tsx',resolveDir:process.cwd(),contents:path==='admin'?`export function useAdmin(){return{user:{id:'TEST',role:new URLSearchParams(location.search).get('role')==='receptionist'?'receptionist':'owner'}}};export function AdminMessage({children}){return <p role="status">{children}</p>}`:`export function DocumentUnavailable(){return <p>Document unavailable</p>}`}))
}}]})
const css=['app/gestion/admin.css','app/gestion/carbone.css','app/gestion/carbone-screens.css','app/ui/documents.css'].map(f=>readFileSync(f,'utf8')).join('\n')
createServer(async(req,res)=>{const url=new URL(req.url,'http://127.0.0.1:3163')
 if(url.pathname==='/bundle.js'){res.setHeader('Content-Type','text/javascript');res.end(bundle.outputFiles[0].text);return}
 if(url.pathname.startsWith('/api/')){
  res.setHeader('Content-Type','application/json')
  if(req.method==='POST'){let raw='';for await(const chunk of req)raw+=chunk;let body={};try{body=JSON.parse(raw)}catch{};if(body.preview)res.end(JSON.stringify({review:doc}));else{res.statusCode=409;res.end('{"message":"LOCAL TEST ONLY: submissions disabled. No signature or approval recorded."}')}return}
  res.end(JSON.stringify(url.pathname.includes('/reservations/')?{extension}:{items:offered||url.searchParams.get('offer')==='1'?[extension]:[]}));return
 }
 offered=url.searchParams.get('offer')==='1'
 res.setHeader('Content-Type','text/html');res.end(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}body{font-family:Arial;background:#111;color:#eee}#root{max-width:1000px;padding:24px;margin:auto}.receipt-document{color:#111}</style></head><body><p>LOCAL PRESENTATION TEST ONLY — fictional data; all submissions disabled.</p><main id="root" class="admin-root"></main><script src="/bundle.js"></script></body></html>`)
}).listen(3163,'127.0.0.1',()=>console.log('Extension presentation fixture http://127.0.0.1:3163'))
