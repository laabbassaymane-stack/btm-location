export const partnerProtectedFields=['reservationId','vehicleName','registration','insuranceExcess','partnerAgency','partnerAuthorization','insuranceReference','insuranceExpiry','startAt','endAt'] as const
export function partnerPublicVehicle(value:unknown):{vehicleName:string;registration:string;insuranceExcess:string}|null{
 if(!value||typeof value!=='object'||Array.isArray(value))return null
 const d=value as Record<string,unknown>
 if(typeof d.vehicleName!=='string'||typeof d.registration!=='string')return null
 return{vehicleName:d.vehicleName,registration:d.registration,insuranceExcess:String(d.insuranceExcess??'')}
}
export function partnerVehicleKey(plate:string){return plate.trim().toUpperCase().replace(/[\s/-]/g,'')}
