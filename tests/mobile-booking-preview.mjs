// Actual public components + CSS, synthetic HTTP responses only. No hosted DB.
import {build} from 'esbuild'
import {createServer} from 'node:http'
import {readFileSync,existsSync} from 'node:fs'
import {resolve,sep} from 'node:path'
const port=3164
let writes=0
const bundle=await build({stdin:{contents:`
 import React,{useState,useEffect} from 'react';import {createRoot} from 'react-dom/client';
 import {SiteProvider,useSite} from './components/site-provider';
 import {TripFields} from './components/client/trip-fields';import {BookingPage} from './components/booking-page';
 import {defaultSiteContent} from './lib/site-content';
 import {casablancaLocalTime} from './lib/casablanca-time';
 const nativeNow=Date.now;let offset=0;Date.now=()=>nativeNow()+offset;
 function App(){const {trip,setTrip,t,setLocale}=useSite();const [ready,setReady]=useState(false);const booking=location.pathname==='/reservation';
 useEffect(()=>{const scenario=new URLSearchParams(location.search).get('case');if(scenario){const start=Date.now()+(scenario==='past'?-86400000:scenario==='future'?86400000:0);setTrip({start:casablancaLocalTime(new Date(start).toISOString()),end:casablancaLocalTime(new Date(start+3*86400000).toISOString()),pickup:'agency',dropoff:'agency',address:''})}setReady(true)},[]);
 if(!ready)return <p>Loading local fixture</p>;return <>
 <aside style={{padding:12,background:'#fff2b8',fontSize:14}}>LOCAL TEST ONLY — no agency requests or writes.<br/>
 <button onClick={()=>{offset+=180000;window.dispatchEvent(new Event('focus'))}}>TEST advance 3 minutes</button>
 <select aria-label="Test language" onChange={e=>setLocale(e.target.value)}><option value="fr">FR</option><option value="en">EN</option><option value="ar">AR</option></select></aside>
 <div className={'public-surface '+(booking?'reservation-surface':'')}>
 <header className="site-header" style={{position:'sticky',top:0,height:72,background:'#111',color:'white',display:'grid',placeItems:'center',zIndex:90}}>BTM DRIVE — LOCAL TEST</header>
 <main id="main-content">{booking?<BookingPage vehicleSlug={defaultSiteContent.vehicles[0].slug}/>:<div className="client-home" style={{padding:'24px 14px',background:'#111'}}><div className="client-home-search"><h2>{t('searchTitle')}</h2><TripFields initial={trip} action={t('clientChooseCar')} onSubmit={value=>{setTrip(value);location.assign('/reservation')}}/></div></div>}</main>
 </div></>}
 createRoot(document.getElementById('root')).render(<SiteProvider content={defaultSiteContent}><App/></SiteProvider>);
 `,resolveDir:process.cwd(),loader:'tsx'},bundle:true,write:false,platform:'browser',jsx:'automatic',plugins:[{name:'next-local-stubs',setup(b){
 b.onResolve({filter:/^next\/(link|image|navigation)$/},args=>({path:args.path,namespace:'fixture'}))
 b.onLoad({filter:/.*/,namespace:'fixture'},({path})=>({loader:'tsx',resolveDir:process.cwd(),contents:path.endsWith('navigation')?`export const usePathname=()=>location.pathname;export const useRouter=()=>({push:url=>location.assign(url),replace:url=>location.replace(url)});export const useSearchParams=()=>new URLSearchParams(location.search);`:path.endsWith('image')?`export default function Image({priority,unoptimized,fill,...props}){return <img {...props}/>}`:`export default function Link({href,children,prefetch,...props}){return <a href={href} {...props}>{children}</a>}`}))
 }}]})
const css=['app/globals.css','app/ui/design.css','app/ui/shell.css','app/ui/home.css','app/ui/catalogue.css','app/ui/vehicle.css','app/ui/booking.css','app/ui/secondary.css'].map(p=>readFileSync(p,'utf8')).join('\n')
const publicRoot=resolve('public')+sep
createServer(async(req,res)=>{
 const url=new URL(req.url,`http://127.0.0.1:${port}`)
 const json=(data,status=200)=>{res.statusCode=status;res.setHeader('Content-Type','application/json');res.end(JSON.stringify(data))}
 if(url.pathname==='/bundle.js'){res.setHeader('Content-Type','text/javascript');return res.end(bundle.outputFiles[0].text)}
 if(url.pathname==='/style.css'){res.setHeader('Content-Type','text/css');return res.end(css)}
 if(!['GET','HEAD'].includes(req.method)){writes++;return json({message:'LOCAL TEST — submissions blocked'},405)}
 if(url.pathname==='/stats'){res.setHeader('Content-Type','text/html');return res.end('<h1>LOCAL test stats</h1><p>Blocked writes: '+writes+'</p>')}
 // Editorial fallback is deliberate; never request the real operational API.
 if(url.pathname==='/api/vehicles')return json({message:'Synthetic fallback'},503)
 if(url.pathname==='/api/availability')return json({pickupAt:url.searchParams.get('pickupAt'),returnAt:url.searchParams.get('returnAt'),availability:{'hyundai-accent':true,'dacia-duster':true,'dacia-logan':true,'renault-express':true,'volkswagen-golf':true,'peugeot-208':true,'hyundai-tucson':true,'volkswagen-touareg':true}})
 const asset=resolve('public','.'+decodeURIComponent(url.pathname))
 if(asset.startsWith(publicRoot)&&existsSync(asset)){res.setHeader('Content-Type',asset.endsWith('.svg')?'image/svg+xml':asset.endsWith('.webp')?'image/webp':'image/jpeg');return res.end(readFileSync(asset))}
 res.setHeader('Content-Type','text/html');res.end('<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/style.css"></head><body><div id="root"></div><script src="/bundle.js"></script></body></html>')
}).listen(port,'127.0.0.1',()=>console.log(`LOCAL synthetic mobile UI: http://127.0.0.1:${port}; all writes blocked`))
