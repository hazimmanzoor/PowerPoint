'use client';

import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ConfirmDialog } from './shared';
import { getErrorMessage } from '@/lib/errors';
import { signOut } from '@/lib/session';
import { useStore } from '@/lib/store';

export function SignOutDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const notify = useStore((state) => state.notify);
  const [pending, setPending] = useState(false);
  const confirm = async () => {
    setPending(true);
    try {
      await signOut(queryClient);
    } catch (error) {
      setPending(false);
      notify({ type: 'error', title: 'You are still signed in', message: getErrorMessage(error) });
    }
  };
  return (
    <ConfirmDialog
      open={open}
      onClose={onClose}
      onConfirm={() => void confirm()}
      loading={pending}
      danger={false}
      title="Sign out?"
      description="An unfinished bill kept on this device will be removed. Everything you have saved stays in your account."
      confirmLabel="Sign out"
      cancelLabel="Stay signed in"
    />
  );
}
