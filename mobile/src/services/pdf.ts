import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

/**
 * Android / iOS: render the report HTML to a PDF file on-device (works offline) and open the share sheet
 * (save to Files, Drive, email, print…).
 */
export async function exportPdf(html: string, fileTitle: string, _serverPath?: string): Promise<string> {
  const { uri } = await Print.printToFileAsync({ html, base64: false });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: fileTitle });
  }
  return uri;
}
