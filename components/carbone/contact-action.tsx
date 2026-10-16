'use client'
import {MessageCircle} from 'lucide-react'
export function ContactAction({phone}:{phone:string}){
 const digits=phone.replace(/\D/g,''),international=/^0\d{9}$/.test(digits)?'212'+digits.slice(1):digits
 if(!international)return null
 return <a className="cb-row-action cb-contact-action" href={`https://wa.me/${international}`} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp"><MessageCircle size={16} aria-hidden="true"/>WhatsApp</a>
}
