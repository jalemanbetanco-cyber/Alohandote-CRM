import test from "node:test";
import assert from "node:assert/strict";
import { CAR_GUIDE_MESSAGE, normalizeCarGuide, carGuideValidation, carGuideMessageTemplate } from "../src/modules/guides/carGuide.mjs";

const helpers = {
  phone: value => /^[1-9]\d{7,14}$/.test(value) ? value : "",
  mapsUrl: value => value.startsWith("https://maps.app.goo.gl/") ? value : "",
};

test("conserva los ceros del PIN y normaliza por separado llamada y WhatsApp", () => {
  assert.deepEqual(normalizeCarGuide({ bluetoothPin: " 0000 ", towPhone: "0424-1112233", towWhatsApp: "+58 414 555 1234" }, helpers), {
    bluetoothPin: "0000", towPhone: "584241112233", towWhatsApp: "584145551234",
  });
});
test("las guías que ya existen pueden abrir sin datos nuevos", () => {
  assert.deepEqual(normalizeCarGuide(undefined, helpers), {});
  assert.deepEqual(normalizeCarGuide(null, helpers), {});
  assert.equal(carGuideValidation(null, helpers), null);
});
test("filtra campos privados y rechaza URL con credenciales", () => {
  assert.deepEqual(normalizeCarGuide({ policyUrl: "https://usuario:clave@example.com/seguro", policyPdf: "privado", renterName: "Cliente", returnMapsUrl: "https://maps.app.goo.gl/prueba" }, helpers), {
    returnMapsUrl: "https://maps.app.goo.gl/prueba",
  });
  assert.equal(normalizeCarGuide({ policyUrl: "https://example.com/asistencia.pdf" }, helpers).policyUrl, "https://example.com/asistencia.pdf");
});
test("el editor dirige los errores a la sección correspondiente", () => {
  assert.equal(carGuideValidation({ returnMapsUrl: "https://example.com" }, helpers).section, "arrival");
  assert.equal(carGuideValidation({ towPhone: "123" }, helpers).section, "assistance");
  assert.equal(carGuideValidation({ policyUrl: "http://example.com" }, helpers).section, "assistance");
});
test("cambia el mensaje predeterminado antiguo y conserva los textos personalizados", () => {
  assert.equal(carGuideMessageTemplate("Plantilla anterior", "Plantilla anterior"), CAR_GUIDE_MESSAGE);
  assert.equal(carGuideMessageTemplate("Plantilla propia", "Plantilla anterior"), "Plantilla propia");
  assert.match(CAR_GUIDE_MESSAGE, /\{enlace\}/);
});
