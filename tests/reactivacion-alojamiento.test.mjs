import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_CONFIG } from '../src/modules/leadBot/config.mjs';
import { commercialService, freshSession, stepSession } from '../src/modules/leadBot/flow.mjs';
import { humanPriority } from '../lib/lead-bot/humanPriority.mjs';
import { lifecycleDecision, standaloneLodgingRequest, standaloneLodgingRoute } from '../lib/lead-bot/lifecycle.mjs';

const now = Date.parse('2026-12-14T17:36:00Z');
const event = text => ({ type: 'text', text, at: now, returningClient: true });
const enquiry = event('Buenas tardes Sr José, tendrá algún inmueble para 3 personas para el 2 de enero hasta el 9? 7 días.\n2 adultos y un niño');
const human = {
  mode: 'human', stage: 'human', serviceKey: 'car', humanPauseReason: 'manual',
  lastHumanAt: now - 75 * 60000,
  lifecycleHint: { kind: 'payment', at: now - 76 * 60000 }
};
const activeCar = { signals: [{ service: 'car', state: 'active' }], lodgingRanges: [], uncertain: false };
const settings = { content: DEFAULT_CONFIG, availabilityMode: 'auto', now: new Date(now) };

test('reconoce la consulta completa de WhatsApp y comienza la búsqueda con sus datos', () => {
  assert.equal(humanPriority(human, enquiry, now).hold, false);
  assert.equal(commercialService(enquiry, DEFAULT_CONFIG), 'lodging');
  const request = standaloneLodgingRequest(enquiry, now);
  assert.deepEqual(request, { startDate: '2027-01-02', endDate: '2027-01-09', people: 3 });
  assert.equal(standaloneLodgingRoute(human, request, activeCar).route, 'commercial');

  const result = stepSession(freshSession(), enquiry, settings);
  assert.equal(result.availability, true);
  assert.equal(result.session.stage, 'availability_search');
  assert.equal(result.session.data.startDate, request.startDate);
  assert.equal(result.session.data.endDate, request.endDate);
  assert.equal(result.session.data.passengers, 3);
  assert.equal(result.session.data.guestDescription, '2 adultos y 1 nino');
});

test('las variantes incompletas reanudan alojamiento y preguntan solo el dato pendiente', () => {
  const withoutDates = event('Buenas tardes, ¿tendría algún inmueble para tres personas?');
  const withoutPeople = event('¿Habrá algún apto disponible del 2 al 9 de enero?');
  for (const message of [withoutDates, withoutPeople]) {
    assert.equal(standaloneLodgingRequest(message, now), null);
    const service = commercialService(message, DEFAULT_CONFIG);
    assert.equal(service, 'lodging');
    assert.equal(lifecycleDecision(human, message, activeCar, now, service)?.route, 'commercial');
  }
  const awaitingDates = stepSession(freshSession(), withoutDates, settings);
  assert.equal(awaitingDates.session.data.passengers, 3);
  assert.match(awaitingDates.reply, /fecha/);
  const awaitingPeople = stepSession(freshSession(), withoutPeople, settings);
  assert.equal(awaitingPeople.session.data.endDate, '2027-01-09');
  assert.match(awaitingPeople.reply, /personas/);
});

test('conserva pausa manual, atención reciente y revisión de reservas superpuestas', () => {
  const request = standaloneLodgingRequest(enquiry, now);
  for (const session of [
    { ...human, humanPauseReason: 'manual-lock' },
    { ...human, supportContext: { reason: 'urgent', status: 'human-attending' } },
    { ...human, lastError: 'Envío sin confirmar' }
  ]) {
    assert.equal(standaloneLodgingRoute(session, request, activeCar), null);
  }
  assert.equal(humanPriority({ ...human, lastHumanAt: now - 60000 }, enquiry, now).hold, true);
  const activeLodging = {
    signals: [{ service: 'lodging', state: 'upcoming' }],
    lodgingRanges: [{ startDate: '2027-01-05', endDate: '2027-01-10' }],
    uncertain: false
  };
  assert.equal(standaloneLodgingRoute(human, request, activeLodging)?.route, 'support');
  assert.equal(standaloneLodgingRoute(human, request, { ...activeCar, uncertain: true })?.route, 'support');
});

test('pagos, inmuebles en venta y solicitudes sobre la reserva siguen su atención habitual', () => {
  for (const message of [
    event('Excelente muchas gracias'),
    event('Ya envié el comprobante del apartamento'),
    event('¿Tendrá algún inmueble en venta?'),
    event('¿Puedo extender mi reserva del 2 al 9 de enero para tres personas?')
  ]) {
    assert.equal(standaloneLodgingRequest(message, now), null);
    assert.notEqual(lifecycleDecision(human, message, activeCar, now, commercialService(message, DEFAULT_CONFIG))?.route, 'commercial');
  }
});
