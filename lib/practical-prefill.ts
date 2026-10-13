import type {ContractDetails} from './contract-details'
import type {OperationsCatalog} from './operations'

export function remainingAmountInput(required:number,received:number,pending:number){
 if(![required,received,pending].every(Number.isFinite))return ''
 const cents=Math.max(0,Math.round(required*100)-Math.round(received*100)-Math.round(pending*100))
 return cents>0?(cents/100).toFixed(2):''
}
export function expenseFleetVehicle(reservation:OperationsCatalog['reservations'][number]){
 // An allocated outside car must not attribute expenses to the freed fleet car.
 return reservation.partner_operation_id?'':reservation.vehicle_id
}
const driverKeys=['driverAddress','driverNationality','driverBirthPlace','driverBirthDate','driverIdentity','driverIdentityPlace','driverIdentityExpiry','driverPassport','driverPassportDate','driverPassportExpiry','driverLicense','driverLicenseDate','driverLicenseExpiry'] as const
export function driverPrefill(saved:ContractDetails,previous:ContractDetails){
 const reused:ContractDetails={}
 for(const key of driverKeys)if(!saved[key]?.trim()&&previous[key]?.trim())reused[key]=previous[key]
 return reused
}
