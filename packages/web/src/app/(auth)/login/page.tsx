'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation } from '@tanstack/react-query';
import { AuthShell } from '@/components/auth-shell';
import { PasswordInput } from '@/components/password';
import { Alert, Button, Checkbox, Input, Skeleton } from '@/components/ui';
import { authService } from '@/lib/services';
import { safeRedirect } from '@/lib/session';
import { useStore } from '@/lib/store';
import { getErrorMessage } from '@/lib/errors';

const schema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(1, 'Enter your password'),
});
type FormData = z.infer<typeof schema>;

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const setAuth = useStore((state) => state.setAuth);
  const token = useStore((state) => state.token);
  const [rememberMe, setRememberMe] = useState(true);
  const expired = searchParams.get('session') === 'expired';
  const changed = searchParams.get('password') === 'changed';
  const redirect = searchParams.get('redirect');

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormData>({ resolver: zodResolver(schema), defaultValues: { email: '', password: '' } });

  const mutation = useMutation({
    mutationFn: authService.login,
    onSuccess: (data) => setAuth(data.token, data.user, data.shop),
  });
  // Also covers someone who is already signed in and opens this page.
  useEffect(() => {
    if (token) router.replace(safeRedirect(redirect));
  }, [token, redirect, router]);

  return (
    <>
      {expired && !mutation.error && (
        <Alert variant="warning" title="Session expired">
          Sign in again to return to the page you were on.
        </Alert>
      )}
      {changed && !mutation.error && <Alert variant="success">Your password is changed. Sign in with the new one.</Alert>}
      {mutation.error && <Alert variant="danger">{getErrorMessage(mutation.error, 'That email and password don’t match.')}</Alert>}
      <form onSubmit={handleSubmit((values) => mutation.mutate({ ...values, rememberMe }))} className="space-y-5" noValidate>
        <Input label="Email address" type="email" autoComplete="email" autoFocus className="h-11" error={errors.email?.message} {...register('email')} />
        <PasswordInput label="Password" autoComplete="current-password" className="h-11" error={errors.password?.message} {...register('password')} />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Checkbox label="Keep me signed in" checked={rememberMe} onChange={(event) => setRememberMe(event.target.checked)} />
          <Link href="/forgot-password" className="text-link text-sm">
            Forgot password?
          </Link>
        </div>
        <Button type="submit" size="lg" loading={mutation.isPending || mutation.isSuccess} className="w-full">
          Sign in to dashboard
        </Button>
      </form>
    </>
  );
}

export default function LoginPage() {
  return (
    <AuthShell
      title="Welcome back"
      description="Sign in to your shop."
      footer={
        <>
          New here?{' '}
          <Link href="/register" className="text-link">
            Create your shop
          </Link>
        </>
      }
    >
      <Suspense fallback={<Skeleton className="h-64 w-full" />}>
        <LoginForm />
      </Suspense>
    </AuthShell>
  );
}
