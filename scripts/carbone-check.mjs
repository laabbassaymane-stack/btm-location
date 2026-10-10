import {spawnSync} from 'node:child_process'
import {mkdirSync,writeFileSync} from 'node:fs'
const [name,...files]=process.argv.slice(2)
mkdirSync('output/carbone/checks',{recursive:true})
const checks=[['build',['node_modules/next/dist/bin/next','build','--webpack']],['lint',['node_modules/eslint/bin/eslint.js',...files]],['contracts',['node_modules/tsx/dist/cli.mjs','--test','tests/*.test.ts']],['operations',['tests/operations.integration.mjs']],['signatures',['tests/signatures.integration.mjs']],['partners',['tests/partner-assignment.integration.mjs']]]
for(const [label,args] of checks){
 console.log(`${name}: ${label}...`)
 const r=spawnSync(process.execPath,args,{encoding:'utf8',maxBuffer:8e6})
 writeFileSync(`output/carbone/checks/${name}-${label}.log`,(r.stdout??'')+(r.stderr??''))
 if(r.status!==0){console.error(r.stdout,r.stderr);process.exit(r.status??1)}
 console.log(`${name}: ${label} PASS`)
}
