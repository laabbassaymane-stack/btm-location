// Real Next.js UI behind a synthetic HTTP boundary. Never forwards mutations.
// Start Next on 3142 separately; generate wizard-fixtures.json first.
import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
const fixture=JSON.parse(readFileSync('tmp/wizard-fixtures.json','utf8'))
let mode='fail',checks=0,posts=0
const banner=`<aside style="padding:12px;background:#fff2b8;color:#111;font:14px sans-serif" aria-label="Test fixture"><strong>TEST ONLY — synthetic availability and submissions; no database writes.</strong><div>${['fail','available','unavailable','missing'].map(value=>`<button type="button" onclick="fetch('/qa-mode',{method:'PUT',body:'${value}'}).then(()=>document.getElementById('qa-status').textContent='TEST mode: ${value}')">TEST ${value}</button>`).join('')}</div><p id="qa-status">TEST mode: fail</p></aside>`
createServer(async(req,res)=>{
 const url=new URL(req.url,'http://127.0.0.1:3143')
 const json=(value,status=200)=>{res.statusCode=status;res.setHeader('Content-Type','application/json');res.setHeader('Cache-Control','no-store');res.end(JSON.stringify(value))}
 if(url.pathname==='/qa-mode'&&req.method==='PUT'){
  let text='';for await(const chunk of req)text+=chunk
  if(!['fail','available','unavailable','missing'].includes(text))return json({},400)
  mode=text;console.log('TEST MODE',mode);return json({mode})
 }
 if(url.pathname==='/qa-status')return json({mode,checks,posts})
 if(url.pathname==='/api/vehicles')return json(fixture.vehicles)
 if(url.pathname==='/api/availability'){
  checks++;console.log('TEST AVAILABILITY',checks,mode,url.search)
  if(mode==='fail')return json({message:'Synthetic availability failure'},503)
  return json({pickupAt:url.searchParams.get('pickupAt'),returnAt:url.searchParams.get('returnAt'),availability:mode==='missing'?{}:Object.fromEntries(fixture.vehicles.map(v=>[v.slug,mode==='available']))})
 }
 if(url.pathname==='/api/reservations'&&req.method==='POST'){
  let text='';for await(const chunk of req)text+=chunk
  const body=JSON.parse(text);posts++;console.log('TEST SUBMISSION',posts,body.pickupAt,body.returnAt)
  return json({reservationId:'00000000-0000-4000-8000-000000000111',publicToken:'TEST-NO-ACCESS',reference:'TEST-CLIENT-INTEGRATION',checkoutMethod:'pay_later',holdExpiresAt:new Date(Date.now()+900000).toISOString(),payment:{mode:body.paymentMode,amountDh:0,currency:'MAD'}},201)
 }
 if(!['GET','HEAD'].includes(req.method)){console.log('TEST BLOCKED MUTATION',req.method,url.pathname);return json({message:'Test writes disabled'},405)}
 try {
  const response=await fetch('http://127.0.0.1:3142'+url.pathname+url.search,{method:req.method,redirect:'manual'})
  res.statusCode=response.status
  for(const [name,value] of response.headers)if(!['content-length','content-encoding','transfer-encoding','connection'].includes(name))res.setHeader(name,value)
  if(response.headers.get('content-type')?.includes('text/html')){
   res.setHeader('Cache-Control','no-store');res.end((await response.text()).replace('<body','<body').replace(/(<body[^>]*>)/,'$1'+banner))
  }else res.end(Buffer.from(await response.arrayBuffer()))
 } catch(error){console.error('Local UI unavailable:',error.message);json({message:'Local UI unavailable'},502)}
}).listen(3143,'127.0.0.1',()=>console.log('TEST UI http://127.0.0.1:3143 — synthetic responses, never live agency writes'))
