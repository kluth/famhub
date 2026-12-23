// Ersatz für WebUntis (JSON-RPC, Token, App-Daten) und die Untis-Schulsuche in E2E-Tests
export const UNTIS_LOGIN = { user: 'lina.eltern', password: 'geheim', school: 'demo-schule' };
const SESSION = 'mock-session-1';
const STUDENT = { id: 4711, name: 'Lina Muster' };

const GRID = [
	[755, 840],
	[845, 930],
	[950, 1035],
	[1040, 1125],
	[1135, 1220],
	[1225, 1310]
];
const SUBJECTS = [
	['M', 'Mathematik'],
	['D', 'Deutsch'],
	['E', 'Englisch'],
	['SU', 'Sachunterricht'],
	['KU', 'Kunst'],
	['SP', 'Sport']
];

let state = { logins: 0, timetables: 0, logouts: 0 };

/** @param {number} n */
function toDate(n) {
	const s = String(n);
	return new Date(
		Date.UTC(Number(s.slice(0, 4)), Number(s.slice(4, 6)) - 1, Number(s.slice(6, 8)))
	);
}

/** @param {Date} d */
function toNumber(d) {
	return d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
}

/** Jeden Schultag: 1. Stunde fällt aus, 2. Stunde Vertretung, 3. Stunde anderer Raum */
function timetable(/** @type {number} */ start, /** @type {number} */ end) {
	/** @type {Record<string, unknown>[]} */
	const out = [];
	for (let d = toDate(start); toNumber(d) <= end; d.setUTCDate(d.getUTCDate() + 1)) {
		const wd = d.getUTCDay();
		if (wd === 0 || wd === 6) continue;
		const date = toNumber(d);
		GRID.forEach(([s, e], i) => {
			const [su, long] = SUBJECTS[(i + wd) % SUBJECTS.length];
			/** @type {Record<string, unknown>} */
			const lesson = {
				id: date * 10 + i,
				date,
				startTime: s,
				endTime: e,
				kl: [{ id: 1, name: '3a' }],
				te: [{ id: 10 + i, name: `L${i}` }],
				su: [{ id: 100 + i, name: su, longname: long }],
				ro: [{ id: 200 + i, name: `R${i + 1}`, longname: `Raum ${i + 1}` }]
			};
			if (i === 0) lesson.code = 'cancelled';
			if (i === 1) lesson.te = [{ id: 99, name: 'VER', orgid: 10 + i, orgname: `L${i}` }];
			if (i === 2) {
				lesson.code = 'irregular';
				lesson.ro = [{ id: 299, name: 'Aula', longname: 'Aula', orgid: 202, orgname: 'R3' }];
			}
			out.push(lesson);
		});
	}
	return out;
}

/**
 * @param {URL} url
 * @param {import('node:http').IncomingMessage} req
 * @param {(status: number, body?: unknown, headers?: Record<string, string>) => void} send
 * @param {import('node:http').ServerResponse} res
 */
export async function handleUntis(url, req, send, res) {
	if (url.pathname === '/untis-search') {
		const body = await json(req);
		const search = String(body?.params?.[0]?.search ?? '').toLowerCase();
		if (search.length < 3 || search === 'schule') {
			return (
				send(200, {
					id: body?.id,
					jsonrpc: '2.0',
					error: { code: -6003, message: 'too many results' }
				}),
				true
			);
		}
		const schools = search.includes('linden')
			? [
					{
						server: 'demo.webuntis.com',
						loginName: UNTIS_LOGIN.school,
						displayName: 'Grundschule am Lindenplatz',
						address: 'Musterstadt'
					},
					{ server: 'evil.example.com', loginName: 'x', displayName: 'Böse', address: '' }
				]
			: [];
		return (
			send(200, { id: body?.id, jsonrpc: '2.0', result: { size: schools.length, schools } }),
			true
		);
	}
	if (!url.pathname.startsWith('/untis/')) return false;
	const path = url.pathname.slice('/untis'.length);
	const cookie = String(req.headers.cookie ?? '');
	const authed = cookie.includes(`JSESSIONID=${SESSION}`);

	if (path === '/_state') return (send(200, state), true);
	if (path === '/_reset') {
		state = { logins: 0, timetables: 0, logouts: 0 };
		return (send(200, {}), true);
	}
	if (path === '/WebUntis/api/token/new') {
		if (!authed) return (send(401), true);
		res.writeHead(200, { 'content-type': 'text/plain' });
		res.end('mock.jwt.token');
		return true;
	}
	if (path === '/WebUntis/api/rest/view/v1/app/data') {
		if (!authed || req.headers.authorization !== 'Bearer mock.jwt.token') return (send(401), true);
		return (
			send(200, {
				user: {
					person: { id: 99, displayName: 'Eltern' },
					students: [{ id: STUDENT.id, displayName: STUDENT.name }]
				}
			}),
			true
		);
	}
	if (path !== '/WebUntis/jsonrpc.do') return (send(404), true);
	const body = await json(req);
	const reply = (/** @type {unknown} */ result) =>
		send(200, { id: body?.id, jsonrpc: '2.0', result });
	const error = (/** @type {number} */ code, /** @type {string} */ message) =>
		send(200, { id: body?.id, jsonrpc: '2.0', error: { code, message } });
	if (url.searchParams.get('school') !== UNTIS_LOGIN.school)
		return (error(-8500, 'invalid schoolname'), true);
	switch (body?.method) {
		case 'authenticate': {
			state.logins++;
			/** @type {Params} */
			const p = body.params ?? {};
			if (p.user !== UNTIS_LOGIN.user || p.password !== UNTIS_LOGIN.password) {
				return (error(-8504, 'bad credentials'), true);
			}
			return (reply({ sessionId: SESSION, personType: 12, personId: 99, klasseId: 1 }), true);
		}
		case 'logout':
			state.logouts++;
			return (reply(null), true);
	}
	if (!authed) return (error(-8520, 'not authenticated'), true);
	switch (body?.method) {
		case 'getTimegridUnits':
			return (
				reply(
					[2, 3, 4, 5, 6].map((day) => ({
						day,
						timeUnits: GRID.map(([startTime, endTime], i) => ({
							name: String(i + 1),
							startTime,
							endTime
						}))
					}))
				),
				true
			);
		case 'getKlassen':
			return (reply([{ id: 1, name: '3a', longName: 'Klasse 3a' }]), true);
		case 'getTimetable': {
			const o = body.params?.options ?? {};
			if (o.element?.id !== STUDENT.id || o.element?.type !== 5)
				return (error(-8509, 'no right'), true);
			state.timetables++;
			return (reply(timetable(o.startDate ?? 0, o.endDate ?? 0)), true);
		}
	}
	return (error(-32601, 'method not found'), true);
}

/**
 * @typedef {{ element?: { id?: number; type?: number }; startDate?: number; endDate?: number }} Options
 * @typedef {{ user?: string; password?: string; options?: Options; search?: string }} Params
 * @typedef {{ id?: string; method?: string; params?: Params & Params[] }} RpcBody
 */

/** @param {import('node:http').IncomingMessage} req @returns {Promise<RpcBody>} */
async function json(req) {
	const chunks = [];
	for await (const chunk of req) chunks.push(chunk);
	try {
		const parsed = /** @type {unknown} */ (
			JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')
		);
		return parsed && typeof parsed === 'object' ? /** @type {RpcBody} */ (parsed) : {};
	} catch {
		return {};
	}
}
