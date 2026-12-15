import test from "node:test";
import assert from "node:assert/strict";
import { CAR_GUIDE_COVER_SECTION, CAR_GUIDE_MEDIA_SECTIONS, carGuideCoverPhoto, carGuideSetCover } from "../src/modules/guides/carGuide.mjs";

const locationPhoto = {kind:"image", section:"arrival", url:"https://example.test/mapa.webp"};
const firstCover = "https://example.test/vehiculo-1.webp";
const nextCover = "https://example.test/vehiculo-2.webp";

test("una foto de ubicación no se utiliza como foto del vehículo", () => {
  assert.equal(carGuideCoverPhoto([locationPhoto]), undefined);
  assert.ok(CAR_GUIDE_MEDIA_SECTIONS.some(([section])=>section === CAR_GUIDE_COVER_SECTION));
});

test("reemplaza una sola foto de vehículo y conserva las referencias del borrador", () => {
  const prior = carGuideSetCover([locationPhoto], firstCover);
  const next = carGuideSetCover(prior, nextCover);
  assert.equal(next.length, 2);
  assert.equal(carGuideCoverPhoto(next).url, nextCover);
  assert.equal(carGuideCoverPhoto(prior).url, firstCover);
  assert.strictEqual(next[1], locationPhoto);
});

test("reservar un espacio para la portada permite reemplazar en el límite de archivos", () => {
  const references = Array.from({length:31}, (_,index)=>({...locationPhoto, url:locationPhoto.url + "?i=" + index}));
  const full = carGuideSetCover(references, firstCover);
  assert.equal(carGuideSetCover(full, nextCover).length, 32);
});
