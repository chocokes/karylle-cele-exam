import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { api } from './api';

/**
 * Android / iOS: produce the PDF, then open the share sheet (save to Files, Drive, email, print…).
 *
 * Online and signed in: download the server-rendered PDF. No WebView is involved, so it is fast on low-end
 * phones and cannot take the app down if Android's WebView renderer crashes.
 * Offline, or if the server copy is not available yet (e.g. the exam has not synced): render the same report
 * HTML on-device with expo-print.
 */
export async function exportPdf(html: string, fileTitle: string, serverPath?: string): Promise<string> {
  const uri = (serverPath ? await downloadServerPdf(serverPath, fileTitle) : null) ?? (await Print.printToFileAsync({ html, base64: false })).uri;
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: fileTitle });
  }
  return uri;
}

async function downloadServerPdf(path: string, title: string): Promise<string | null> {
  if (!api.configured || !api.session?.accessToken) return null;
  const target = new File(Paths.cache, `${title.replace(/[^\w-]+/g, '-') || 'report'}.pdf`);
  const download = () =>
    File.downloadFileAsync(`${api.baseUrl}${path}`, target, {
      headers: { Authorization: `Bearer ${api.session?.accessToken ?? ''}` },
      idempotent: true,
    });
  try {
    return (await download()).uri;
  } catch {
    // Expired access token (or a transient failure): refresh once and retry, then fall back to on-device.
    try {
      return (await api.refresh()) ? (await download()).uri : null;
    } catch {
      return null;
    }
  }
}
