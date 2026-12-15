export const LOGISTICS_INSTRUCTIONS = `💵 Depósito:


📝 Al recibir el vehículo: registra el kilometraje en el sistema, compara el nivel de gasolina con el registrado al entregarlo y anota el costo del lavado.`;

export function vehicleWashAmounts({cost, inputCurrency = 'USD', payInBs = true, dollarRate, euroRate}) {
  const amount = Number(cost), dollar = Number(dollarRate), euro = Number(euroRate);
  if (![amount, dollar, euro].every(Number.isFinite) || amount <= 0 || dollar <= 0 || euro <= 0)
    throw new Error('Ingresa un costo y tasas BCV válidas para el lavado.');
  const round = value => Math.round((value + Number.EPSILON) * 100) / 100;
  const amountBs = round(inputCurrency === 'Bs' ? amount : amount * dollar);
  const quotedUsd = inputCurrency === 'Bs' ? amountBs / dollar : amount;
  return {amountBs, amountUsd: payInBs ? round(amountBs / euro) : round(quotedUsd), quotedUsd, dollarRate:dollar, euroRate:euro};
}
