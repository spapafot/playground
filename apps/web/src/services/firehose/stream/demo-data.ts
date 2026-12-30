interface Company {
  symbol: string;
  sector: string;
  price: number;
}

/** Made-up companies. */
const COMPANIES: readonly Company[] = [
  { symbol: 'ABX', sector: 'TECHNOLOGY', price: 128.4 },
  { symbol: 'DLT', sector: 'ENERGY', price: 41.75 },
  { symbol: 'FRN', sector: 'RETAIL', price: 17.2 },
  { symbol: 'KMO', sector: 'AUTOMOBILE', price: 63.1 },
  { symbol: 'PLN', sector: 'FINANCIAL', price: 92.05 },
  { symbol: 'RVR', sector: 'HEALTHCARE', price: 154.3 },
];
const RECORDS_PER_BATCH = 10;
/** A price moves by up to this part of it. */
const MAX_CHANGE = 0.02;

const toCents = (amount: number) => Math.round(amount * 100) / 100;

function toRecord({ symbol, sector, price }: Company, random: number) {
  const change = toCents(price * MAX_CHANGE * (random * 2 - 1));
  return { TICKER_SYMBOL: symbol, SECTOR: sector, CHANGE: change, PRICE: toCents(price + change) };
}

/** Shown on the page as an example. */
export const SAMPLE_RECORD = JSON.stringify(
  { TICKER_SYMBOL: 'ABX', SECTOR: 'TECHNOLOGY', CHANGE: -0.31, PRICE: 128.09 },
  null,
  4,
);

export function makeDemoRecords(random: () => number = Math.random): string[] {
  return Array.from({ length: RECORDS_PER_BATCH }, () => {
    const company = COMPANIES[Math.floor(random() * COMPANIES.length)] ?? COMPANIES[0];
    return JSON.stringify(toRecord(company as Company, random()));
  });
}
