export function isAccountingCorrection(snapshot:unknown):boolean{
 return Boolean(snapshot&&typeof snapshot==='object'&&!Array.isArray(snapshot)&&(snapshot as Record<string,unknown>).adjustmentKind==='correction')
}
