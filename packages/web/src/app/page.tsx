import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, BookOpen, Boxes, FileSpreadsheet, ReceiptText, ShoppingBag, Users, type LucideIcon } from 'lucide-react';
import { AccountLink } from '@/components/account-link';
import { BrandMark } from '@/components/brand-emblem';
import { SampleInvoice } from '@/components/sample-invoice';
import { buttonClass } from '@/components/button-class';

export const metadata: Metadata = {
  title: { absolute: 'Power Point | GST billing and stock for electrical shops' },
};

const FEATURES: Array<{ icon: LucideIcon; title: string; text: string }> = [
  { icon: ReceiptText, title: 'GST invoices', text: 'CGST, SGST and IGST worked out line by line. Scan a barcode or type a name, and add one-off items when you need to.' },
  { icon: Boxes, title: 'Stock', text: 'Every sale and purchase moves stock by itself. See what is running low and what your shelves are worth.' },
  { icon: Users, title: 'Customer accounts', text: 'Credit limits, part payments and a running ledger for each customer, ready to download or print.' },
  { icon: ShoppingBag, title: 'Purchases and orders', text: 'Supplier bills, purchase orders and sales orders, including the ones you supply in parts.' },
  { icon: FileSpreadsheet, title: 'GST reports', text: 'GSTR-1 and GSTR-3B figures for any period, along with profit and loss, as a PDF or a spreadsheet.' },
  { icon: BookOpen, title: 'Cash book and day book', text: 'What came in, what went out and what is left, across cash, UPI, card, bank and cheque.' },
];

const STEPS = [
  { title: 'Add the items', text: 'Scan with your phone’s camera, use a barcode reader, or search by name, SKU or HSN code.' },
  { title: 'Take the payment', text: 'Cash, UPI, card or credit. Part payments go to the customer’s account.' },
  { title: 'Hand over the bill', text: 'Print it, download the PDF or send it on WhatsApp.' },
  { title: 'Carry on', text: 'Stock, ledger, cash book and GST reports are already up to date.' },
];

const ROLES = [
  { name: 'Owner', text: 'Everything, including the team, profit on each bill and backups.' },
  { name: 'Manager', text: 'Daily running: sales, purchases, prices, stock and reports.' },
  { name: 'Sales staff', text: 'Billing, sales orders and customers at the counter.' },
  { name: 'Accountant', text: 'Purchases, payments, expenses and GST reports.' },
];

export default function HomePage() {
  return (
    <div className="bg-canvas">
      <div className="bg-nav text-nav-ink">
        <header className="safe-top mx-auto flex max-w-page items-center justify-between gap-4 px-5 sm:px-8">
          <div className="flex h-20 items-center gap-3">
            <BrandMark size={34} />
            <span className="font-display text-xl">Power Point</span>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            <a href="#features" className="hidden rounded px-3 py-2 text-sm text-nav-muted transition-colors hover:text-nav-ink focus-visible:outline-nav-ink md:block">
              Features
            </a>
            <a href="#team" className="hidden rounded px-3 py-2 text-sm text-nav-muted transition-colors hover:text-nav-ink focus-visible:outline-nav-ink md:block">
              Your team
            </a>
            <AccountLink href="/login" label="Sign in" className="!border-nav-line !bg-transparent !text-nav-ink hover:!border-nav-muted focus-visible:!outline-nav-ink" variant="outline" />
          </div>
        </header>

        <section className="mx-auto grid max-w-page gap-14 px-5 pb-16 pt-10 sm:px-8 sm:pb-20 sm:pt-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-center lg:gap-16 lg:pb-28 lg:pt-20">
          <div className="animate-enter">
            <h1 className="text-balance font-display text-[2.75rem] font-normal leading-[1.04] tracking-[-0.015em] sm:text-6xl xl:text-[4.5rem]">Every wire, switch and rupee accounted for.</h1>
            <p className="mt-6 max-w-lg text-base leading-7 text-nav-muted sm:text-lg sm:leading-8">
              GST billing, stock and customer accounts for electrical shops. Make the bill at the counter, and your stock, ledger and tax reports keep up on their own.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Link href="/register" className={buttonClass('primary', 'lg', '!bg-nav-ink !text-nav hover:!bg-nav-ink/85 focus-visible:!outline-nav-ink')}>
                Create your shop
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <a href="#features" className={buttonClass('outline', 'lg', '!border-nav-line !text-nav-ink hover:!border-nav-muted hover:!bg-transparent focus-visible:!outline-nav-ink')}>
                See what it does
              </a>
            </div>
          </div>
          <SampleInvoice className="animate-enter [animation-delay:120ms]" />
        </section>
      </div>

      <section id="features" className="mx-auto max-w-page scroll-mt-6 px-5 py-16 sm:px-8 sm:py-24">
        <h2 className="text-balance max-w-2xl font-display text-[2rem] leading-[1.12] tracking-[-0.01em] sm:text-[2.75rem]">The counter, the stockroom and the books in one place</h2>
        <ul className="mt-10 grid gap-px overflow-hidden rounded-md border border-line bg-line sm:mt-14 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature) => (
            <li key={feature.title} className="bg-surface p-6 sm:p-8">
              <feature.icon className="h-6 w-6 text-accent-mark" strokeWidth={1.4} aria-hidden="true" />
              <h3 className="mt-5 text-base font-semibold">{feature.title}</h3>
              <p className="mt-2 text-sm leading-6 text-ink-2">{feature.text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="border-y border-line bg-surface">
        <div className="mx-auto max-w-page px-5 py-16 sm:px-8 sm:py-24">
          <h2 className="font-display text-[2rem] leading-[1.12] tracking-[-0.01em] sm:text-[2.75rem]">A sale, start to finish</h2>
          <ol className="mt-10 grid gap-8 sm:mt-14 sm:grid-cols-2 lg:grid-cols-4 lg:gap-10">
            {STEPS.map((step, index) => (
              <li key={step.title} className="border-t border-ink pt-5">
                <p className="text-13 tabular-nums text-ink-3">Step {index + 1}</p>
                <h3 className="mt-2 text-base font-semibold">{step.title}</h3>
                <p className="mt-2 text-sm leading-6 text-ink-2">{step.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section id="team" className="mx-auto grid max-w-page scroll-mt-6 gap-10 px-5 py-16 sm:px-8 sm:py-24 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-16">
        <div>
          <h2 className="text-balance font-display text-[2rem] leading-[1.12] tracking-[-0.01em] sm:text-[2.75rem]">Each person sees what their work needs</h2>
          <p className="mt-5 max-w-md text-15 leading-7 text-ink-2">Give everyone their own sign-in. You can see which devices are signed in, and sign any of them out.</p>
        </div>
        <dl className="divide-y divide-line border-y border-line">
          {ROLES.map((role) => (
            <div key={role.name} className="grid gap-1 py-5 sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-6">
              <dt className="text-sm font-semibold">{role.name}</dt>
              <dd className="text-sm leading-6 text-ink-2">{role.text}</dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="bg-nav text-nav-ink">
        <section className="mx-auto flex max-w-page flex-col gap-8 px-5 py-16 sm:px-8 sm:py-20 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2 className="text-balance max-w-xl font-display text-[2rem] leading-[1.1] tracking-[-0.01em] sm:text-5xl">Make your first bill today</h2>
            <p className="mt-4 max-w-lg text-15 leading-7 text-nav-muted">Create your shop, add a few items and start billing. It works in the browser and installs on phones like an app.</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="/register" className={buttonClass('primary', 'lg', '!bg-nav-ink !text-nav hover:!bg-nav-ink/85 focus-visible:!outline-nav-ink')}>
              Create your shop
            </Link>
            <AccountLink href="/login" label="Sign in" size="lg" variant="outline" className="!border-nav-line !text-nav-ink hover:!border-nav-muted hover:!bg-transparent focus-visible:!outline-nav-ink" />
          </div>
        </section>
        <footer className="safe-bottom border-t border-nav-line">
          <div className="mx-auto flex max-w-page flex-col gap-2 px-5 py-6 text-13 text-nav-muted sm:flex-row sm:items-center sm:justify-between sm:px-8">
            <p>© {new Date().getFullYear()} Power Point Electricals</p>
            <p>Developed by Hazim Manzoor</p>
          </div>
        </footer>
      </div>
    </div>
  );
}
