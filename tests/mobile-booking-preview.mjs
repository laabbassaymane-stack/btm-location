// Actual public components + CSS, synthetic HTTP responses only. No hosted DB.
import {build} from 'esbuild'
import {createServer} from 'node:http'
import {readFileSync,existsSync} from 'node:fs'
import {resolve,sep} from 'node:path'
const port=Number(process.env.BTM_MOBILE_QA_PORT||3164)
if(!Number.isInteger(port)||port<1024||port>65535)throw new Error('Invalid local fixture port')
let writes=0,syntheticSubmissions=0
const bundle=await build({stdin:{contents:`
 import React,{useState,useEffect} from 'react';import {createRoot} from 'react-dom/client';
 import {SiteProvider,useSite} from './components/site-provider';
 import {TripFields} from './components/client/trip-fields';import {BookingPage} from './components/booking-page';
 import {PublicSurface,SiteHeader,SiteFooter} from './components/site-shell';
 import {ClientHomePage} from './components/client/home-page';
 import {ClientCataloguePage} from './components/client/catalogue-page';
 import {ClientVehicleDetail} from './components/client/vehicle-detail';
 import {ServicesPage,AboutPage,ContactPage,LegalPage} from './components/info-pages';
 import {DocumentUnavailable} from './components/client/document-unavailable';
 import {defaultSiteContent} from './lib/site-content';
 import {casablancaLocalTime} from './lib/casablanca-time';
 const nativeNow=Date.now;let offset=0;Date.now=()=>nativeNow()+offset;
 function App(){const {trip,setTrip,t,setLocale}=useSite();const [ready,setReady]=useState(false);const path=location.pathname;
 useEffect(()=>{const scenario=new URLSearchParams(location.search).get('case');if(scenario){const start=Date.now()+(scenario==='past'?-86400000:scenario==='future'?86400000:0);setTrip({start:casablancaLocalTime(new Date(start).toISOString()),end:casablancaLocalTime(new Date(start+3*86400000).toISOString()),pickup:'agency',dropoff:'agency',address:''})}setReady(true)},[]);
 if(!ready)return <p>Loading local fixture</p>;return <>
 <PublicSurface><SiteHeader/>
 <main id="main-content">{path==='/reservation'?<BookingPage vehicleSlug={defaultSiteContent.vehicles[0].slug}/>:path==='/vehicules'?<ClientCataloguePage/>:path.startsWith('/vehicules/')?<ClientVehicleDetail vehicle={defaultSiteContent.vehicles.find(v=>path.endsWith('/'+v.slug))||defaultSiteContent.vehicles[0]}/>:path==='/services'?<ServicesPage/>:path==='/a-propos'?<AboutPage/>:path==='/contact'?<ContactPage/>:path==='/conditions'?<LegalPage kind="conditions"/>:path==='/confidentialite'?<LegalPage kind="privacy"/>:path==='/mentions-legales'?<LegalPage kind="legal"/>:path.startsWith('/reservation/')?<DocumentUnavailable/>:<ClientHomePage/>}</main><SiteFooter/>
 </PublicSurface>
 <aside style={{padding:12,background:'#fff2b8',fontSize:14}}>LOCAL TEST ONLY — fake submissions stay in memory; no agency requests or writes.<br/>
 <button onClick={()=>{offset+=180000;window.dispatchEvent(new Event('focus'))}}>TEST advance 3 minutes</button>
 <select aria-label="Test language" onChange={e=>setLocale(e.target.value)}><option value="fr">FR</option><option value="en">EN</option><option value="ar">AR</option></select></aside>
 </>}
 createRoot(document.getElementById('root')).render(<SiteProvider content={defaultSiteContent}><App/></SiteProvider>);
 `,resolveDir:process.cwd(),loader:'tsx'},bundle:true,write:false,platform:'browser',jsx:'automatic',plugins:[{name:'next-local-stubs',setup(b){
 b.onResolve({filter:/^next\/(link|image|navigation)$/},args=>({path:args.path,namespace:'fixture'}))
 b.onResolve({filter:/pwa-registration$/},()=>({path:'pwa',namespace:'fixture'}))
 b.onLoad({filter:/.*/,namespace:'fixture'},({path})=>({loader:'tsx',resolveDir:process.cwd(),contents:path==='pwa'?`export function PwaRegistration(){return null}`:path.endsWith('navigation')?`export const usePathname=()=>location.pathname;export const useRouter=()=>({push:url=>location.assign(url),replace:url=>location.replace(url)});export const useSearchParams=()=>new URLSearchParams(location.search);`:path.endsWith('image')?`export default function Image({priority,unoptimized,fill,...props}){return <img {...props}/>}`:`export default function Link({href,children,prefetch,...props}){return <a href={href} {...props}>{children}</a>}`}))
 }}]})
const fonts=new Map([
 ['inter-400','node_modules/@fontsource/inter/files/inter-latin-400-normal.woff2'],
 ['inter-600','node_modules/@fontsource/inter/files/inter-latin-600-normal.woff2'],
 ['manrope-800','node_modules/@fontsource/manrope/files/manrope-latin-800-normal.woff2'],
 ['cairo-400','node_modules/@fontsource/cairo/files/cairo-arabic-400-normal.woff2'],
 ['cairo-700','node_modules/@fontsource/cairo/files/cairo-arabic-700-normal.woff2'],
])
const fontCss=`@font-face{font-family:QAInter;src:url('/qa-fonts/inter-400.woff2');font-weight:400}@font-face{font-family:QAInter;src:url('/qa-fonts/inter-600.woff2');font-weight:600}@font-face{font-family:QAManrope;src:url('/qa-fonts/manrope-800.woff2');font-weight:800}@font-face{font-family:QACairo;src:url('/qa-fonts/cairo-400.woff2');font-weight:400}@font-face{font-family:QACairo;src:url('/qa-fonts/cairo-700.woff2');font-weight:700}:root{--font-body:QAInter;--font-display:QAManrope;--font-arabic:QACairo}`
const css=fontCss+'\n'+['app/globals.css','app/ui/design.css','app/ui/shell.css','app/ui/home.css','app/ui/catalogue.css','app/ui/vehicle.css','app/ui/booking.css','app/ui/documents.css','app/ui/secondary.css'].map(p=>readFileSync(p,'utf8')).join('\n')
const publicRoot=resolve('public')+sep
createServer(async(req,res)=>{
 const url=new URL(req.url,`http://127.0.0.1:${port}`)
 const json=(data,status=200)=>{res.statusCode=status;res.setHeader('Content-Type','application/json');res.end(JSON.stringify(data))}
 if(url.pathname==='/bundle.js'){res.setHeader('Content-Type','text/javascript');return res.end(bundle.outputFiles[0].text)}
 if(url.pathname==='/style.css'){res.setHeader('Content-Type','text/css');return res.end(css)}
 if(url.pathname.startsWith('/qa-fonts/')){const font=fonts.get(url.pathname.slice(10).replace(/\.woff2$/,''));if(!font)return json({},404);res.setHeader('Content-Type','font/woff2');return res.end(readFileSync(font))}
 if(url.pathname==='/api/reservations'&&req.method==='POST'){
  let bytes=0;for await(const chunk of req){bytes+=chunk.length;if(bytes>20000)return json({message:'Fixture body too large'},413)}
  syntheticSubmissions++
  return json({reservationId:'00000000-0000-4000-8000-000000000111',publicToken:'LOCAL-ONLY-NOT-A-TOKEN',reference:'LOCAL-RESPONSIVE-NO-RECORD',holdExpiresAt:new Date(Date.now()+900000).toISOString(),checkoutMethod:'pay_later',payment:{mode:'deposit',amountDh:0,currency:'MAD'}},201)
 }
 if(!['GET','HEAD'].includes(req.method)){writes++;return json({message:'LOCAL TEST — submissions blocked'},405)}
 if(url.pathname==='/stats'){res.setHeader('Content-Type','text/html');return res.end('<h1>LOCAL test stats</h1><p>Blocked unrelated writes: '+writes+'</p><p>In-memory fake submissions: '+syntheticSubmissions+'</p><p>Hosted writes: 0 (no forwarding exists)</p>')}
 // Editorial fallback is deliberate; never request the real operational API.
 if(url.pathname==='/api/vehicles')return json({message:'Synthetic fallback'},503)
 if(url.pathname==='/api/availability')return json({pickupAt:url.searchParams.get('pickupAt'),returnAt:url.searchParams.get('returnAt'),availability:{'hyundai-accent':true,'dacia-duster':true,'dacia-logan':true,'renault-express':true,'volkswagen-golf':true,'peugeot-208':true,'hyundai-tucson':true,'volkswagen-touareg':true}})
 const asset=resolve('public','.'+decodeURIComponent(url.pathname))
 if(asset.startsWith(publicRoot)&&existsSync(asset)){res.setHeader('Content-Type',asset.endsWith('.svg')?'image/svg+xml':asset.endsWith('.webp')?'image/webp':'image/jpeg');return res.end(readFileSync(asset))}
 res.setHeader('Content-Type','text/html');res.end('<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/style.css"></head><body><div id="root"></div><script src="/bundle.js"></script></body></html>')
}).listen(port,'127.0.0.1',()=>console.log(`LOCAL synthetic mobile UI: http://127.0.0.1:${port}; synthetic result only, no hosted writes`))
