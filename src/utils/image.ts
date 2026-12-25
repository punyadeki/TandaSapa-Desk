/** Read an image file as a PNG/JPEG data URL, downscaled so documents stay small enough for Firestore */
export function readImageFile(file: File, maxSide: number, type: 'image/png' | 'image/jpeg' = 'image/png'): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL(type, 0.82));
      };
      img.onerror = () => reject(new Error('Gambar tidak bisa dibaca'));
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
