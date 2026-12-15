import test from "node:test";
import assert from "node:assert/strict";
import { assetAcquisitionMetrics, assetAgeLabel, validAcquisitionDate } from "../src/modules/financial/assetAcquisition.mjs";

test("calcula años, meses e ingreso promedio a partir del histórico", () => {
  const result = assetAcquisitionMetrics("2025-03-12", "2026-12-12", 6300);
  assert.equal(assetAgeLabel(result), "1 año y 9 meses");
  assert.equal(result.monthlyIncome, 300);
});

test("prorratea el mes parcial en el promedio y muestra meses completos en la ficha", () => {
  const result = assetAcquisitionMetrics("2026-10-01", "2026-11-16", 450);
  assert.equal(result.completedMonths, 1);
  assert.equal(result.monthlyIncome, 300);
});

test("considera el último día de febrero para una compra el 31 de enero", () => {
  assert.equal(assetAcquisitionMetrics("2024-01-31", "2024-02-29", 200).monthlyIncome, 200);
  assert.equal(assetAcquisitionMetrics("2024-01-31", "2024-02-28", 200).monthlyIncome, null);
});

test("permite fecha vacía y descarta fechas inexistentes o futuras", () => {
  assert.equal(validAcquisitionDate("", "2026-12-12"), true);
  for (const value of ["2026-02-29", "2026-12-13", "12/12/2026", "2026-13-01"]) {
    assert.equal(validAcquisitionDate(value, "2026-12-12"), false, value);
    assert.equal(assetAcquisitionMetrics(value, "2026-12-12", 1000), null);
  }
});

test("muestra el estado correcto en activos históricos sin fecha y activos recientes", () => {
  assert.equal(assetAgeLabel(assetAcquisitionMetrics("", "2026-12-12", 1000)), "Fecha pendiente");
  const recent = assetAcquisitionMetrics("2026-12-12", "2026-12-12", 1000);
  assert.equal(assetAgeLabel(recent), "Menos de 1 mes");
  assert.equal(recent.monthlyIncome, null);
  assert.equal(assetAcquisitionMetrics("2026-11-12", "2026-12-12", 0).monthlyIncome, 0);
});
