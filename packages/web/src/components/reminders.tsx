'use client';

import { useEffect, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { Button, Modal, Textarea } from './ui';
import { whatsappUrl } from '@/lib/contact';
import { balanceOf, canRemind, reminderText } from '@/lib/parties';
import { useStore } from '@/lib/store';
import { formatCurrency, getId, plural } from '@/lib/utils';
import type { Customer } from '@/lib/types';

/** Asks customers for payment on WhatsApp, one chat at a time, with a message that can be changed first. Open while there are customers. */
export function Reminders({ customers, onClose }: { customers: Customer[]; onClose: () => void }) {
  const shop = useStore((state) => state.shop);
  const [step, setStep] = useState(0);
  const [messages, setMessages] = useState<Record<string, string>>({});
  // The dialog fades out after closing. Keep its contents until then.
  const [shown, setShown] = useState<Customer[]>([]);
  useEffect(() => {
    if (!customers.length) return;
    setShown(customers);
    setStep(0);
    setMessages({});
  }, [customers]);

  const ready = shown.filter(canRemind);
  const left = shown.length - ready.length;
  const customer = ready[step];
  const message = customer ? (messages[getId(customer)] ?? reminderText(customer, shop)) : '';
  const last = step >= ready.length - 1;
  const next = () => (last ? onClose() : setStep((current) => current + 1));

  return (
    <Modal
      open={customers.length > 0}
      onClose={onClose}
      title="Payment reminder"
      description={ready.length > 1 ? `${step + 1} of ${ready.length}` : undefined}
      size="sm"
      footer={
        customer ? (
          <>
            <Button variant="ghost" onClick={next}>
              {last ? 'Cancel' : 'Skip'}
            </Button>
            <Button
              disabled={!message.trim()}
              rightIcon={<ExternalLink className="h-4 w-4" />}
              onClick={() => {
                window.open(whatsappUrl(customer.phone, message), '_blank', 'noopener');
                next();
              }}
            >
              Open WhatsApp
            </Button>
          </>
        ) : (
          <Button onClick={onClose}>Close</Button>
        )
      }
    >
      {customer ? (
        <div className="space-y-4">
          <div className="flex items-baseline justify-between gap-4">
            <div className="min-w-0">
              <p className="truncate font-medium">{customer.name}</p>
              <p className="text-13 text-ink-3">{customer.phone}</p>
            </div>
            <p className="shrink-0 font-semibold tabular-nums">{formatCurrency(balanceOf(customer))}</p>
          </div>
          <Textarea label="Message" rows={6} value={message} onChange={(event) => setMessages((all) => ({ ...all, [getId(customer)]: event.target.value }))} />
          {left > 0 && <p className="text-13 text-ink-3">{plural(left, 'customer')} left out: nothing owed, or no phone number.</p>}
        </div>
      ) : (
        <p className="text-sm leading-6 text-ink-2">
          {shown.length === 1 ? `${shown[0].name} has no phone number, or owes nothing.` : 'None of these customers both owe something and have a phone number.'}
        </p>
      )}
    </Modal>
  );
}
