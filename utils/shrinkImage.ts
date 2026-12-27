const SMALL_ENOUGH = 1024 * 1024;

/** Phone photos are often 5–10 MB. Scales one down to a JPEG that is still
 * sharp enough to read; anything it can't handle is returned unchanged. */
export const shrinkImage = async (file: File, longestSide = 1800): Promise<File> => {
    if (!file.type.startsWith('image/') || file.size <= SMALL_ENOUGH) return file;
    const source = URL.createObjectURL(file);
    try {
        const image = new Image();
        image.src = source;
        await image.decode();
        const scale = Math.min(1, longestSide / Math.max(image.naturalWidth, image.naturalHeight));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(image.naturalWidth * scale);
        canvas.height = Math.round(image.naturalHeight * scale);
        const context = canvas.getContext('2d');
        if (!context) return file;
        context.fillStyle = '#ffffff'; // JPEG has no transparency
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.85));
        if (!blob || blob.size >= file.size) return file;
        return new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
    } catch {
        return file;
    } finally {
        URL.revokeObjectURL(source);
    }
};
