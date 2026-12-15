import {readAvailabilitySettings, rows, externalFresh} from './availability.mjs';
import {lodgingRows} from '../../src/modules/leadBot/availabilityCore.mjs';
import {carRequest, carRows, carFee} from '../../src/modules/leadBot/carAvailabilityCore.mjs';
import {lodgingMatches} from '../../src/modules/leadBot/commercialPreferences.mjs';
import {catalogQuery, catalogProfile} from '../../src/modules/catalog/catalogCore.mjs';
import {isNonBlockingShortMaintenance} from '../../src/domain/maintenance.js';

const DAY=86_400_000;
const shift=(date,offset)=>new Date(Date.parse(date+'T00:00:00Z')+DAY*offset).toISOString().slice(0,10);

function allowedAsset(asset, approved, rate, fee, assetId) {
  const policy=approved.get(asset.id);
  return asset.available===true && (!assetId || asset.id===assetId)
    && Boolean(policy) && Number.isFinite(rate) && rate>0 && Number.isFinite(fee) && fee>=0
    && policy.rate===rate && policy.cleaning===fee;
}

export async function checkOpportunityAvailability(db, row, now = Date.now()) {
  const car=row.service==='car';
  const request=row.request;
  const settings=await readAvailabilitySettings(db,row.service);
  if (!['auto','review'].includes(settings.mode) || !settings.from || !settings.to) throw Error('opportunity-policy');
  const [assets, reservations, transfers]=await Promise.all([
    rows(db,car?'vehicles':'accommodations'),
    rows(db,car?'reservations':'lodgingReservations'),
    car?rows(db,'transferBookings'):Promise.resolve([]),
  ]);
  // Keep the check under the same order of work as the bot's alternatives lookup.
  if (assets.length*(reservations.length+transfers.length+1)>150000) throw Error('opportunity-load');
  const approved=new Map((settings.approved||[]).map(item=>[item.id,item]));
  const today=new Date(now-4*3600000).toISOString().slice(0,10);
  const options=[];
  const checkedPeriods=[];
  for (const offset of [0,1,-1,2,-2]) {
    const startDate=shift(request.startDate,offset);
    const endDate=shift(request.endDate,offset);
    if (startDate<today || startDate<settings.from || endDate>settings.to) continue;
    let query;
    try {
      const inputs={...request,startDate,endDate};
      query=car?carRequest({
        ...inputs,carPassengers:request.people,transmissionPreference:request.transmission,
        modelPreference:request.model,carBudget:request.budget,travelRequest:request.travel,
      },new Date(now)):catalogQuery(inputs);
    } catch { continue; }
    if ((car?query.days:query.nights)>settings.maxNights) continue;
    checkedPeriods.push({startDate,endDate});
    const candidates=car
      ?carRows(assets,reservations,transfers,query,{isNonBlockingShortMaintenance}).filter(asset=>
        allowedAsset(asset,approved,Number(asset.dailyRentalRate),carFee(asset),request.assetId))
      :lodgingRows(assets,reservations,query).filter(asset=>
        allowedAsset(asset,approved,Number(asset.nightlyRate),Number(asset.cleaningFee??0),request.assetId)
        && externalFresh(asset,settings,now)
        && lodgingMatches(asset,catalogProfile(asset),{preferences:request.preferences,budget:request.budget}));
    for (const asset of candidates.slice(0,3)) options.push({
      assetId:asset.id,name:String(asset.name||asset.id).slice(0,150),startDate,endDate,
      ...(car?{deliveryTime:request.deliveryTime,returnTime:request.returnTime}:{}),
      estimatedTotal:request.travel||!Number.isFinite(asset.totalPrice)?null:asset.totalPrice,
      currency:car?'EUR':'USD',
    });
  }
  if (!checkedPeriods.length) throw Error('opportunity-dates');
  return {options,checkedAt:now,checkedPeriods,historical:row.historical};
}
