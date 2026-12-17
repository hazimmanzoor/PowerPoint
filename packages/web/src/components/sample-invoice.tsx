import { BrandMark } from './brand-emblem';
import { cn } from '@/lib/utils';

const LINES = [
  { name: '1.5 sq mm wire, 90 m', hsn: '8544', quantity: '2 rolls', rate: '1,450.00', amount: '2,900.00' },
  { name: '6A modular switch, white', hsn: '8536', quantity: '20 pcs', rate: '38.00', amount: '760.00' },
  { name: '9W LED bulb, B22', hsn: '8539', quantity: '12 pcs', rate: '85.00', amount: '1,020.00' },
];
const TOTALS = [
  ['Taxable value', '4,680.00'],
  ['CGST 9%', '421.20'],
  ['SGST 9%', '421.20'],
  ['Round off', '−0.40'],
];

/** An example bill for the public pages. Built in HTML so it stays sharp and loads with the page. */
export function SampleInvoice({ className }: { className?: string }) {
  return (
    <figure className={cn('paper rounded-md bg-surface text-ink', className)}>
      <figcaption className="sr-only">Example of a GST invoice made with Power Point</figcaption>
      <div className="flex items-start justify-between gap-6 px-5 pb-5 pt-6 sm:px-8 sm:pt-8">
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded bg-nav">
            <BrandMark size={30} />
          </span>
          <div className="text-xs leading-5 text-ink-3">
            <p className="text-sm font-semibold text-ink">Your Shop Name</p>
            <p>Main Market, Pune</p>
          </div>
        </div>
        <div className="text-right text-xs leading-5 text-ink-3">
          <p className="font-display text-xl leading-6 text-ink">Tax invoice</p>
          <p className="tabular-nums">INV-0248</p>
        </div>
      </div>
      <div className="px-5 sm:px-8">
        <table className="w-full text-left text-xs sm:text-13">
          <thead>
            <tr className="border-y border-line text-2xs uppercase tracking-caps text-ink-3">
              <th className="py-2.5 pr-3 font-medium">Item</th>
              <th className="hidden px-3 py-2.5 font-medium sm:table-cell">HSN</th>
              <th className="px-3 py-2.5 text-right font-medium">Qty</th>
              <th className="hidden px-3 py-2.5 text-right font-medium sm:table-cell">Rate</th>
              <th className="py-2.5 pl-3 text-right font-medium">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line tabular-nums">
            {LINES.map((line) => (
              <tr key={line.name}>
                <td className="py-3 pr-3 font-medium">{line.name}</td>
                <td className="hidden px-3 py-3 text-ink-3 sm:table-cell">{line.hsn}</td>
                <td className="whitespace-nowrap px-3 py-3 text-right text-ink-2">{line.quantity}</td>
                <td className="hidden px-3 py-3 text-right text-ink-2 sm:table-cell">{line.rate}</td>
                <td className="py-3 pl-3 text-right font-medium">{line.amount}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex items-end justify-between gap-6 border-t border-line px-5 py-5 sm:px-8 sm:py-6">
        <p className="hidden text-xs leading-5 text-ink-3 sm:block">
          Paid in full by UPI
          <br />
          Stock and ledger updated
        </p>
        <dl className="w-full space-y-1.5 text-xs tabular-nums sm:w-60 sm:text-13">
          {TOTALS.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-6">
              <dt className="text-ink-3">{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
          <div className="!mt-3 flex items-baseline justify-between gap-6 border-t border-ink pt-3">
            <dt className="text-sm font-semibold">Total</dt>
            <dd className="text-xl font-semibold tracking-[-0.02em]">₹5,522.00</dd>
          </div>
        </dl>
      </div>
    </figure>
  );
}
