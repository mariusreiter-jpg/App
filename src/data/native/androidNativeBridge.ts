/**
 * Brücke zum nativen Android-Teilen-Menü (`NativeShareBridge.kt` -> FileProvider).
 * Im normalen Browser gibt die Funktion `false` zurück und fällt auf Web Share / Download zurück.
 */

interface AndroidNativeShareInterface {
  shareBase64File?: (
    fileName: string,
    mimeType: string,
    base64Data: string,
    folder: string
  ) => boolean;
}

function bytesToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export function shareViaAndroidNativeBridge(params: {
  fileName: string;
  mimeType: string;
  content: Uint8Array | string;
  folder: 'exports' | 'backups';
}): boolean {
  if (typeof window === 'undefined') return false;
  const bridge = (
    window as unknown as {
      AndroidNativeShare?: AndroidNativeShareInterface;
    }
  ).AndroidNativeShare;

  if (!bridge?.shareBase64File) return false;

  const bytes =
    typeof params.content === 'string'
      ? new TextEncoder().encode(params.content)
      : params.content;

  const base64 = bytesToBase64(bytes);
  return Boolean(
    bridge.shareBase64File(
      params.fileName,
      params.mimeType,
      base64,
      params.folder
    )
  );
}
