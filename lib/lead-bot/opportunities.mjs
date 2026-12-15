import {createHash} from 'node:crypto';

const DAY = 86_400_000;
const LIMIT = 60;
const services = ['car', 'lodging'];
const statuses = ['pending', 'offered', 'booked', 'closed'];
const handle = /^[a-f0-9]{64}$/;
const leadKey = /^lead-bot-[a-f0-9]{64}-\d+$/;
const documentKey = /^[\p{L}\p{N}_.-]{1,150}$/u;
const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const root = db => db.collection('leadBotAudit').doc('learning-memory-v1');
const cases = db => root(db).collection('commercialOpportunities');
const date = value => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return '';
  const timestamp = Date.parse(value + 'T00:00:00Z');
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === value ? value : '';
};
const phone = value => {
  const digits=String(value || '').replace(/\D/g,'');
  if (/^04\d{9}$/.test(digits)) return '58'+digits.slice(1);
  if (/^4\d{9}$/.test(digits)) return '58'+digits;
  return digits;
};
const cleanModel = value => typeof value === 'string' && /^[\p{L}\p{N} .-]{1,60}$/u.test(value) ? value : '';

function budget(value, currency) {
  return value?.currency === currency && ['unit', 'total'].includes(value.scope)
    && Number.isFinite(value.amount) && value.amount > 0
    ? {currency, scope: value.scope, amount: value.amount} : null;
}

export function buildOpportunity({leadId, service, proposal, data = {}, historical = false}, now = Date.now()) {
  if (!leadKey.test(leadId || '') || !services.includes(service) || proposal?.status !== 'no-options') return null;
  const checkedAt = proposal.checkedAt;
  if (!Number.isSafeInteger(checkedAt) || checkedAt > now + 60_000 || checkedAt < now - 30 * DAY) return null;
  const query = proposal.query || {};
  const startDate = date(query.startDate);
  const endDate = date(query.endDate);
  const people = Number(query.people ?? (service === 'car' ? data.carPassengers : data.passengers));
  if (!startDate || !endDate || endDate < startDate || !Number.isInteger(people) || people < 1 || people > 100) return null;
  const request = {startDate, endDate, people, assetId: documentKey.test(data.rememberedAssetId || '') ? data.rememberedAssetId : ''};
  if (service === 'car') {
    if (!timePattern.test(query.deliveryTime || '') || !timePattern.test(query.returnTime || '')
      || startDate === endDate && query.returnTime <= query.deliveryTime) return null;
    const transmission = query.preferredTransmission || data.transmissionPreference || query.transmission;
    Object.assign(request, {
      deliveryTime: query.deliveryTime, returnTime: query.returnTime,
      transmission: ['automatic', 'manual'].includes(transmission) ? transmission : 'any',
      model: cleanModel(data.modelPreference || query.modelPreference),
      travel: data.travelRequest === true || query.travelRequest === true,
      budget: budget(data.carBudget || query.budget, 'EUR'),
    });
  } else {
    if (endDate === startDate) return null;
    const preferences = data.lodgingPreferences || {};
    request.preferences = {pool: preferences.pool === true, parking: preferences.parking === true,
      location: ['lecheria', 'barcelona', 'puerto la cruz', 'guanta'].includes(preferences.location) ? preferences.location : ''};
    request.budget = budget(data.lodgingBudget, 'USD');
  }
  const id = createHash('sha256').update(JSON.stringify([leadId, service, checkedAt])).digest('hex');
  return {id, leadId, service, checkedAt, historical, request, status:'pending', revision:1, updatedAt:checkedAt, history:[]};
}

export async function captureOpportunity(db, input, now = Date.now()) {
  const row = buildOpportunity(input, now);
  if (!row) return false;
  const ref = cases(db).doc(row.id);
  return db.runTransaction(async tx => {
    if ((await tx.get(ref)).exists) return false;
    tx.set(ref, row);
    return true;
  });
}

export async function importOpportunities(db, now = Date.now()) {
  const leads = await db.collection('leads').where('availabilityProposal.status', '==', 'no-options').limit(LIMIT + 1).get();
  let added = 0;
  let matched = 0;
  const candidates = leads.docs.slice(0, LIMIT).flatMap(doc => {
    const lead = doc.data();
    const proposal = lead.availabilityProposal;
    if (lead.botSource !== true || !proposal) return [];
    const service = proposal.assetType === 'cars' || proposal.query?.deliveryTime ? 'car' : 'lodging';
    const row = buildOpportunity({leadId:doc.id, service, proposal, historical:true}, now);
    return row ? [row] : [];
  });
  for (let index = 0; index < candidates.length; index += 15) {
    const chunk = candidates.slice(index, index + 15);
    const refs = chunk.map(row => cases(db).doc(row.id));
    added += await db.runTransaction(async tx => {
      const snapshots = await Promise.all(refs.map(ref => tx.get(ref)));
      let count = 0;
      for (const [index, row] of chunk.entries()) {
        if (snapshots[index].exists) continue;
        tx.set(refs[index], row);
        count++;
      }
      return count;
    });
    matched += chunk.length;
  }
  return {added, matched, limited:leads.docs.length>LIMIT};
}

function view(row) {
  const {id, leadId, service, checkedAt, request, status, revision, historical, updatedAt, reservationId, history} = row;
  return {id, leadId, service, checkedAt, request, status, revision, historical, updatedAt,
    reservationId:reservationId || '', history:(history || []).map(({at, status})=>({at,status}))};
}

export async function listOpportunities(db, status = 'pending') {
  if (!statuses.includes(status)) throw Error('opportunity-invalid');
  const snapshot = await cases(db).orderBy('checkedAt','desc').limit(201).get();
  const sample = snapshot.docs.slice(0,200).map(doc=>doc.data());
  const counts = Object.fromEntries(statuses.map(key=>[key,sample.filter(row=>row.status===key).length]));
  const filtered=sample.filter(row=>row.status===status).sort((a,b)=>b.updatedAt-a.updatedAt);
  return {items:filtered.slice(0,LIMIT).map(view),counts,total:sample.length,
    limited:filtered.length>LIMIT || snapshot.docs.length>200,limit:LIMIT};
}

export async function readOpportunity(db, id) {
  if (!handle.test(id || '')) throw Error('opportunity-invalid');
  const row = (await cases(db).doc(id).get()).data();
  if (!row) throw Error('opportunity-missing');
  return row;
}

export async function opportunityContact(db,id) {
  const row = await readOpportunity(db,id);
  const lead = (await db.collection('leads').doc(row.leadId).get()).data();
  const number = phone(lead?.phone);
  if (!/^\d{8,15}$/.test(number)) throw Error('opportunity-contact');
  return {number};
}

function matchesReservation(reservation, lead, row) {
  const asset = row.service === 'car' ? reservation?.vehicleId : reservation?.accommodationId;
  const status = String(reservation?.status || '').trim().toLowerCase();
  const recordedPhone = phone(reservation?.phone || reservation?.customerPhone);
  const leadPhone = phone(lead?.phone);
  const recordedStart = date(reservation?.startDate || reservation?.checkInDate);
  const expectedStart = date(row.request.startDate);
  const nearby = recordedStart && expectedStart
    && Math.abs(Date.parse(recordedStart) - Date.parse(expectedStart)) <= 7*DAY;
  return Boolean(asset && ['reserved','reservado','reservada','reserva','confirmada','confirmado','confirmed','active','activo','activa','entregado','delivered'].includes(status)
    && !reservation.cancelledAt && !reservation.calendarReleased && !reservation.refundAt && reservation.cancellationType!=='annulment_refund'
    && /^\d{8,15}$/.test(leadPhone) && recordedPhone === leadPhone
    && (reservation.leadId ? reservation.leadId===row.leadId : nearby));
}

export async function updateOpportunity(db, {id, revision, status, reservationId}, actorUid, now=Date.now()) {
  if (!handle.test(id || '') || !Number.isInteger(revision) || !statuses.includes(status)) throw Error('opportunity-invalid');
  if (status==='booked' && (!documentKey.test(reservationId || '') || ['.','..'].includes(reservationId))) throw Error('opportunity-reservation');
  const ref = cases(db).doc(id);
  return db.runTransaction(async tx => {
    const row = (await tx.get(ref)).data();
    if (!row) throw Error('opportunity-missing');
    if (row.revision!==revision) throw Error('opportunity-conflict');
    if (row.status===status && (status!=='booked' || reservationId===row.reservationId)) return view(row);
    const reservationLinks = root(db).collection('opportunityReservationLinks');
    let reservationLink;
    if (status==='booked') {
      if (row.status==='booked') throw Error('opportunity-reopen');
      reservationLink=reservationLinks.doc(row.service+'-'+reservationId);
      const collection = row.service==='car' ? 'reservations' : 'lodgingReservations';
      const [reservation, lead, link] = await Promise.all([
        tx.get(db.collection(collection).doc(reservationId)),
        tx.get(db.collection('leads').doc(row.leadId)),
        tx.get(reservationLink),
      ]);
      if (!matchesReservation(reservation.data(),lead.data(),row)) throw Error('opportunity-reservation');
      if (link.exists && link.data()?.opportunityId!==id) throw Error('opportunity-reservation-used');
    }
    if (reservationLink) tx.set(reservationLink,{opportunityId:id,at:now});
    if (row.status==='booked' && row.reservationId) tx.delete(reservationLinks.doc(row.service+'-'+row.reservationId));
    const next={...row,status,reservationId:status==='booked'?reservationId:'',revision:row.revision+1,updatedAt:now,
      history:[...(row.history||[]),{at:now,status,actorUid}].slice(-20)};
    tx.set(ref,next);
    return view(next);
  });
}
