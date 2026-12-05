export const PDF_MAX_BYTES = 10 * 1024 * 1024;
export const DOCUMENT_LIMIT = 20;
export async function validateVehiclePdf(file) {
  if (!file || !/\.pdf$/i.test(file.name || '') || (file.type && file.type !== 'application/pdf')) throw new Error('Selecciona un archivo PDF.');
  if (!file.size || file.size > PDF_MAX_BYTES) throw new Error('El PDF debe pesar entre 1 byte y 10 MB.');
  const bytes = new Uint8Array(await file.slice(0, 5).arrayBuffer());
  if (String.fromCharCode(...bytes) !== '%PDF-') throw new Error('El archivo no contiene un PDF válido.');
}
export function documentDownloadName(name) {
  const clean = String(name || 'documento.pdf').replace(/[\\/\u0000-\u001f]/g, '_').slice(0, 180);
  return /\.pdf$/i.test(clean) ? clean : clean + '.pdf';
}
