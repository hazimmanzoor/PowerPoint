'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { AuthShell } from '@/components/auth-shell';
import { Alert, Button, Input } from '@/components/ui';
import { authService } from '@/lib/services';
import { getErrorMessage } from '@/lib/errors';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const mutation = useMutation({ mutationFn: authService.requestPasswordReset });
  return (
    <AuthShell
      title="Reset your password"
      description="Enter the email address you sign in with. We will send a link that works once and expires after 15 minutes."
      footer={
        <Link href="/login" className="text-link">
          Back to sign in
        </Link>
      }
    >
      {mutation.data ? (
        <Alert variant="success" title="Check your email">
          {mutation.data.message} It can take a few minutes, so look in your spam folder too. If nothing arrives, ask your shop’s owner to set a new password for you.
        </Alert>
      ) : (
        <>
          {mutation.error && <Alert variant="danger">{getErrorMessage(mutation.error, 'The link could not be sent. Please try again.')}</Alert>}
          <form
            className="space-y-5"
            onSubmit={(event) => {
              event.preventDefault();
              mutation.mutate(email.trim());
            }}
          >
            <Input label="Email address" type="email" autoComplete="email" autoFocus required maxLength={200} className="h-11" value={email} onChange={(event) => setEmail(event.target.value)} />
            <Button type="submit" size="lg" loading={mutation.isPending} className="w-full">
              Send link
            </Button>
          </form>
        </>
      )}
    </AuthShell>
  );
}
