// Actual paper/client components with synthetic read-only endpoints, no agency writes.
import {build} from 'esbuild'
import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
const contract=JSON.parse(readFileSync('tmp/signature-qa-fixture.json','utf8')).contract
contract.clientSignature=null;contract.paperSignature={signedAt:'2026-10-13T17:00:00Z',recordedAt:'2026-10-13T17:00:00Z'}
const bundle=await build({stdin:{contents:`import React from'react';import{createRoot}from'react-dom/client';import{PaperContract}from'./components/paper-contract';import{ContractSigning}from'./components/contract-signing';createRoot(document.getElementById('root')).render(new URLSearchParams(location.search).get('view')==='client'?<ContractSigning reservation="qa" token="fake-token"/>:<PaperContract reservation="qa" onRegistered={()=>{}}/>);`,resolveDir:process.cwd(),loader:'tsx'},bundle:true,write:false,platform:'browser',jsx:'automatic',plugins:[{name:'fixture',setup(b){
 b.onResolve({filter:/admin-shell$/},()=>({path:'admin',namespace:'fixture'}));b.onResolve({filter:/site-provider$/},()=>({path:'site',namespace:'fixture'}));b.onResolve({filter:/^next\/link$/},()=>({path:'link',namespace:'fixture'}))
 b.onLoad({filter:/.*/,namespace:'fixture'},({path})=>({loader:'tsx',resolveDir:process.cwd(),contents:path==='admin'?`export function AdminMessage({children}){return <p role="status">{children}</p>}`:path==='site'?`export function useSite(){return{locale:'fr',t:key=>({docSignedPaper:'Contrat signé sur papier — copie enregistrée',docTitle:'Votre contrat de location',docDownloadSigned:'Télécharger le contrat signé',docSignedAt:'Enregistré le {date}',docPaperRecordedAt:'Copie enregistrée le {date}'}[key]||key)}}`:`export default function Link({href,children,...props}){return <a href={href} {...props}>{children}</a>}`}))
}}]})
const css=['app/gestion/admin.css','app/gestion/carbone.css','app/gestion/carbone-screens.css','app/ui/documents.css'].map(f=>readFileSync(f,'utf8')).join('\n')
createServer((req,res)=>{const url=new URL(req.url,'http://127.0.0.1:3161')
 if(url.pathname==='/bundle.js'){res.setHeader('Content-Type','text/javascript');res.end(bundle.outputFiles[0].text);return}
 if(url.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');if(req.method!=='GET'){res.statusCode=405;res.end('{"message":"Synthetic preview: registration blocked."}');return}
 res.end(JSON.stringify(url.pathname==='/api/reservations/contract'?{contract,dateLabels:{[contract.pickupAt]:'Départ test',[contract.returnAt]:'Retour test',[contract.paperSignature.signedAt]:'13 oct. 2026, 17:00'}}:{id:'qa-draft',hash:'fake-hash',reference:'TEST PAPER',signed:false,method:'digital',missing:[]}));return}
 res.setHeader('Content-Type','text/html');res.end(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><style>${css}body{font-family:Arial}#root{padding:24px;max-width:900px;margin:auto}</style></head><body><p>LOCAL TEST ONLY — synthetic data; registration disabled.</p><main id="root" class="admin-root"></main><script src="/bundle.js"></script></body></html>`)
}).listen(3161,'127.0.0.1',()=>console.log('Paper component preview http://127.0.0.1:3161'))
