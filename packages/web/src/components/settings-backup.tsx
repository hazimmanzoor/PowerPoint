'use client';

import { useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Download, Upload } from 'lucide-react';
import { ConfirmDialog } from './shared';
import { Alert, Button, Card, CardContent, CardHeader, CardTitle, Checkbox } from './ui';
import { openBackup, type BackupFile } from '@/lib/backup';
import { clearBillDrafts } from '@/lib/drafts';
import { getErrorMessage } from '@/lib/errors';
import { useRefreshData } from '@/lib/hooks';
import { useCan } from '@/lib/permissions';
import { backupService, shopService } from '@/lib/services';
import { useStore } from '@/lib/store';
import { downloadBlob, formatDate, today } from '@/lib/utils';

export function BackupSettings() {
  const can = useCan();
  const refresh = useRefreshData();
  const { shop, updateShop, notify } = useStore();
  const input = useRef<HTMLInputElement>(null);
  const [chosen, setChosen] = useState<BackupFile | null>(null);
  const [problem, setProblem] = useState('');
  const [understood, setUnderstood] = useState(false);

  const save = async () => downloadBlob(await backupService.export(), `${shop?.name || 'shop'} backup ${today()}.json`);
  const download = useMutation({
    mutationFn: save,
    onSuccess: () => notify({ title: 'Backup downloaded', message: 'Keep the file somewhere safe. It holds all your customers and bills.', type: 'success' }),
    onError: (error) => notify({ title: 'The backup was not made', message: getErrorMessage(error), type: 'error' }),
  });
  const restore = useMutation({
    mutationFn: async (file: BackupFile) => {
      // Nothing is replaced until there is a copy of what is here now.
      await save();
      await backupService.restore(file.backup);
    },
    onSuccess: async () => {
      setChosen(null);
      // Unfinished bills on this device point at items that no longer exist.
      clearBillDrafts();
      notify({ title: 'Backup restored', message: 'A copy of what was here before is in your downloads.', type: 'success' });
      void refresh();
      await shopService.get().then(updateShop).catch(() => undefined);
    },
    onError: (error) => {
      setChosen(null);
      notify({ title: 'The backup was not restored', message: getErrorMessage(error), type: 'error' });
    },
  });
  const choose = async (file?: File) => {
    if (!file) return;
    setProblem('');
    setUnderstood(false);
    try {
      setChosen(await openBackup(file));
    } catch (reason) {
      setProblem(getErrorMessage(reason));
    } finally {
      if (input.current) input.current.value = '';
    }
  };

  return (
    <div className="grid items-start gap-5 xl:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Download a backup</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm leading-6 text-ink-2">One file with your shop details, items, customers, suppliers, bills, orders, payments and expenses. Passwords are never included.</p>
          <p className="mt-2 text-sm leading-6 text-ink-2">Make one regularly and keep it away from this computer.</p>
          <Button className="mt-5" loading={download.isPending} onClick={() => download.mutate()} leftIcon={<Download className="h-4 w-4" />}>
            Download backup
          </Button>
        </CardContent>
      </Card>
      {can.own && (
        <Card>
          <CardHeader>
            <CardTitle>Restore a backup</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm leading-6 text-ink-2">
              Replaces everything in this shop with what is in the file. Whatever was added since that backup was made is removed. Team accounts and passwords stay as they are.
            </p>
            <p className="mt-2 text-sm leading-6 text-ink-2">You see what is in the file before anything changes.</p>
            {problem && (
              <Alert className="mt-4" variant="danger">
                {problem}
              </Alert>
            )}
            <input ref={input} type="file" accept=".json,application/json" className="hidden" onChange={(event) => void choose(event.target.files?.[0])} />
            <Button className="mt-5" variant="outline" onClick={() => input.current?.click()} leftIcon={<Upload className="h-4 w-4" />}>
              Choose a backup file
            </Button>
          </CardContent>
        </Card>
      )}
      <ConfirmDialog
        open={!!chosen}
        onClose={() => setChosen(null)}
        onConfirm={() => chosen && restore.mutate(chosen)}
        loading={restore.isPending}
        disabled={!understood}
        title="Replace everything with this backup?"
        description={
          <>
            <p className="font-medium text-ink">
              {chosen?.shopName}
              {chosen?.exportedAt && `, ${formatDate(chosen.exportedAt)}`}
            </p>
            <p>{chosen?.contents.join(', ') || 'This backup holds no records.'}</p>
            <p className="mt-3">Everything in your shop now is deleted and replaced. A copy of it is downloaded first.</p>
          </>
        }
        confirmLabel="Replace everything"
      >
        <Checkbox label="Yes, replace everything in this shop" checked={understood} disabled={restore.isPending} onChange={(event) => setUnderstood(event.target.checked)} />
      </ConfirmDialog>
    </div>
  );
}
