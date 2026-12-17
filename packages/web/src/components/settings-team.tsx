'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { MoreHorizontal, Pencil, Plus, UserCheck, UserX } from 'lucide-react';
import { PasswordInput, passwordProblem, PasswordRules } from './password';
import { ConfirmRecords } from './record-list';
import { PagedTable } from './report-parts';
import { QueryError } from './shared';
import { Alert, Badge, Button, Card, CardHeader, CardTitle, DropdownMenu, Input, Modal, Select, type TableColumn } from './ui';
import { roleLabel } from '@/lib/constants';
import { getErrorMessage, getFieldErrors } from '@/lib/errors';
import { useRefreshData } from '@/lib/hooks';
import { userService } from '@/lib/services';
import { useStore } from '@/lib/store';
import { changedFields, formatDateTime, getId } from '@/lib/utils';
import type { User } from '@/lib/types';

const ROLES: Array<{ value: string; description: string }> = [
  { value: 'STAFF', description: 'Makes sales and sales orders, and looks after customers. Cannot change prices or see reports.' },
  { value: 'ACCOUNTANT', description: 'Records purchases, payments and expenses, and sees every report. Cannot sell or change prices.' },
  { value: 'MANAGER', description: 'Does everything except managing the team and restoring backups.' },
  { value: 'ADMIN', description: 'Does everything, including managing the team and restoring backups.' },
];

const valuesOf = (user?: User | null) => ({ name: user?.name || '', email: user?.email || '', phone: user?.phone || '', role: user?.role || 'STAFF', password: '' });
type TeamValues = ReturnType<typeof valuesOf>;
type TeamErrors = Partial<Record<keyof TeamValues | 'form', string>>;

function TeamForm({ open, onClose, user, isSelf }: { open: boolean; onClose: () => void; user: User | null; isSelf: boolean }) {
  const queryClient = useQueryClient();
  const refresh = useRefreshData();
  const notify = useStore((state) => state.notify);
  const [start, setStart] = useState(() => valuesOf(user));
  const [values, setValues] = useState(start);
  const [errors, setErrors] = useState<TeamErrors>({});
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!open) return;
    const opened = valuesOf(user);
    setStart(opened);
    setValues(opened);
    setErrors({});
    setSaving(false);
  }, [open, user]);

  const text = (key: 'name' | 'email' | 'phone' | 'password') => ({
    value: values[key],
    error: errors[key],
    onChange: (event: { target: { value: string } }) => {
      setValues((current) => ({ ...current, [key]: event.target.value }));
      setErrors({});
    },
  });
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    const next = { ...values, name: values.name.trim(), email: values.email.trim().toLowerCase(), phone: values.phone.trim() };
    const wrongPassword = (!user || next.password) && passwordProblem(next.password);
    const problems: TeamErrors = {
      ...(next.name.length < 2 ? { name: 'Enter their name.' } : {}),
      ...(/^\S+@\S+\.\S+$/.test(next.email) ? {} : { email: 'Enter their email address.' }),
      ...(wrongPassword ? { password: wrongPassword } : {}),
    };
    if (Object.keys(problems).length) return setErrors(problems);
    const changes = changedFields(user ? start : { ...valuesOf(), role: '' }, next);
    if (!Object.keys(changes).length) return onClose();
    setSaving(true);
    try {
      const saved = await (user ? userService.update(getId(user), changes) : userService.create(changes));
      notify({ title: user ? 'Team member updated' : 'Team member added', message: saved.name, type: 'success' });
      // Their own name and role are shown in the menu too.
      if (isSelf) void queryClient.invalidateQueries({ queryKey: ['session'] });
      void refresh();
      onClose();
    } catch (error) {
      setErrors({ ...(getFieldErrors(error) as TeamErrors), form: getErrorMessage(error, 'This account could not be saved.') });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={user ? 'Edit team member' : 'Add team member'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="team-form" loading={saving}>
            {user ? 'Save changes' : 'Add team member'}
          </Button>
        </>
      }
    >
      <form id="team-form" noValidate onSubmit={submit} className="space-y-4">
        <Input label="Name" required data-autofocus maxLength={100} autoComplete="off" {...text('name')} />
        <div className="grid items-start gap-4 sm:grid-cols-2">
          <Input label="Email" type="email" required maxLength={200} autoComplete="off" hint="Used to sign in." {...text('email')} />
          <Input label="Phone" type="tel" maxLength={20} autoComplete="off" {...text('phone')} />
        </div>
        <Select
          label="Role"
          value={values.role}
          disabled={isSelf}
          error={errors.role}
          hint={isSelf ? 'Only another owner can change your role.' : ROLES.find((role) => role.value === values.role)?.description}
          onChange={(event) => setValues((current) => ({ ...current, role: event.target.value }))}
          options={ROLES.map(({ value }) => ({ value, label: roleLabel(value) }))}
        />
        {!isSelf && (
          <div className="space-y-3">
            <PasswordInput
              label={user ? 'New password' : 'First password'}
              required={!user}
              autoComplete="new-password"
              hint={user ? 'Leave empty to keep the present one. A new one signs them out everywhere.' : 'Tell it to them. They can change it under Your account.'}
              {...text('password')}
            />
            {values.password && <PasswordRules value={values.password} />}
          </div>
        )}
        {errors.form && <Alert variant="danger">{errors.form}</Alert>}
      </form>
    </Modal>
  );
}

export function TeamSettings() {
  const me = useStore((state) => state.user);
  const query = useQuery({ queryKey: ['users'], queryFn: () => userService.list({ limit: 200, sortOrder: 'asc' }) });
  const [form, setForm] = useState<{ open: boolean; user: User | null }>({ open: false, user: null });
  const [changing, setChanging] = useState<User[]>([]);
  const isSelf = (user: User) => getId(user) === getId(me);
  const stopping = changing[0]?.status !== 'INACTIVE';
  const name = changing[0]?.name;

  const columns: TableColumn<User>[] = [
    {
      key: 'name',
      header: 'Name',
      fill: true,
      cell: (user) => (
        <>
          <p className="truncate font-medium">
            {user.name}
            {isSelf(user) && <span className="ml-2 font-normal text-ink-3">You</span>}
          </p>
          <p className="truncate text-13 text-ink-3">{user.email}</p>
        </>
      ),
    },
    {
      key: 'role',
      header: 'Role',
      mobile: 'value',
      cell: (user) => (
        <span className="inline-flex items-center gap-2 whitespace-nowrap text-ink-2">
          {roleLabel(user.role)}
          {user.status === 'INACTIVE' && <Badge>No access</Badge>}
        </span>
      ),
    },
    { key: 'phone', header: 'Phone', hideBelow: 'lg', mobile: 'hidden', cell: (user) => <span className="whitespace-nowrap text-ink-2">{user.phone || '—'}</span> },
    { key: 'last', header: 'Last signed in', mobile: 'detail', cell: (user) => <span className="whitespace-nowrap text-ink-2">{user.lastLoginAt ? formatDateTime(user.lastLoginAt) : 'Never'}</span> },
    {
      key: 'menu',
      header: '',
      cell: (user) => (
        <DropdownMenu
          label={`Actions for ${user.name}`}
          trigger={<MoreHorizontal className="h-4 w-4" />}
          items={[
            { label: 'Edit', icon: <Pencil />, onClick: () => setForm({ open: true, user }) },
            user.status === 'INACTIVE'
              ? { label: 'Give access back', icon: <UserCheck />, onClick: () => setChanging([user]) }
              : { label: 'Take away access', icon: <UserX />, hidden: isSelf(user), onClick: () => setChanging([user]) },
          ]}
        />
      ),
    },
  ];

  return (
    <>
      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle>People who can sign in</CardTitle>
          <Button size="sm" onClick={() => setForm({ open: true, user: null })} leftIcon={<Plus className="h-4 w-4" />}>
            Add team member
          </Button>
        </CardHeader>
        {query.error ? (
          <QueryError error={query.error} onRetry={() => query.refetch()} />
        ) : (
          <PagedTable caption="Team" columns={columns} data={query.data?.items || []} keyExtractor={getId} loading={query.isLoading} skeletonRows={4} onRowClick={(user) => setForm({ open: true, user })} />
        )}
      </Card>
      <dl className="mt-5 grid gap-x-8 gap-y-4 px-1 text-13 sm:grid-cols-2">
        {ROLES.map((role) => (
          <div key={role.value}>
            <dt className="font-medium text-ink">{roleLabel(role.value)}</dt>
            <dd className="mt-0.5 text-ink-3">{role.description}</dd>
          </div>
        ))}
      </dl>
      <TeamForm open={form.open} user={form.user} isSelf={!!form.user && isSelf(form.user)} onClose={() => setForm((current) => ({ ...current, open: false }))} />
      <ConfirmRecords
        danger={stopping}
        targets={changing}
        onClose={() => setChanging([])}
        run={(user) => userService.update(getId(user), { status: stopping ? 'INACTIVE' : 'ACTIVE' })}
        title={stopping ? `Take away access from ${name}?` : `Give ${name} access back?`}
        description={stopping ? 'They are signed out now and cannot sign in again. The bills they made stay as they are.' : 'They can sign in again with the password they had.'}
        confirmLabel={stopping ? 'Take away access' : 'Give access back'}
        success={() => (stopping ? `${name} can no longer sign in` : `${name} can sign in again`)}
        failure="Access was not changed"
      />
    </>
  );
}
