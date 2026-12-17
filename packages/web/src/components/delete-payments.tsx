'use client';

import { ConfirmRecords } from './record-list';
import { isAdjustment } from '@/lib/bills';
import { paymentService } from '@/lib/services';
import { formatCurrency, getId, paymentNumber } from '@/lib/utils';
import type { Payment } from '@/lib/types';

function consequence(payments: Payment[]) {
  if (payments.length !== 1) return 'They are taken out of your cash book, and what is owed on their bills and accounts is worked out again. This cannot be undone.';
  const [payment] = payments;
  const name = payment.customer?.name || payment.supplier?.name;
  if (isAdjustment(payment)) return `${name ? `${name}’s` : 'The'} balance goes back to what it was before this adjustment. This cannot be undone.`;
  const owed = payment.sale?.invoiceNumber || payment.purchase?.billNumber || (name ? `${name}’s account` : 'the account');
  return `${formatCurrency(payment.amount)} is taken out of your cash book, and what is owed on ${owed} is worked out again. This cannot be undone.`;
}

export function DeletePayments({ targets, onClose, onDone }: { targets: Payment[]; onClose: () => void; onDone?: () => void }) {
  const one = targets.length === 1;
  return (
    <ConfirmRecords
      targets={targets}
      onClose={onClose}
      onDone={onDone}
      run={(payment) => paymentService.remove(getId(payment))}
      title={one ? `Delete ${paymentNumber(targets[0])}?` : `Delete ${targets.length} payments?`}
      description={consequence(targets)}
      confirmLabel={one ? 'Delete payment' : 'Delete payments'}
      success={(count) => (count === 1 ? 'Payment deleted' : `${count} payments deleted`)}
      failure="Some payments were not deleted"
    />
  );
}
