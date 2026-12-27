/**
 * Paketverfolgung: Sendungsnummern säubern, den Paketdienst erraten, Links zur
 * Sendungsverfolgung und die Antwort der DHL-API lesen. Reine Logik ohne Netz.
 */
import { localDate, localTime } from './time.js';

export const CARRIERS = {
	dhl: { name: 'DHL', icon: '📦' },
	hermes: { name: 'Hermes', icon: '📦' },
	dpd: { name: 'DPD', icon: '📦' },
	gls: { name: 'GLS', icon: '📦' },
	ups: { name: 'UPS', icon: '📦' },
	amazon: { name: 'Amazon', icon: '📦' },
	other: { name: 'Anderer Dienst', icon: '📦' }
} as const;
export type Carrier = keyof typeof CARRIERS;

export type ParcelStatus = 'unknown' | 'pre' | 'transit' | 'out' | 'delivered' | 'failed';

export const STATUS_LABELS: Record<ParcelStatus, string> = {
	unknown: 'Noch keine Info',
	pre: 'Angekündigt',
	transit: 'Unterwegs',
	out: 'In Zustellung',
	delivered: 'Zugestellt',
	failed: 'Problem bei der Zustellung'
};

export const MAX_PARCELS = 30;
export const PARCEL_LABEL_MAX = 40;
/** Zugestellte Pakete bleiben so lange sichtbar */
export const DELIVERED_KEEP_DAYS = 3;
/** Pakete ohne Verfolgung verschwinden nach so vielen Tagen */
export const MANUAL_KEEP_DAYS = 30;

export function isCarrier(v: string): v is Carrier {
	return Object.hasOwn(CARRIERS, v);
}

/** Leerzeichen und Striche raus, Großbuchstaben; null, wenn es keine Sendungsnummer sein kann */
export function cleanNumber(input: string): string | null {
	const n = input.replace(/[\s\-./]/g, '').toUpperCase();
	return /^[A-Z0-9]{6,40}$/.test(n) ? n : null;
}

/** Dienst anhand des Nummernformats raten (bei 14 Ziffern ist es meist DPD) */
export function guessCarrier(number: string): Carrier {
	if (/^1Z[0-9A-Z]{16}$/.test(number)) return 'ups';
	if (/^TBA\d{12}$/.test(number)) return 'amazon';
	if (/^H\d{19,20}$/.test(number)) return 'hermes';
	if (/^(JJD|JVGL)\d{10,}$/.test(number) || /^00340\d{15}$/.test(number)) return 'dhl';
	if (/^[A-Z]{2}\d{9}DE$/.test(number)) return 'dhl';
	if (/^\d{12}$/.test(number) || /^\d{20}$/.test(number)) return 'dhl';
	if (/^\d{14}$/.test(number)) return 'dpd';
	if (/^\d{11}$/.test(number) || /^(?=.*[A-Z])[A-Z0-9]{8}$/.test(number)) return 'gls';
	return 'other';
}

/** Seite zur Sendungsverfolgung beim Paketdienst (null: keine öffentliche Seite) */
export function trackingUrl(carrier: Carrier, number: string): string | null {
	const n = encodeURIComponent(number);
	switch (carrier) {
		case 'dhl':
			return `https://www.dhl.de/de/privatkunden/pakete-empfangen/verfolgen.html?piececode=${n}`;
		case 'hermes':
			return `https://www.myhermes.de/empfangen/sendungsverfolgung/sendungsinformation#${n}`;
		case 'dpd':
			return `https://tracking.dpd.de/status/de_DE/parcel/${n}`;
		case 'gls':
			return `https://gls-group.com/DE/de/paketverfolgung?match=${n}`;
		case 'ups':
			return `https://www.ups.com/track?loc=de_DE&tracknum=${n}`;
		default:
			return null;
	}
}

export type TrackResult = {
	status: ParcelStatus;
	statusText: string | null;
	location: string | null;
	expectedFrom: Date | null;
	expectedTo: Date | null;
	deliveredAt: Date | null;
};

function isRecord(v: unknown): v is Record<string, unknown> {
	return !!v && typeof v === 'object' && !Array.isArray(v);
}

function text(v: unknown, max = 160): string | null {
	return typeof v === 'string' && v.trim() ? v.replace(/\s+/g, ' ').trim().slice(0, max) : null;
}

function date(v: unknown): Date | null {
	if (typeof v !== 'string') return null;
	const d = new Date(v);
	return Number.isNaN(d.getTime()) ? null : d;
}

const OUT_FOR_DELIVERY = /zustellung|zustellfahrzeug|zusteller|out for delivery|with courier/i;

/** Antwort der DHL-API „Shipment Tracking – Unified“ lesen */
export function parseDhl(body: unknown): TrackResult | null {
	const shipment =
		isRecord(body) && Array.isArray(body.shipments) && isRecord(body.shipments[0])
			? body.shipments[0]
			: null;
	if (!shipment) return null;
	const st = isRecord(shipment.status) ? shipment.status : {};
	const code = text(st.statusCode);
	const statusText = text(st.description) ?? text(st.status);
	let status: ParcelStatus =
		code === 'pre-transit'
			? 'pre'
			: code === 'transit'
				? 'transit'
				: code === 'delivered'
					? 'delivered'
					: code === 'failure'
						? 'failed'
						: 'unknown';
	if (status === 'transit' && statusText && OUT_FOR_DELIVERY.test(statusText)) status = 'out';
	const address =
		isRecord(st.location) && isRecord(st.location.address) ? st.location.address : null;
	const frame = isRecord(shipment.estimatedDeliveryTimeFrame)
		? shipment.estimatedDeliveryTimeFrame
		: null;
	const eta = date(shipment.estimatedTimeOfDelivery);
	return {
		status,
		statusText,
		location: text(address?.addressLocality, 80),
		expectedFrom: date(frame?.estimatedFrom) ?? eta,
		expectedTo: date(frame?.estimatedThrough) ?? null,
		deliveredAt: status === 'delivered' ? (date(st.timestamp) ?? null) : null
	};
}

/** „heute 10:00–14:00“, „morgen“, „Mo 28.12.“ */
export function expectedText(
	from: Date | null,
	to: Date | null,
	timeZone: string,
	today: string,
	tomorrow: string
): string | null {
	if (!from) return null;
	const day = localDate(from, timeZone);
	const dayText =
		day === today
			? 'heute'
			: day === tomorrow
				? 'morgen'
				: new Intl.DateTimeFormat('de-DE', {
						timeZone,
						weekday: 'short',
						day: 'numeric',
						month: 'numeric'
					})
						.format(from)
						.replace(/^(\p{L}+)\.?,?/u, '$1');
	if (!to || localDate(to, timeZone) !== day) return dayText;
	return `${dayText} ${localTime(from, timeZone)}–${localTime(to, timeZone)}`;
}

export type ParcelLike = {
	id: string;
	label: string | null;
	carrier: string;
	status: string;
	statusText: string | null;
	expectedFrom: Date | null;
	deliveredAt: Date | null;
	/** Geschenk: am Tablet nur neutral („Paket von DHL“) */
	gift?: boolean;
};

/** Was heute an Paketen wichtig ist: in Zustellung, heute erwartet, heute angekommen */
export function parcelsToday(list: ParcelLike[], timeZone: string, today: string) {
	const name = (p: ParcelLike) =>
		(!p.gift && p.label) ||
		`Paket von ${isCarrier(p.carrier) ? CARRIERS[p.carrier].name : p.carrier}`;
	const out = list.filter((p) => p.status === 'out').map(name);
	const expected = list
		.filter(
			(p) =>
				p.status !== 'out' &&
				p.status !== 'delivered' &&
				!!p.expectedFrom &&
				localDate(p.expectedFrom, timeZone) === today
		)
		.map(name);
	const arrived = list
		.filter(
			(p) =>
				p.status === 'delivered' && !!p.deliveredAt && localDate(p.deliveredAt, timeZone) === today
		)
		.map((p) => ({ name: name(p), where: p.statusText }));
	return { out, expected, arrived };
}
