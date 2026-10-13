// Prints reviewed data for apply_patch; never writes files or runs remote code.
import {createHash} from 'node:crypto'
const source='https://raw.githubusercontent.com/moment/moment-timezone/fe4e8522a78d167aba3e38b4c72c057152e85e17/data/packed/latest.json'
const response=await fetch(source)
if(!response.ok)throw new Error(`Timezone data fetch failed: ${response.status}`)
const data=await response.json()
if(data.version!=='2026e')throw new Error('Unexpected timezone data version')
const packed=data.zones.find(zone=>zone.startsWith('Africa/Casablanca|'))
if(!packed)throw new Error('Missing Casablanca zone')
const parts=packed.split('|'),digits='0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWX'
function base60(value){
 const sign=value.startsWith('-')?-1:1
 const [whole,fraction='']=value.replace(/^-/,'').split('.')
 let result=0,scale=1
 for(const char of whole)result=result*60+digits.indexOf(char)
 for(const char of fraction){scale/=60;result+=digits.indexOf(char)*scale}
 return sign*result
}
const offsets=parts[2].split(' ').map(value=>Math.round(-base60(value)*60))
let time=0
const untils=parts[4].split(' ').map(value=>{time+=base60(value)*60_000;return Math.round(time)})
untils.push(null)
const offsetSeconds=[...parts[3]].map(index=>offsets[base60(index)])
if(untils.length!==offsetSeconds.length||untils.slice(0,-1).some((value,index)=>index>0&&value<=untils[index-1]))throw new Error('Invalid transition data')
console.log(JSON.stringify({zone:'Africa/Casablanca',version:data.version,source,
 packedSha256:createHash('sha256').update(packed).digest('hex'),untils,offsetSeconds},null,2))
