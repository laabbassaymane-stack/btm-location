export const contractFields = {
  vehicleName:'Marque / modèle du véhicule remis', registration:'Immatriculation du véhicule remis',
  insuranceExcess:'Franchise assurance (DH)', partnerAgency:'Agence partenaire (si véhicule extérieur)',
  partnerContact:'Contact de l’agence partenaire', partnerAuthorization:'Référence de l’autorisation de mise à disposition',
  driverAddress:'Adresse du 1er conducteur', driverNationality:'Nationalité', driverBirthPlace:'Lieu de naissance', driverBirthDate:'Date de naissance',
  driverIdentity:'CIN N°', driverIdentityPlace:'CIN délivrée à', driverIdentityExpiry:'Expiration CIN',
  driverPassport:'Passeport N°', driverPassportDate:'Délivrance passeport', driverPassportExpiry:'Expiration passeport',
  driverLicense:'Permis N°', driverLicenseDate:'Délivrance permis', driverLicenseExpiry:'Expiration permis',
  secondName:'Nom et prénom du 2ème conducteur', secondAddress:'Adresse du 2ème conducteur', secondPhone:'Téléphone du 2ème conducteur',
  secondNationality:'Nationalité du 2ème conducteur', secondBirthPlace:'Lieu de naissance du 2ème conducteur', secondBirthDate:'Date de naissance du 2ème conducteur',
  secondIdentity:'CIN N° du 2ème conducteur', secondIdentityPlace:'CIN délivrée à (2ème conducteur)', secondIdentityExpiry:'Expiration CIN (2ème conducteur)',
  secondPassport:'Passeport N° du 2ème conducteur', secondPassportDate:'Délivrance passeport (2ème conducteur)', secondPassportExpiry:'Expiration passeport (2ème conducteur)',
  secondLicense:'Permis N° du 2ème conducteur', secondLicenseDate:'Délivrance permis (2ème conducteur)', secondLicenseExpiry:'Expiration permis (2ème conducteur)',
  extension1:'Prolongation 1 : date et heure', extension2:'Prolongation 2 : date et heure',
  departureKm:'Km départ', returnKm:'Km retour', fuel:'Carburant (0, 1/4, 1/2, 3/4, 4/4)',
  vehicleCondition:'État du véhicule / dommages constatés', accessories:'Accessoires remis',
  advance1:'Avance 1 (DH)', balance1:'Reste 1 (DH)', paymentDate1:'Date règlement 1',
  advance2:'Avance 2 (DH)', balance2:'Reste 2 (DH)', paymentDate2:'Date règlement 2',
  advance3:'Avance 3 (DH)', balance3:'Reste 3 (DH)', paymentDate3:'Date règlement 3',
} as const
export const contractPaperFields = {authorization:'Autorisation',insurance:'Assurance',registrationCard:'Carte grise',technicalInspection:'Visite technique',roadTax:'Vignette',accessoriesChecked:'Accessoires'} as const
export type ContractDetails = Partial<Record<keyof typeof contractFields,string>> & Partial<Record<keyof typeof contractPaperFields,boolean>>
export const internalContractFields = new Set<string>(['partnerAgency','partnerContact','partnerAuthorization'])
export const clientContractFields = Object.fromEntries(Object.entries(contractFields).filter(([key])=>!internalContractFields.has(key))) as Partial<typeof contractFields>
export const contractLocationLabels:Record<string,string> = {
  agency:'Agence à Casablanca',
  airport:'Aéroport Mohammed V',
  delivery:'Livraison à une adresse',
}
export function contractLocationLabel(value:string){return contractLocationLabels[value]??value}
export function clientContractDetails(details:ContractDetails):ContractDetails {
  return Object.fromEntries(Object.entries(details).filter(([key])=>!internalContractFields.has(key)))
}
export function validateContractDetails(value:unknown):ContractDetails {
  if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('Données du contrat invalides.')
  const input=value as Record<string,unknown>,output:ContractDetails={}
  for(const key of Object.keys(input))if(!Object.hasOwn(contractFields,key)&&!Object.hasOwn(contractPaperFields,key))throw new Error('Champ du contrat inconnu.')
  for(const key of Object.keys(contractFields) as (keyof typeof contractFields)[]){const v=input[key];if(v===undefined)continue;if(typeof v!=='string'||v.length>500)throw new Error('Champ du contrat invalide.');output[key]=v.trim()}
  for(const key of Object.keys(contractPaperFields) as (keyof typeof contractPaperFields)[]){const v=input[key];if(v===undefined)continue;if(typeof v!=='boolean')throw new Error('Document remis invalide.');output[key]=v}
  for(const key of ['insuranceExcess','departureKm','returnKm','advance1','balance1','advance2','balance2','advance3','balance3'] as const){const v=output[key];if(v&&(!/^\d+(\.\d{1,2})?$/.test(v)||!Number.isFinite(Number(v))))throw new Error('Les montants et kilométrages doivent être positifs.')}
  if(output.fuel&&!['0','1/4','1/2','3/4','4/4'].includes(output.fuel))throw new Error('Niveau de carburant invalide.')
  if(output.partnerAgency&&(!output.vehicleName||!output.registration||!output.partnerAuthorization))throw new Error('Précisez le véhicule partenaire, son immatriculation et son autorisation.')
  return output
}

export const MIN_LICENSE_YEARS = 2
export function missingContractDetails(d:ContractDetails={},now=new Date(),returnAt?:string,pickupAt?:string,requireSecond=false):string[]{
 const missing:string[]=[],today=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Casablanca',year:'numeric',month:'2-digit',day:'2-digit'}).format(now)
 const returnDate=returnAt?new Date(returnAt):null
 const requiredThrough=returnDate&&Number.isFinite(returnDate.getTime())?new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Casablanca',year:'numeric',month:'2-digit',day:'2-digit'}).format(returnDate):today
 function expiry(value:string|undefined,label:string){if(!value){missing.push(label);return}const m=value.match(/^(\d{2})[/.](\d{2})[/.](\d{4})$/),iso=m?m[3]+'-'+m[2]+'-'+m[1]:value;if(!/^\d{4}-\d{2}-\d{2}$/.test(iso)||!Number.isFinite(Date.parse(iso))||new Date(iso).toISOString().slice(0,10)!==iso)missing.push(label+' (date invalide)');else if(iso<today)missing.push(label+' (document expiré)')}
 function rentalExpiry(value:string|undefined,label:string){
  const before=missing.length
  expiry(value,label)
  if(missing.length!==before||!value)return
  const match=value.match(/^(\d{2})[/.](\d{2})[/.](\d{4})$/),iso=match?`${match[3]}-${match[2]}-${match[1]}`:value
  if(iso<requiredThrough)missing.push(label+' (doit couvrir la date de retour)')
 }
 function licenceSeniority(value:string|undefined,label:string){
  if(!value){missing.push(label);return}
  const match=value.match(/^(\d{2})[/.](\d{2})[/.](\d{4})$/),iso=match?`${match[3]}-${match[2]}-${match[1]}`:value
  if(!/^\d{4}-\d{2}-\d{2}$/.test(iso)||!Number.isFinite(Date.parse(iso))||new Date(iso).toISOString().slice(0,10)!==iso){missing.push(label+' (date invalide)');return}
  const departure=pickupAt?new Date(pickupAt):now
  const day=Number.isFinite(departure.getTime())?new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Casablanca',year:'numeric',month:'2-digit',day:'2-digit'}).format(departure):today
  // Compare calendar years, not 730 days (leap years must not change the rule).
  const anniversary=`${Number(iso.slice(0,4))+MIN_LICENSE_YEARS}${iso.slice(4)}`
  if(anniversary>day)missing.push(label+' (ancienneté minimale de 2 ans au départ)')
 }
 if(!d.driverIdentity&&!d.driverPassport)missing.push('CIN ou passeport du conducteur')
 if(!d.driverLicense)missing.push('Numéro du permis du conducteur')
 rentalExpiry(d.driverLicenseExpiry,'Expiration du permis du conducteur')
 licenceSeniority(d.driverLicenseDate,'Délivrance du permis du conducteur')
 if(d.insuranceExcess===undefined||d.insuranceExcess==='')missing.push('Montant de la franchise assurance')
 if(requireSecond||d.secondName||d.secondLicense||d.secondLicenseDate||d.secondLicenseExpiry){if(!d.secondName)missing.push('Nom du 2ème conducteur');if(!d.secondIdentity&&!d.secondPassport)missing.push('CIN ou passeport du 2ème conducteur');if(!d.secondLicense)missing.push('Permis du 2ème conducteur');rentalExpiry(d.secondLicenseExpiry,'Expiration du permis du 2ème conducteur');licenceSeniority(d.secondLicenseDate,'Délivrance du permis du 2ème conducteur')}
 return missing
}
