// Abfuhrkalender (iCal) für E2E-Tests. Termine relativ zu heute (Europe/Berlin).

/** @param {number} offsetDays */
function berlinDay(offsetDays) {
	const d = new Date(Date.now() + offsetDays * 86_400_000);
	return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' })
		.format(d)
		.replace(/-/g, '');
}

function calendar() {
	return [
		'BEGIN:VCALENDAR',
		'VERSION:2.0',
		'PRODID:-//Mock//Abfall//DE',
		'BEGIN:VEVENT',
		'UID:gelb-1',
		`DTSTART;VALUE=DATE:${berlinDay(1)}`,
		'SUMMARY:Gelbe Tonne',
		'END:VEVENT',
		'BEGIN:VEVENT',
		'UID:papier-1',
		`DTSTART;VALUE=DATE:${berlinDay(3)}`,
		'SUMMARY:Altpapier',
		'END:VEVENT',
		'BEGIN:VEVENT',
		'UID:rest',
		`DTSTART;VALUE=DATE:${berlinDay(2)}`,
		'RRULE:FREQ=WEEKLY;INTERVAL=2;COUNT=10',
		'SUMMARY:Restabfall 120l',
		'END:VEVENT',
		'END:VCALENDAR',
		''
	].join('\r\n');
}

/** Dienstplan (Outlook-Stil, P16): Frühdienst morgen 6–14 Uhr, Serie ab übermorgen */
function shifts() {
	return [
		'BEGIN:VCALENDAR',
		'VERSION:2.0',
		'PRODID:-//Mock//Dienstplan//DE',
		'BEGIN:VEVENT',
		'UID:frueh-1',
		`DTSTART;TZID=W. Europe Standard Time:${berlinDay(1)}T060000`,
		`DTEND;TZID=W. Europe Standard Time:${berlinDay(1)}T140000`,
		'SUMMARY:Frühdienst Station 3',
		'LOCATION:Klinikum Nord',
		'END:VEVENT',
		'BEGIN:VEVENT',
		'UID:nacht',
		`DTSTART;TZID=Europe/Berlin:${berlinDay(2)}T213000`,
		'DURATION:PT9H',
		'RRULE:FREQ=DAILY;COUNT=3',
		'SUMMARY:Nachtdienst',
		'END:VEVENT',
		'END:VCALENDAR',
		''
	].join('\r\n');
}

/**
 * @param {URL} url
 * @param {import('node:http').ServerResponse} res
 * @returns {boolean}
 */
export function handleWaste(url, res) {
	if (url.pathname === '/mock/waste.ics') {
		res.writeHead(200, { 'content-type': 'text/calendar; charset=utf-8' });
		res.end(calendar());
		return true;
	}
	if (url.pathname === '/mock/dienstplan.ics') {
		res.writeHead(200, { 'content-type': 'text/calendar; charset=utf-8' });
		res.end(shifts());
		return true;
	}
	if (url.pathname === '/mock/waste-redirect') {
		res.writeHead(302, { location: '/mock/waste.ics' });
		res.end();
		return true;
	}
	if (url.pathname === '/mock/no-calendar') {
		res.writeHead(200, { 'content-type': 'text/html' });
		res.end('<html><body>Kein Kalender</body></html>');
		return true;
	}
	return false;
}
