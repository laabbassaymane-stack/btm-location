import {spawnSync} from 'node:child_process'
import {readFileSync,writeFileSync} from 'node:fs'
const base=process.env.UI_REVIEW_BASE||'http://127.0.0.1:3000'
const pages=[['home','/'],['catalogue','/vehicules'],['vehicle','/vehicules/hyundai-accent'],['booking','/reservation?vehicle=hyundai-accent']]
const scores=[]
for(const [name,path] of pages){
 const report=`output/redesign-ui/lighthouse-${name}.json`
 const run=spawnSync(process.execPath,['node_modules/lighthouse/cli/index.js',`${base}${path}`,'--chrome-path=C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','--chrome-flags=--headless --no-sandbox','--only-categories=performance,accessibility,best-practices,seo','--output=json',`--output-path=${report}`,'--quiet'],{encoding:'utf8',windowsHide:true})
 if(run.status!==0)throw new Error(run.stderr||'Lighthouse failed')
 const data=JSON.parse(readFileSync(report,'utf8'))
 const row={page:name,...Object.fromEntries(Object.entries(data.categories).map(([key,value])=>[key,Math.round(value.score*100)]))}
 scores.push(row);console.log(JSON.stringify(row))
}
writeFileSync('output/redesign-ui/lighthouse-scores.json',JSON.stringify({environment:'Local optimized production build, mobile simulation, no simultaneous browser test. Scores are not a production guarantee.',scores},null,2))
