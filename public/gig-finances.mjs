export const defaultGigTaxRates = Object.freeze({ priceTaxRate: 7, technologyTaxRate: 19 });

export function euroCents(value) {
  const amount = (value ?? '').trim().replace(/\s*(?:€|EUR)$/i, '');
  if (!amount) return undefined;
  const german = /^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(amount);
  if (!german && !/^\d+\.\d{1,2}$/.test(amount)) return undefined;
  const decimal = german ? amount.replaceAll('.', '').replace(',', '.') : amount;
  const [whole, fraction = ''] = decimal.split('.');
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  return cents <= 99999999999 ? cents : undefined;
}

export function validGigTaxRate(rate) {
  return Number.isFinite(rate) && rate >= 0 && rate <= 100 && Math.round(rate * 100) / 100 === rate;
}

const euros = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });

export function gigAmounts(value, rate, input) {
  const cents = euroCents(value);
  if (cents === undefined) return { net: input === 'net' && value ? value : '–', gross: input === 'gross' && value ? value : '–' };
  const factor = 10000 + Math.round(rate * 100);
  const net = input === 'net' ? cents : Math.round(cents * 10000 / factor);
  const gross = input === 'gross' ? cents : Math.round(cents * factor / 10000);
  return { net: euros.format(net / 100), gross: euros.format(gross / 100) };
}
