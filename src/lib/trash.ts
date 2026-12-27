/** Ein gelöschter Termin, wie er im Papierkorb liegt (Zeiten als ISO-Text) */
export type TrashedEvent = {
	title: string;
	description: string | null;
	location: string | null;
	allDay: boolean;
	startDate: string | null;
	endDate: string | null;
	startAt: string;
	endAt: string;
	memberIds: string[];
	/** War Teil einer Serie – zurück kommt nur dieser eine Termin */
	recurring: boolean;
};
