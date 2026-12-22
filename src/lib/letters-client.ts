/**
 * Fotos eines Elternbriefs im Browser verkleinern: Handys liefern 4–12 MB, der Server nimmt
 * pro Anfrage 1 MB. Text bleibt bei ~1400 px gut lesbar.
 */
import { MAX_PAGE_BYTES, PAGE_EDGE } from './letters';
import { fitInside } from './photos';

function toJpeg(c: HTMLCanvasElement, quality: number) {
	return new Promise<Blob>((resolve, reject) =>
		c.toBlob(
			(b) => (b ? resolve(b) : reject(new Error('Kodieren fehlgeschlagen'))),
			'image/jpeg',
			quality
		)
	);
}

export async function shrinkPage(file: File): Promise<File> {
	if (file.type === 'application/pdf') return file;
	const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
	try {
		let edge = PAGE_EDGE;
		for (;;) {
			const size = fitInside(bitmap.width, bitmap.height, edge);
			const c = document.createElement('canvas');
			c.width = size.width;
			c.height = size.height;
			const ctx = c.getContext('2d');
			if (!ctx) throw new Error('Kein Canvas');
			ctx.fillStyle = '#fff';
			ctx.fillRect(0, 0, c.width, c.height);
			ctx.imageSmoothingQuality = 'high';
			ctx.drawImage(bitmap, 0, 0, size.width, size.height);
			for (const q of [0.8, 0.7, 0.6, 0.5]) {
				const blob = await toJpeg(c, q);
				if (blob.size <= MAX_PAGE_BYTES) {
					return new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', {
						type: 'image/jpeg'
					});
				}
			}
			edge = Math.round(edge * 0.8);
			if (edge < 600) throw new Error('Foto lässt sich nicht verkleinern');
		}
	} finally {
		bitmap.close();
	}
}
