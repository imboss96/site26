export const MARKETPLACE_CURRENCIES = [
  { code: 'AED', name: 'UAE dirham' },
  { code: 'AUD', name: 'Australian dollar' },
  { code: 'BRL', name: 'Brazilian real' },
  { code: 'CAD', name: 'Canadian dollar' },
  { code: 'CHF', name: 'Swiss franc' },
  { code: 'CNY', name: 'Chinese yuan' },
  { code: 'DKK', name: 'Danish krone' },
  { code: 'EGP', name: 'Egyptian pound' },
  { code: 'EUR', name: 'Euro' },
  { code: 'GBP', name: 'British pound' },
  { code: 'GHS', name: 'Ghanaian cedi' },
  { code: 'HKD', name: 'Hong Kong dollar' },
  { code: 'IDR', name: 'Indonesian rupiah' },
  { code: 'INR', name: 'Indian rupee' },
  { code: 'JPY', name: 'Japanese yen' },
  { code: 'KES', name: 'Kenyan shilling' },
  { code: 'KRW', name: 'South Korean won' },
  { code: 'MXN', name: 'Mexican peso' },
  { code: 'NGN', name: 'Nigerian naira' },
  { code: 'NOK', name: 'Norwegian krone' },
  { code: 'NZD', name: 'New Zealand dollar' },
  { code: 'PHP', name: 'Philippine peso' },
  { code: 'PKR', name: 'Pakistani rupee' },
  { code: 'PLN', name: 'Polish zloty' },
  { code: 'RWF', name: 'Rwandan franc' },
  { code: 'SAR', name: 'Saudi riyal' },
  { code: 'SEK', name: 'Swedish krona' },
  { code: 'SGD', name: 'Singapore dollar' },
  { code: 'THB', name: 'Thai baht' },
  { code: 'TRY', name: 'Turkish lira' },
  { code: 'TZS', name: 'Tanzanian shilling' },
  { code: 'UGX', name: 'Ugandan shilling' },
  { code: 'USD', name: 'US dollar' },
  { code: 'XOF', name: 'West African CFA franc' },
  { code: 'ZAR', name: 'South African rand' }
] as const;

export type MarketplaceCurrency = typeof MARKETPLACE_CURRENCIES[number]['code'];

export function isMarketplaceCurrency(value: string): value is MarketplaceCurrency {
  return MARKETPLACE_CURRENCIES.some(item => item.code === value);
}

export function getMarketplaceCurrencyPrecision(currency: MarketplaceCurrency) {
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency
  }).resolvedOptions().maximumFractionDigits ?? 2;
}

const currencyByCountry: Record<string, MarketplaceCurrency> = {
  ae: 'AED', 'united arab emirates': 'AED',
  au: 'AUD', australia: 'AUD',
  br: 'BRL', brazil: 'BRL',
  ca: 'CAD', canada: 'CAD',
  ch: 'CHF', switzerland: 'CHF',
  cn: 'CNY', china: 'CNY',
  dk: 'DKK', denmark: 'DKK',
  eg: 'EGP', egypt: 'EGP',
  ad: 'EUR', at: 'EUR', be: 'EUR', cy: 'EUR', de: 'EUR', ee: 'EUR', es: 'EUR', fi: 'EUR', fr: 'EUR', gr: 'EUR', hr: 'EUR', ie: 'EUR', it: 'EUR', lt: 'EUR', lu: 'EUR', lv: 'EUR', mc: 'EUR', me: 'EUR', mt: 'EUR', nl: 'EUR', pt: 'EUR', si: 'EUR', sk: 'EUR', sm: 'EUR', va: 'EUR', xk: 'EUR',
  andorra: 'EUR', austria: 'EUR', belgium: 'EUR', cyprus: 'EUR', germany: 'EUR', estonia: 'EUR', spain: 'EUR', finland: 'EUR', france: 'EUR', greece: 'EUR', croatia: 'EUR', ireland: 'EUR', italy: 'EUR', lithuania: 'EUR', luxembourg: 'EUR', latvia: 'EUR', monaco: 'EUR', montenegro: 'EUR', malta: 'EUR', netherlands: 'EUR', portugal: 'EUR', slovenia: 'EUR', slovakia: 'EUR', 'san marino': 'EUR', 'vatican city': 'EUR', kosovo: 'EUR',
  gb: 'GBP', uk: 'GBP', 'united kingdom': 'GBP',
  gh: 'GHS', ghana: 'GHS',
  hk: 'HKD', 'hong kong': 'HKD',
  id: 'IDR', indonesia: 'IDR',
  in: 'INR', india: 'INR',
  jp: 'JPY', japan: 'JPY',
  ke: 'KES', kenya: 'KES',
  kr: 'KRW', 'south korea': 'KRW',
  mx: 'MXN', mexico: 'MXN',
  ng: 'NGN', nigeria: 'NGN',
  no: 'NOK', norway: 'NOK',
  nz: 'NZD', 'new zealand': 'NZD',
  ph: 'PHP', philippines: 'PHP',
  pk: 'PKR', pakistan: 'PKR',
  pl: 'PLN', poland: 'PLN',
  rw: 'RWF', rwanda: 'RWF',
  sa: 'SAR', 'saudi arabia': 'SAR',
  se: 'SEK', sweden: 'SEK',
  sg: 'SGD', singapore: 'SGD',
  th: 'THB', thailand: 'THB',
  tr: 'TRY', turkey: 'TRY',
  tz: 'TZS', tanzania: 'TZS',
  ug: 'UGX', uganda: 'UGX',
  us: 'USD', usa: 'USD', 'united states': 'USD',
  bj: 'XOF', bf: 'XOF', ci: 'XOF', gw: 'XOF', ml: 'XOF', ne: 'XOF', sn: 'XOF', tg: 'XOF', benin: 'XOF', 'burkina faso': 'XOF', senegal: 'XOF', 'ivory coast': 'XOF', 'guinea-bissau': 'XOF', mali: 'XOF', niger: 'XOF', togo: 'XOF',
  za: 'ZAR', 'south africa': 'ZAR'
};

export function getMarketplaceCurrencyForCountry(country: string): MarketplaceCurrency {
  return currencyByCountry[country.trim().toLowerCase()] || 'USD';
}

export function formatMarketplacePrice(amount: number, currency: string) {
  const supportedCurrency = isMarketplaceCurrency(currency) ? currency : 'USD';
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency: supportedCurrency,
    currencyDisplay: 'code',
    minimumFractionDigits: 0,
    maximumFractionDigits: getMarketplaceCurrencyPrecision(supportedCurrency)
  }).format(amount);
}
