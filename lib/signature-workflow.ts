export function canEnterSigning(consent:boolean,missingCount:number,busy:boolean) {
  return consent && missingCount===0 && !busy
}

export function contractDateInput(value:string|undefined) {
  if(!value)return ''
  const match=value.match(/^(\d{2})[/.](\d{2})[/.](\d{4})$/)
  const iso=match?`${match[3]}-${match[2]}-${match[1]}`:value
  if(!/^\d{4}-\d{2}-\d{2}$/.test(iso)||!Number.isFinite(Date.parse(iso)))return ''
  return new Date(iso).toISOString().slice(0,10)===iso?iso:''
}

export function signatureWhatsAppUrl(signingUrl:string,reference:string) {
  const url=new URL(signingUrl)
  if(!['https:','http:'].includes(url.protocol)||url.pathname!=='/reservation/contrat'||!url.searchParams.get('reservation')||!url.searchParams.get('token'))throw new Error('Lien de signature invalide.')
  // No guessed phone/country code: staff selects the verified client in WhatsApp.
  const text=`Bonjour, voici votre contrat BTM DRIVE (${reference}) à lire et signer :\n${url.href}\nCe lien est personnel : ne le transférez pas. Contactez l’agence si une information est incorrecte.`
  return `https://wa.me/?text=${encodeURIComponent(text)}`
}
