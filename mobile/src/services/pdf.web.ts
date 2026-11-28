import { api } from './api';

/**
 * Browsers (Windows/macOS/tablets): download the server-rendered PDF when online and the exam is synced;
 * otherwise open the report in a print window where "Save as PDF" is available (works offline).
 */
export async function exportPdf(html: string, fileTitle: string, serverPath?: string): Promise<string> {
  if (serverPath && api.session && typeof navigator !== 'undefined' && navigator.onLine) {
    try {
      const blob = await api.download(serverPath);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${fileTitle.replace(/[^\w.-]+/g, '-').toLowerCase()}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      return 'downloaded';
    } catch {
      /* fall back to client-side print */
    }
  }
  const frame = document.createElement('iframe');
  frame.style.position = 'fixed';
  frame.style.right = '0';
  frame.style.bottom = '0';
  frame.style.width = '0';
  frame.style.height = '0';
  frame.style.border = '0';
  document.body.appendChild(frame);
  const doc = frame.contentWindow!.document;
  doc.open();
  doc.write(html);
  doc.close();
  await new Promise((r) => setTimeout(r, 300));
  frame.contentWindow!.focus();
  frame.contentWindow!.print();
  setTimeout(() => frame.remove(), 60_000);
  return 'print-dialog';
}
