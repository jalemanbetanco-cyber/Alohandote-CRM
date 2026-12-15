// Encode the original Unicode message exactly once. Desktop opens WhatsApp Web
// directly; mobile keeps the app handoff. No text/transliteration replacements.
export function guideWhatsAppUrl(message,userAgent=globalThis.navigator?.userAgent||''){
 const mobile=/Android|iPhone|iPad|iPod|Mobile/i.test(userAgent);
 return `${mobile?'https://wa.me/':'https://web.whatsapp.com/send'}?text=${encodeURIComponent(String(message??''))}`;
}
