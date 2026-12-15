export const CAR_GUIDE_MESSAGE = "Hola {huesped} 👋 Gracias por reservar tu vehículo con Alohandote · Renta Car.\n\n🚘 En tu guía encontrarás el punto de entrega, los horarios, las indicaciones de devolución y cómo conectar el radio.\n🆘 También puedes consultar cómo contactar a la grúa y solicitar tu póliza.\n\n🔗 {enlace}";
export const CAR_GUIDE_COVER_SECTION = "car-cover";
export const CAR_GUIDE_MEDIA_SECTIONS = [
  [CAR_GUIDE_COVER_SECTION, "Foto del vehículo"],
  ["arrival", "Entrega y ubicación"],
  ["car-radio", "Bluetooth y radio"],
  ["car-return", "Devolución"],
  ["other", "Referencias adicionales"],
  ["services", "Servicios adicionales"],
];
const bounds = {
  returnAddress: 400, returnMapsUrl: 2000, towPhone: 15, towWhatsApp: 15,
  supportHours: 160, policyUrl: 2000, policyInstructions: 500,
  bluetoothName: 80, bluetoothPin: 16, radioInstructions: 400,
  fuel: 80, includedKm: 100, toolsLocation: 300,
};
export function normalizeCarGuide(raw = {}, { mapsUrl = () => "", phone = () => "" } = {}) {
  const source = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const output = {};
  for (const [key, max] of Object.entries(bounds)) {
    let value = typeof source[key] === "string" ? source[key].trim() : "";
    if (key === "returnMapsUrl") value = mapsUrl(value);
    if (key === "towPhone" || key === "towWhatsApp") {
      const digits = value.replace(/\D/g, "");
      value = phone(/^04\d{9}$/.test(digits) ? "58" + digits.slice(1) : digits);
    }
    if (key === "policyUrl") {
      try {
        const url = new URL(value);
        value = url.protocol === "https:" && !url.username && !url.password ? url.href : "";
      } catch {
        value = "";
      }
    }
    const isUrl = key === "returnMapsUrl" || key === "policyUrl";
    if (value && (!isUrl || value.length <= max)) output[key] = value.slice(0, max);
  }
  return output;
}
export function carGuideValidation(raw = {}, helpers) {
  const safe = normalizeCarGuide(raw, helpers);
  if (raw?.returnMapsUrl && !safe.returnMapsUrl) return { section: "arrival", message: "Revisa el enlace de Google Maps de devolución." };
  if (raw?.towPhone && !safe.towPhone) return { section: "assistance", message: "Revisa el teléfono de la grúa. Incluye el código de país." };
  if (raw?.policyUrl && !safe.policyUrl) return { section: "assistance", message: "El enlace público de la póliza o ficha debe comenzar con https://." };
  return null;
}
export function carGuideMessageTemplate(value, legacyLodgingTemplate) {
  const stored = typeof value === "string" ? value.trim() : "";
  return !stored || stored === legacyLodgingTemplate ? CAR_GUIDE_MESSAGE : stored;
}

export const CAR_GUIDE_CONTACTS = {
  tow: "584141049350",
  commercial: "584248639102",
  logistics: "584146431415",
};

export const CAR_GUIDE_TOW_MESSAGE = "Hola 👋 Necesito una grúa.";

export function carGuideWhatsApp(number, message = "") {
  return "https://wa.me/" + number + (message ? "?text=" + encodeURIComponent(message) : "");
}

export async function carGuidePolicyPdf(blob) {
  const signature = await blob.slice(0, 5).text();
  if (signature !== "%PDF-") throw new Error("Selecciona un archivo PDF válido.");
  return blob;
}

export const CAR_GUIDE_POLICY_MAX_BYTES = 5 * 1024 * 1024;
export const CAR_GUIDE_POLICY_METADATA = {
  contentType: "application/pdf",
  contentDisposition: 'attachment; filename="Poliza-Alohandote.pdf"',
};

export async function validateCarGuidePolicyUpload(file) {
  if (file.size > CAR_GUIDE_POLICY_MAX_BYTES) throw new Error("La póliza no debe superar 5 MB.");
  await carGuidePolicyPdf(file);
}

export function isCarGuidePolicyPdfUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && /\.pdf$/i.test(decodeURIComponent(url.pathname));
  } catch {
    return false;
  }
}

export function carGuideBluetoothName(value) {
  const name = (value || "").trim();
  return /^(n\s*[/.]?\s*a\.?|no aplica|[-–—])$/i.test(name) ? "" : name;
}


export function carGuideCoverPhoto(media) {
  return media.find(item => item.section === CAR_GUIDE_COVER_SECTION && item.kind === "image");
}

export function carGuideSetCover(media, url) {
  return [
    {kind:"image", url, caption:"", section:CAR_GUIDE_COVER_SECTION},
    ...media.filter(item => item.section !== CAR_GUIDE_COVER_SECTION),
  ];
}
