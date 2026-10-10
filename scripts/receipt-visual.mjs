import {build} from 'esbuild'
import {createRequire} from 'node:module'
import {writeFileSync,mkdirSync} from 'node:fs'
import {renderToStaticMarkup} from 'react-dom/server'
const require=createRequire(import.meta.url)
mkdirSync('tmp/redesign-checks',{recursive:true})
// Render the actual server page against an isolated read-only database stub.
// No production customer, payment or contract is read or created.
await build({entryPoints:['app/reservation/recu/page.tsx'],outfile:'tmp/redesign-checks/receipt-fixture.cjs',bundle:true,platform:'node',format:'cjs',packages:'external',jsx:'automatic',plugins:[{name:'visual-fixture',setup(builder){
 builder.onResolve({filter:/supabase\/admin$/},()=>({path:'db',namespace:'fixture'}))
 builder.onLoad({filter:/.*/,namespace:'fixture'},()=>({contents:`export function createAdminClient(){return {from(table){return {select(){return this},eq(){return this},async maybeSingle(){return {data:{id:'ui-fixture',booking_reference:'DEMO-UI-RECEIPT',pickup_at:'2026-11-01T10:00:00Z',return_at:'2026-11-05T10:00:00Z',total_amount:1560,status:'pending',customer:{full_name:'Client de démonstration'},vehicle:{brand:'Hyundai',model:'Accent'}},error:null}},async order(){return {data:[{amount:1560,direction:'payment',status:'completed',external_reference:'DEMO-UI-PAYMENT',received_at:'2026-10-10T12:00:00Z',provider:'demo'}],error:null}}}}}}`}))
}}]})
const component=require('../tmp/redesign-checks/receipt-fixture.cjs').default
const markup=renderToStaticMarkup(await component({searchParams:Promise.resolve({reservation:'ui-fixture',token:'ui-fixture'})}))
const html=await (await fetch(`${process.env.UI_REVIEW_BASE||'http://127.0.0.1:3000'}/conditions`)).text()
const classes=html.match(/<html[^>]*class="([^"]*)"/)?.[1]||''
const links=[...html.matchAll(/<link[^>]*>/g)].map(m=>m[0]).filter(link=>link.includes('stylesheet')||link.includes('font')).join('')
writeFileSync('tmp/redesign-checks/receipt.html',`<!doctype html><html lang="fr" class="${classes}"><head><meta charset="utf-8">${links}</head><body><div class="public-surface">${markup}</div></body></html>`)
console.log('Read-only receipt rendering ready.')
