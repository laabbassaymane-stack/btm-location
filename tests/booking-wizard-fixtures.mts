import {mkdirSync,writeFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {defaultSiteContent} from '../lib/site-content'
import {dictionary} from '../lib/i18n'
import {estimate,money} from '../lib/rental'
const content=structuredClone(defaultSiteContent),vehicle=content.vehicles[0]
vehicle.gallery=[vehicle.image,'/fleet/golf.jpeg','/fleet/tucson.jpeg']
const trip={start:'2026-05-01T10:00',end:'2026-05-08T10:00',pickup:'agency',dropoff:'agency',address:''}
const rows=content.vehicles.map(v=>({slug:v.slug,brand:v.brand,model:v.model,category:v.category,transmission:v.transmission==='Automatique'?'automatic':'manual',fuel:v.fuel==='Diesel'?'diesel':v.fuel==='Essence'?'gasoline':'hybrid',seats:v.seats,doors:v.doors,luggage:v.luggage,air_conditioning:v.airConditioning,daily_rate:v.price,security_deposit:v.deposit,included_km:v.includedKm,extra_km_rate:v.extraKm,image_url:v.image,description_fr:v.description.fr,description_en:v.description.en,description_ar:v.description.ar,conditions_fr:v.conditions.fr,conditions_en:v.conditions.en,conditions_ar:v.conditions.ar,status:'active'}))
mkdirSync('tmp/wizard-local',{recursive:true})
const db=new DatabaseSync('tmp/wizard-local/btm-content.sqlite')
db.exec('CREATE TABLE IF NOT EXISTS cms_content(id INTEGER PRIMARY KEY,data TEXT NOT NULL,revision INTEGER NOT NULL,updated_at TEXT NOT NULL)')
db.prepare('INSERT OR REPLACE INTO cms_content VALUES (1,?,1,?)').run(JSON.stringify(content),new Date().toISOString());db.close()
writeFileSync('tmp/wizard-fixtures.json',JSON.stringify({dictionary,vehicle,vehicles:content.vehicles,content,rows,trip,expected:estimate(vehicle,trip,[],content),scenarioExpected:estimate(vehicle,{...trip,pickup:'delivery',dropoff:'airport',address:'QA address'},[content.rentalOptions[0].id],content),scenarioMoney:money(estimate(vehicle,{...trip,pickup:'delivery',dropoff:'airport',address:'QA address'},[content.rentalOptions[0].id],content).total),expectedMoney:money(estimate(vehicle,trip,[],content).total),dailyMoney:money(vehicle.price),excessMoney:money(vehicle.deposit)}))
