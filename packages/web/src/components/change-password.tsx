'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { PasswordInput, passwordProblem, PasswordRules } from './password';
import { Alert, Button, Modal } from './ui';
import { getErrorMessage } from '@/lib/errors';
import { authService } from '@/lib/services';
import { signOut } from '@/lib/session';

/** Changing a password ends every session, this one included, so it finishes on the sign-in page. */
export function ChangePassword({ open, onClose }: { open: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [errors, setErrors] = useState<{ current?: string; password?: string; again?: string; form?: string }>({});
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!open) return;
    setCurrent('');
    setPassword('');
    setAgain('');
    setErrors({});
  }, [open]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    const problem = passwordProblem(password) || (password === current ? 'Choose a password you are not using now.' : undefined);
    const problems = {
      ...(current ? {} : { current: 'Enter the password you use now.' }),
      ...(problem ? { password: problem } : {}),
      ...(again === password ? {} : { again: 'The two passwords are not the same.' }),
    };
    if (Object.keys(problems).length) return setErrors(problems);
    setSaving(true);
    try {
      await signOut(queryClient, () => authService.changePassword({ currentPassword: current, newPassword: password }), '/login?password=changed');
    } catch (error) {
      setSaving(false);
      setErrors({ form: getErrorMessage(error, 'Your password was not changed.') });
    }
  };

  return (
    <Modal
      open={open}
      onClose={saving ? () => undefined : onClose}
      title="Change password"
      size="sm"
      footer={
        <>
          <Button variant="ghost" disabled={saving} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="password-form" loading={saving}>
            Change password
          </Button>
        </>
      }
    >
      <form id="password-form" noValidate onSubmit={submit} className="space-y-4">
        <PasswordInput label="Present password" required data-autofocus autoComplete="current-password" value={current} error={errors.current} onChange={(event) => setCurrent(event.target.value)} />
        <PasswordInput label="New password" required autoComplete="new-password" value={password} error={errors.password} onChange={(event) => setPassword(event.target.value)} />
        <PasswordRules value={password} />
        <PasswordInput label="New password again" required autoComplete="new-password" value={again} error={errors.again} onChange={(event) => setAgain(event.target.value)} />
        <p className="text-13 text-ink-3">You are then signed out on every device and sign in with the new password.</p>
        {errors.form && <Alert variant="danger">{errors.form}</Alert>}
      </form>
    </Modal>
  );
}
