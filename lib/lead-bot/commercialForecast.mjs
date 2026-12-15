const DAY_MS = 86_400_000;
const VENEZUELA_OFFSET_MS = 4 * 3_600_000;
const HISTORY_DAYS = 28;
const SERVICES = ['car', 'lodging'];
const METRICS = ['catalogSent', 'noOptions', 'review', 'deliveryFailed', 'technicalError', 'humanPriority'];

const dateKey = timestamp => new Date(timestamp).toISOString().slice(0, 10);
const dateTime = date => Date.parse(date + 'T00:00:00Z');
const count = value => Number.isSafeInteger(value) && value > 0 ? value : 0;
const weekday = date => new Date(dateTime(date)).getUTCDay();

function aggregate(rows) {
  const result = Object.fromEntries(METRICS.map(key => [key, 0]));
  let assessedDays = 0;
  for (const row of rows) {
    if (row.catalogSent + row.noOptions > 0) assessedDays++;
    for (const key of METRICS) result[key] += row[key];
  }
  const assessed = result.catalogSent + result.noOptions;
  return {
    ...result,
    assessed,
    assessedDays,
    noOptionRate: assessed ? Math.round(100 * result.noOptions / assessed) : null,
  };
}

function estimate(history, date) {
  const comparable = history.filter(row => weekday(row.date) === weekday(date));
  const positive = comparable.map(row => row.catalogSent + row.noOptions)
    .filter(value => value > 0).sort((a, b) => a - b);
  const evidence = {
    date,
    sampledDays: positive.length,
    possibleDays: comparable.length,
    sampledSearches: positive.reduce((sum, value) => sum + value, 0),
  };
  if (evidence.sampledDays < 3 || evidence.sampledSearches < 6) return {...evidence, estimate: null};
  const center = Math.floor(positive.length / 2);
  const median = positive.length % 2 ? positive[center] : (positive[center - 1] + positive[center]) / 2;
  return {...evidence, estimate: Math.round(median), low: positive[0], high: positive.at(-1)};
}

function trendFor(current, previous) {
  if (current.assessedDays < 4 || previous.assessedDays < 4 || current.assessed < 8 || previous.assessed < 8) {
    return {direction: 'insufficient', percent: null};
  }
  const percent = Math.round(100 * (current.assessed - previous.assessed) / previous.assessed);
  return {direction: percent >= 25 ? 'up' : percent <= -25 ? 'down' : 'stable', percent};
}

function alertsFor(current, trend) {
  const alerts = [];
  const failures = current.deliveryFailed + current.technicalError;
  if (failures >= 2) alerts.push({kind: 'technical', count: failures});
  if (current.assessed >= 6 && current.noOptions >= 3 && current.noOptions / current.assessed >= 0.3) {
    alerts.push({kind: 'no-options', count: current.noOptions, sample: current.assessed});
  }
  if (current.review >= 3) alerts.push({kind: 'review', count: current.review});
  if (trend.direction === 'up') alerts.push({kind: 'growing', percent: trend.percent});
  return alerts;
}

// Closed Venezuela calendar days only. A missing day does not provide evidence of zero demand.
export function commercialForecast(quality, now = Date.now()) {
  const today = dateTime(dateKey(now - VENEZUELA_OFFSET_MS));
  const historicalDates = Array.from({length: HISTORY_DAYS}, (_, index) => dateKey(today - (index + 1) * DAY_MS));
  const futureDates = Array.from({length: 7}, (_, index) => dateKey(today + (index + 1) * DAY_MS));
  const daily = new Map((quality?.daily || []).map(row => [row.date, row]));
  const services = Object.fromEntries(SERVICES.map(service => {
    const history = historicalDates.map(date => ({
      date, ...Object.fromEntries(METRICS.map(key => [key, count(daily.get(date)?.[service]?.[key])])),
    }));
    const current = aggregate(history.slice(0, 7));
    const previous = aggregate(history.slice(7, 14));
    const trend = trendFor(current, previous);
    return [service, {current, previous, trend, alerts: alertsFor(current, trend),
      forecast: futureDates.map(date => estimate(history, date))}];
  }));
  return {
    generatedAt: now,
    historyFrom: historicalDates.at(-1),
    historyTo: historicalDates[0],
    currentFrom: historicalDates[6],
    previousFrom: historicalDates[13],
    previousTo: historicalDates[7],
    services,
  };
}
