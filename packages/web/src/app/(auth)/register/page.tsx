'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation } from '@tanstack/react-query';
import { AuthShell } from '@/components/auth-shell';
import { PasswordInput, passwordProblem, PasswordRules } from '@/components/password';
import { Alert, Button, Input } from '@/components/ui';
import { authService } from '@/lib/services';
import { useStore } from '@/lib/store';
import { getErrorMessage } from '@/lib/errors';

const schema = z
  .object({
    shopName: z.string().trim().min(2, 'Enter your shop’s name'),
    name: z.string().trim().min(2, 'Enter your name'),
    email: z.string().trim().email('Enter a valid email address'),
    phone: z.string().trim().regex(/^[6-9]\d{9}$/, 'Enter a 10-digit Indian mobile number'),
    gstin: z
      .string()
      .trim()
      .toUpperCase()
      .refine((value) => !value || /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(value), 'Enter a valid 15-character GSTIN'),
    password: z.string(),
    confirmPassword: z.string(),
  })
  .superRefine((data, context) => {
    const problem = passwordProblem(data.password);
    if (problem) context.addIssue({ code: 'custom', path: ['password'], message: problem });
    else if (data.password !== data.confirmPassword) context.addIssue({ code: 'custom', path: ['confirmPassword'], message: 'The passwords do not match' });
  });
type FormData = z.infer<typeof schema>;

export default function RegisterPage() {
  const router = useRouter();
  const setAuth = useStore((state) => state.setAuth);
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { shopName: '', name: '', email: '', phone: '', gstin: '', password: '', confirmPassword: '' },
  });
  const mutation = useMutation({
    mutationFn: ({ shopName, name, email, phone, gstin, password }: FormData) =>
      authService.register({ shopName, name, email, phone, gstin: gstin || undefined, password }),
    onSuccess: (data) => {
      setAuth(data.token, data.user, data.shop);
      router.replace('/dashboard');
    },
  });

  return (
    <AuthShell
      title="Create your shop"
      description="You will be the owner. You can add your team and the rest of your shop’s details later."
      footer={
        <>
          Already registered?{' '}
          <Link href="/login" className="text-link">
            Sign in
          </Link>
        </>
      }
    >
      {mutation.error && <Alert variant="danger">{getErrorMessage(mutation.error, 'Your shop could not be created. Please try again.')}</Alert>}
      <form onSubmit={handleSubmit((values) => mutation.mutate(values))} className="space-y-5" noValidate>
        <div className="grid gap-5 sm:grid-cols-2">
          <Input label="Shop name" autoComplete="organization" className="h-11" error={errors.shopName?.message} {...register('shopName')} />
          <Input label="Your name" autoComplete="name" className="h-11" error={errors.name?.message} {...register('name')} />
        </div>
        <Input label="Email address" type="email" autoComplete="email" className="h-11" error={errors.email?.message} {...register('email')} />
        <div className="grid gap-5 sm:grid-cols-2">
          <Input label="Mobile number" type="tel" inputMode="numeric" autoComplete="tel-national" maxLength={10} className="h-11" error={errors.phone?.message} {...register('phone')} />
          <Input label="GSTIN (optional)" maxLength={15} autoCapitalize="characters" className="h-11 uppercase" error={errors.gstin?.message} {...register('gstin')} />
        </div>
        <PasswordInput label="Password" autoComplete="new-password" className="h-11" error={errors.password?.message} {...register('password')} />
        <PasswordRules value={watch('password')} />
        <PasswordInput label="Confirm password" autoComplete="new-password" className="h-11" error={errors.confirmPassword?.message} {...register('confirmPassword')} />
        <Button type="submit" size="lg" loading={mutation.isPending || mutation.isSuccess} className="w-full">
          Create shop
        </Button>
      </form>
    </AuthShell>
  );
}
