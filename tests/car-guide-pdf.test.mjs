import test from "node:test";
import assert from "node:assert/strict";
import { CAR_GUIDE_POLICY_METADATA, validateCarGuidePolicyUpload, isCarGuidePolicyPdfUrl, carGuideBluetoothName, normalizeCarGuide } from "../src/modules/guides/carGuide.mjs";

test("la póliza adjunta conserva tamaño, cabecera PDF y descarga directa", async () => {
  await validateCarGuidePolicyUpload(new Blob(["%PDF-1.7\n"]));
  await assert.rejects(validateCarGuidePolicyUpload(new Blob(["<html>Error</html>"], {type:"application/pdf"})), /PDF válido/);
  await assert.rejects(validateCarGuidePolicyUpload(new Blob([new Uint8Array(5 * 1024 * 1024 + 1)])), /5 MB/);
  assert.deepEqual(CAR_GUIDE_POLICY_METADATA, {
    contentType:"application/pdf",
    contentDisposition:'attachment; filename="Poliza-Alohandote.pdf"',
  });
});
test("distingue URLs de póliza de la ficha web y conserva el campo público existente", () => {
  const url = "https://firebasestorage.googleapis.com/v0/b/example/o/digital-guides%2Fcars-id%2Fdocumento.pdf?alt=media&token=prueba";
  assert.equal(isCarGuidePolicyPdfUrl(url), true);
  assert.equal(normalizeCarGuide({policyUrl:url}).policyUrl, url);
  assert.equal(isCarGuidePolicyPdfUrl("https://example.org/ficha?pdf=uno.pdf"), false);
  assert.equal(isCarGuidePolicyPdfUrl("http://example.org/doc.pdf"), false);
});
test("omite el nombre de radio N/A sin cambiar nombres válidos", () => {
  assert.equal(carGuideBluetoothName("N/A"), "");
  assert.equal(carGuideBluetoothName("No aplica"), "");
  assert.equal(carGuideBluetoothName("Radio Bluetooth"), "Radio Bluetooth");
});
