'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useMutation } from '@tanstack/react-query';
import { AuthShell } from '@/components/auth-shell';
import { PasswordInput, passwordProblem, PasswordRules } from '@/components/password';
import { Alert, Button, ButtonLink, Skeleton } from '@/components/ui';
import { authService } from '@/lib/services';
import { getErrorMessage } from '@/lib/errors';

function ResetPasswordForm() {
  const params = useSearchParams();
  // Kept in memory, because the address is cleaned straight away so the link doesn't stay in the history.
  const [token] = useState(() => params.get('token') || '');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [errors, setErrors] = useState<{ password?: string; confirmation?: string }>({});
  const mutation = useMutation({ mutationFn: authService.resetPassword });
  useEffect(() => {
    if (token) window.history.replaceState(null, '', '/reset-password');
  }, [token]);

  if (mutation.data) {
    return (
      <>
        <Alert variant="success" title="Password updated">
          {mutation.data.message}
        </Alert>
        <ButtonLink href="/login" size="lg" className="w-full">
          Sign in
        </ButtonLink>
      </>
    );
  }
  if (!token) {
    return (
      <>
        <Alert variant="warning" title="This link is not complete">
          Open the full link from your email, or ask for a new one.
        </Alert>
        <ButtonLink href="/forgot-password" size="lg" className="w-full">
          Send a new link
        </ButtonLink>
      </>
    );
  }
  return (
    <>
      {mutation.error && (
        <Alert variant="danger">
          {getErrorMessage(mutation.error, 'This link has expired or was already used.')}{' '}
          <Link href="/forgot-password" className="text-link">
            Send a new link
          </Link>
        </Alert>
      )}
      <form
        className="space-y-5"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          const problem = passwordProblem(password);
          const mismatch = !problem && password !== confirmation ? 'The passwords do not match.' : undefined;
          setErrors({ password: problem, confirmation: mismatch });
          if (!problem && !mismatch) mutation.mutate({ token, newPassword: password });
        }}
      >
        <PasswordInput label="New password" autoComplete="new-password" autoFocus className="h-11" value={password} error={errors.password} onChange={(event) => setPassword(event.target.value)} />
        <PasswordRules value={password} />
        <PasswordInput
          label="Confirm new password"
          autoComplete="new-password"
          className="h-11"
          value={confirmation}
          error={errors.confirmation}
          onChange={(event) => setConfirmation(event.target.value)}
        />
        <Button type="submit" size="lg" loading={mutation.isPending} className="w-full">
          Save new password
        </Button>
      </form>
    </>
  );
}

export default function ResetPasswordPage() {
  return (
    <AuthShell
      title="Choose a new password"
      description="You will be signed out on every device and can then sign in with the new password."
      footer={
        <Link href="/login" className="text-link">
          Back to sign in
        </Link>
      }
    >
      <Suspense fallback={<Skeleton className="h-64 w-full" />}>
        <ResetPasswordForm />
      </Suspense>
    </AuthShell>
  );
}
