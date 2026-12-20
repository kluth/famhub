import { defineParams } from '@sveltejs/kit/params';

export const params = defineParams({
	/** Kalenderansicht am Tablet */
	calview: (param) => (param === 'week' || param === 'month' ? param : undefined),
	/** Datum im Format YYYY-MM-DD */
	isodate: (param) =>
		/^\d{4}-\d{2}-\d{2}$/.test(param) && !Number.isNaN(Date.parse(param)) ? param : undefined
});
