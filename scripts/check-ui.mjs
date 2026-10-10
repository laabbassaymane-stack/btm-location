import {spawnSync} from 'node:child_process'
import {mkdirSync,writeFileSync} from 'node:fs'
const label=process.argv[2]||'ui'
mkdirSync('tmp/redesign-checks',{recursive:true})
const checks=[
 ['build',['node_modules/next/dist/bin/next','build','--webpack']],
 ['lint',['node_modules/eslint/bin/eslint.js','app/layout.tsx','app/reservation','components/site-shell.tsx','components/public-pages.tsx','components/shared.tsx','components/info-pages.tsx','components/booking-page.tsx','components/contract-signing.tsx','tailwind.config.ts']],
 ['tests',['node_modules/tsx/dist/cli.mjs','--test','tests/*.test.ts']],
]
for(const [name,args] of checks){
 const result=spawnSync(process.execPath,args,{encoding:'utf8',windowsHide:true})
 const log=(result.stdout||'')+(result.stderr||'')
 writeFileSync(`tmp/redesign-checks/${label}-${name}.log`,log)
 console.log(`${label} ${name}: ${result.status===0?'PASS':'FAIL'}`)
 if(result.status!==0){console.log(log.slice(-7000));process.exit(result.status||1)}
}
