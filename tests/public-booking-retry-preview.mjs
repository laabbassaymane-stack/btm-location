// Real current client components, synthetic network only; never forwards writes.
import {build} from 'esbuild'
import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
const bundle=await build({stdin:{contents:`import React from 'react';import {createRoot} from 'react-dom/client';import {BookingPage} from './components/booking-page';import {Fixture} from './components/site-provider';createRoot(document.getElementById('root')).render(<Fixture><BookingPage vehicleSlug="hyundai-accent"/></Fixture>);`,loader:'tsx',resolveDir:process.cwd()},bundle:true,write:false,platform:'browser',jsx:'automatic',plugins:[{name:'retry-preview',setup(b){
 b.onResolve({filter:/site-provider$/},()=>({path:'site',namespace:'fixture'}))
 b.onResolve({filter:/public-pages$/},()=>({path:'intro',namespace:'fixture'}))
 b.onResolve({filter:/^next\/(link|image)$/},a=>({path:a.path,namespace:'fixture'}))
 b.onLoad({filter:/.*/,namespace:'fixture'},({path})=>({loader:'tsx',resolveDir:process.cwd(),contents:path==='site'?`
import React,{createContext,useContext,useState} from 'react';import {defaultSiteContent} from './lib/site-content';import {dictionary} from './lib/i18n';const Context=createContext(null);
export function Fixture({children}){const start=new Date(Date.now()+10*86400000),end=new Date(Date.now()+13*86400000);const [trip,setTrip]=useState({start:start.toISOString().slice(0,16),end:end.toISOString().slice(0,16),pickup:'agency',dropoff:'agency',address:''});return <Context.Provider value={{locale:'fr',t:key=>dictionary.fr[key]??key,trip,setTrip,vehicles:defaultSiteContent.vehicles,content:defaultSiteContent}}>{children}</Context.Provider>}
export function useSite(){return useContext(Context)}`:path==='intro'?`export function PageIntro({title,text}){return <header><h1>{title}</h1><p>{text}</p></header>}`:path==='next/link'?`export default function Link({href,children,...props}){return <a href={href} {...props}>{children}</a>}`:`export default function Image({src,alt}){return <img src={src} alt={alt}/>} `}))
}}]})
const port=Number(process.env.RETRY_PREVIEW_PORT||3174)
const failure=process.env.RETRY_PREVIEW_FAILURE==='503'?'503':'disconnect'
const records=new Map();let posts=0,creations=0,lost=false,sameKey=true,firstKey=''
const css=readFileSync('app/globals.css','utf8')
const server=createServer(async(req,res)=>{
 const url=new URL(req.url,`http://127.0.0.1:${port}`)
 const json=(body,status=200)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(body))}
 if(url.pathname==='/bundle.js'){res.setHeader('Content-Type','text/javascript');res.end(bundle.outputFiles[0].text);return}
 if(url.pathname==='/qa-status'){json({posts,creations,sameKey});return}
 if(url.pathname==='/api/availability'){const parameters=url.searchParams;json({pickupAt:parameters.get('pickupAt'),returnAt:parameters.get('returnAt'),availability:{'hyundai-accent':true}});return}
 if(url.pathname==='/api/reservations'&&req.method==='POST'){
  let text='';for await(const chunk of req)text+=chunk
  const input=JSON.parse(text);posts++
  if(!input.requestKey){json({message:'Missing retry identity'},400);return}
  if(!firstKey)firstKey=input.requestKey;else sameKey=firstKey===input.requestKey
  let record=records.get(input.requestKey)
  if(!record){creations++;record={reservationId:'TEST-RESERVATION',publicToken:'TEST-NO-ACCESS',reference:'TEST-RETRY-SAME-REFERENCE',checkoutMethod:'pay_later',holdExpiresAt:new Date(Date.now()+900000).toISOString(),payment:{mode:'full',amountDh:0,currency:'MAD'}};records.set(input.requestKey,record)}
  if(!lost){lost=true;if(failure==='503'){json({message:'TEST: réponse interrompue après enregistrement. Réessayez sans changer les informations.'},503);return}req.socket.destroy();return}
  json(record);return
 }
 if(!['GET','HEAD'].includes(req.method)){json({message:'Synthetic boundary blocks all other writes'},405);return}
 if(/\.(jpeg|jpg|png|webp|svg)$/.test(url.pathname)){res.setHeader('Content-Type','image/svg+xml');res.end('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200"><text x="10" y="100">TEST CAR</text></svg>');return}
 res.setHeader('Content-Type','text/html');res.end(`<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}body{font-family:Arial;padding:20px}</style><aside aria-label="Test fixture"><strong>LOCAL TEST ONLY — no database, money or messages. First response is deliberately lost.</strong><button onclick="fetch('/qa-status').then(r=>r.json()).then(s=>document.getElementById('qa-status').textContent=JSON.stringify(s))">TEST refresh status</button><p id="qa-status"></p></aside><main id="root"></main><script src="/bundle.js"></script></html>`)
})
server.listen(port,'127.0.0.1',()=>console.log(`Synthetic client retry UI http://127.0.0.1:${port}; failure=${failure}; all POSTs stay in memory.`))
