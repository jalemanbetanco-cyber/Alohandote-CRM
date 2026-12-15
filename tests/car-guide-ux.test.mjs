import test from "node:test";
import assert from "node:assert/strict";
import { CAR_GUIDE_CONTACTS, CAR_GUIDE_TOW_MESSAGE, carGuideWhatsApp, carGuidePolicyPdf, normalizeCarGuide } from "../src/modules/guides/carGuide.mjs";

test("los tres contactos abren el destino correcto y solo grúa lleva su mensaje", () => {
  const tow = new URL(carGuideWhatsApp(CAR_GUIDE_CONTACTS.tow, CAR_GUIDE_TOW_MESSAGE));
  assert.equal(tow.pathname, "/584141049350");
  assert.equal(tow.searchParams.get("text"), "Hola 👋 Necesito una grúa.");
  assert.equal(carGuideWhatsApp(CAR_GUIDE_CONTACTS.commercial), "https://wa.me/584248639102");
  assert.equal(carGuideWhatsApp(CAR_GUIDE_CONTACTS.logistics), "https://wa.me/584146431415");
});

test("solo prepara archivos con cabecera PDF", async () => {
  const pdf = new Blob(["%PDF-1.7\n contenido"], {type:"application/octet-stream"});
  assert.equal(await carGuidePolicyPdf(pdf), pdf);
  await assert.rejects(carGuidePolicyPdf(new Blob(["<html>Inicia sesión</html>"], {type:"application/pdf"})), /PDF válido/);
});

test("el modelo público conserva los datos existentes e ignora archivos privados", () => {
  const data = normalizeCarGuide({ policyUrl:"https://example.org/poliza.pdf", privateFile:"privado", bluetoothPin:"0000" });
  assert.deepEqual(data, {policyUrl:"https://example.org/poliza.pdf", bluetoothPin:"0000"});
});
