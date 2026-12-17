const LARGEST_FILE = 300 * 1024;
const SIDES = [640, 480, 360, 256];

const toDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('This picture could not be read.'));
    reader.readAsDataURL(blob);
  });

/**
 * Turns a picture from this device into a PNG that can be kept with the shop. The API stores nothing else.
 * A detailed photo is made smaller until it fits, rather than being refused.
 */
export async function pngFromFile(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('This file is not a picture this browser can open. Choose a PNG or JPEG.');
  });
  try {
    for (const side of SIDES) {
      const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (blob && blob.size <= LARGEST_FILE) return await toDataUrl(blob);
    }
  } finally {
    bitmap.close();
  }
  throw new Error('This picture is too detailed to store. Choose a simpler one.');
}
