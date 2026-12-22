/** Verständliche Meldung, wenn sich die Kamera nicht öffnen lässt (Browser, Fully Kiosk). */
export function cameraError(e: unknown): string {
	const name = e instanceof DOMException ? e.name : '';
	if (name === 'NotAllowedError' || name === 'SecurityError') {
		return 'Die Kamera ist nicht freigegeben. Bitte im Browser (bei Fully Kiosk: Einstellungen → Web Content → „Enable Webcam Access“) erlauben.';
	}
	if (name === 'NotFoundError' || name === 'OverconstrainedError') {
		return 'Keine Kamera gefunden.';
	}
	if (typeof window !== 'undefined' && !window.isSecureContext) {
		return 'Die Kamera geht nur über eine sichere Verbindung (https).';
	}
	return 'Die Kamera lässt sich gerade nicht öffnen.';
}
