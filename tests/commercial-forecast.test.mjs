import test from 'node:test';
import assert from 'node:assert/strict';
import {commercialForecast} from '../lib/lead-bot/commercialForecast.mjs';

const day = 86_400_000;
const today = Date.UTC(2026, 11, 12);
const now = today + 15 * 3_600_000;
const date = offset => new Date(today + offset * day).toISOString().slice(0, 10);
const search = (offset, car, lodging = {}) => ({date: date(offset), car, lodging});

test('uses 28 closed Venezuela days and projects the seven days starting tomorrow', () => {
  const quality = {daily: [search(0, {catalogSent: 100}), search(-1, {catalogSent: 3}), search(-29, {catalogSent: 99})]};
  const report = commercialForecast(quality, now);
  assert.equal(report.historyFrom, date(-28));
  assert.equal(report.historyTo, date(-1));
  assert.equal(report.services.car.current.assessed, 3);
  assert.equal(report.services.car.forecast[0].date, date(1));
  assert.equal(report.services.car.forecast.at(-1).date, date(7));
  const beforeMidnightVE = commercialForecast(quality, today + 3 * 3_600_000);
  assert.equal(beforeMidnightVE.historyTo, date(-2));
});

test('calculates median of same-weekday searches with visible evidence', () => {
  const quality = {daily: [
    search(-6, {catalogSent: 3, noOptions: 1, review: 10, humanPriority: 8}),
    search(-13, {catalogSent: 8}),
    search(-20, {catalogSent: 1, noOptions: 1}),
  ]};
  const {services} = commercialForecast(quality, now);
  assert.deepEqual(services.car.forecast[0], {
    date: date(1), sampledDays: 3, possibleDays: 4, sampledSearches: 14, estimate: 4, low: 2, high: 8,
  });
  assert.equal(services.car.forecast[1].estimate, null);
  assert.equal(services.lodging.forecast[0].estimate, null);
});

test('suppresses trend and projections on sparse or malformed inputs', () => {
  const quality = {daily: [search(-6, {catalogSent: 99}), search(-13,{catalogSent: 77}),
    search(-20,{catalogSent: '88', noOptions: -1}), search(-27,{catalogSent: 0})]};
  const {services} = commercialForecast(quality, now);
  assert.equal(services.car.forecast[0].estimate,null);
  assert.equal(services.car.forecast[0].sampledDays,2);
  assert.equal(services.car.trend.direction,'insufficient');
  assert.equal(services.lodging.current.noOptionRate,null);
});

test('provides comparisons and separate alerts without including personal fields', () => {
  const latest = [-1,-2,-3,-4].map(offset => search(offset, {
    catalogSent: 2, noOptions: 2, review: 1, technicalError: 1, phone: 'PRIVATE', income: 999,
  }));
  const prior = [-8,-9,-10,-11].map(offset => search(offset,{catalogSent: 2}));
  const {services} = commercialForecast({daily:[...latest,...prior]}, now);
  assert.deepEqual(services.car.trend,{direction:'up',percent:100});
  assert.equal(services.car.current.noOptionRate,50);
  assert.deepEqual(services.car.alerts.map(a=>a.kind),['technical','no-options','review','growing']);
  assert.doesNotMatch(JSON.stringify(services),/PRIVATE|phone|income/);
});
