'use client';

import { useState } from 'react';
import type { jsPDF } from 'jspdf';
import { emailUrl, isPhone, whatsappUrl } from './contact';
import { getErrorMessage } from './errors';
import { useStore } from './store';

type PdfModule = typeof import('./pdf');

/** A document the app can make. The PDF code is only downloaded when somebody needs one. */
export interface PdfSource {
  filename: string;
  create: (pdf: PdfModule) => Promise<jsPDF>;
}
export type PdfAction = 'download' | 'print' | 'whatsapp' | 'email';

/** Phones can hand a file straight to WhatsApp. Computers open the chat and leave the attaching to you. */
function canShareFiles() {
  try {
    const sample = new File(['%PDF'], 'sample.pdf', { type: 'application/pdf' });
    return window.matchMedia('(pointer: coarse)').matches && !!navigator.canShare?.({ files: [sample] });
  } catch {
    return false;
  }
}

/** Opens the print dialog without leaving the page. False where the browser cannot print a PDF by itself. */
function printBlob(blob: Blob): Promise<boolean> {
  if (navigator.pdfViewerEnabled === false || window.matchMedia('(pointer: coarse)').matches) return Promise.resolve(false);
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const frame = document.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
    frame.onload = () => {
      try {
        frame.contentWindow!.focus();
        frame.contentWindow!.print();
        resolve(true);
      } catch {
        resolve(false);
      }
    };
    frame.src = url;
    document.body.append(frame);
    // The print dialog reads the file while it is open, so it is cleared away much later.
    window.setTimeout(() => {
      frame.remove();
      URL.revokeObjectURL(url);
    }, 120_000);
  });
}

/** Download, print, WhatsApp and email for any document, with the same messages everywhere. */
export function usePdf() {
  const notify = useStore((state) => state.notify);
  const [busy, setBusy] = useState<PdfAction | null>(null);

  const run = async (action: PdfAction, work: (pdf: PdfModule) => Promise<void>) => {
    setBusy(action);
    try {
      await work(await import('./pdf'));
    } catch (error) {
      notify({ title: 'The PDF could not be made', message: getErrorMessage(error), type: 'error' });
    } finally {
      setBusy(null);
    }
  };

  return {
    busy,
    download: (source: PdfSource) => run('download', async (pdf) => pdf.downloadPdfDocument(await source.create(pdf), source.filename)),

    print: (source: PdfSource) =>
      run('print', async (pdf) => {
        const doc = await source.create(pdf);
        if (await printBlob(doc.output('blob'))) return;
        pdf.downloadPdfDocument(doc, source.filename);
        notify({ title: 'PDF downloaded', message: 'Open the file to print it.', type: 'info' });
      }),

    whatsapp: async (source: PdfSource, to: { phone?: string | null; message: string; missing?: string }) => {
      const { phone } = to;
      if (!phone || !isPhone(phone)) {
        notify({ title: 'No phone number', message: to.missing || 'Add a phone number first, then share again.', type: 'warning' });
        return;
      }
      const native = canShareFiles();
      // Browsers only allow a new tab right after the click, so it opens before the PDF is ready.
      const tab = native ? null : window.open('about:blank', '_blank');
      let opened = false;
      await run('whatsapp', async (pdf) => {
        const doc = await source.create(pdf);
        const file = new File([doc.output('blob')], pdf.pdfFilename(source.filename), { type: 'application/pdf' });
        if (native) {
          try {
            await navigator.share({ files: [file], title: source.filename, text: to.message });
            return;
          } catch (error) {
            if (error instanceof DOMException && error.name === 'AbortError') return;
          }
        }
        pdf.downloadPdfDocument(doc, source.filename);
        const url = whatsappUrl(phone, to.message);
        if (tab) tab.location.href = url;
        else window.location.assign(url);
        opened = true;
        notify({ title: 'PDF downloaded', message: 'WhatsApp is open. Attach the file from your downloads, then send.', type: 'info' });
      });
      if (!opened) tab?.close();
    },

    email: async (source: PdfSource, to: { email?: string | null; subject: string; message: string; missing?: string }) => {
      if (!to.email) {
        notify({ title: 'No email address', message: to.missing || 'Add an email address first, then share again.', type: 'warning' });
        return;
      }
      await run('email', async (pdf) => {
        pdf.downloadPdfDocument(await source.create(pdf), source.filename);
        window.location.href = emailUrl(to.email!, to.subject, to.message);
        notify({ title: 'PDF downloaded', message: 'Attach the file from your downloads to the email, then send.', type: 'info' });
      });
    },
  };
}
