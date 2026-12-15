
function parseDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? date : null;
}

export function validAcquisitionDate(value, asOf) {
  return value === "" || (Boolean(parseDate(value) && parseDate(asOf)) && value <= asOf);
}

function monthAnniversary(date, months) {
  const first = new Date(date);
  first.setUTCDate(1);
  first.setUTCMonth(first.getUTCMonth() + months);
  const last = new Date(first);
  last.setUTCMonth(last.getUTCMonth() + 1, 0);
  first.setUTCDate(Math.min(date.getUTCDate(), last.getUTCDate()));
  return first;
}

export function assetAcquisitionMetrics(value, asOf, income) {
  if (!value || !validAcquisitionDate(value, asOf)) return null;
  const acquired = parseDate(value);
  const end = parseDate(asOf);
  let months = (end.getUTCFullYear() - acquired.getUTCFullYear()) * 12 +
    end.getUTCMonth() - acquired.getUTCMonth();
  if (monthAnniversary(acquired, months) > end) months -= 1;
  const anniversary = monthAnniversary(acquired, months);
  const next = monthAnniversary(acquired, months + 1);
  const elapsedMonths = months + (end - anniversary) / (next - anniversary);
  return {
    date: value,
    years: Math.floor(months / 12),
    months: months % 12,
    completedMonths: months,
    monthlyIncome: elapsedMonths >= 1 && Number.isFinite(income)
      ? income / elapsedMonths
      : null,
  };
}

export function assetAgeLabel(metrics) {
  if (!metrics) return "Fecha pendiente";
  const { years, months } = metrics;
  if (!years && !months) return "Menos de 1 mes";
  const yearsLabel = years ? years + (years === 1 ? " año" : " años") : "";
  const monthsLabel = months ? months + (months === 1 ? " mes" : " meses") : "";
  return [yearsLabel, monthsLabel].filter(Boolean).join(" y ");
}
