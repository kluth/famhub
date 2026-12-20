// See https://svelte.dev/docs/kit/types#app.d.ts
import type { Device, Family, Member, Session, User } from '#lib/server/db/schema.js';

declare global {
	namespace App {
		interface Locals {
			/** Angemeldeter Erwachsener (Browser-Sitzung) */
			user: User | null;
			session: Session | null;
			/** Aktive Familie des angemeldeten Erwachsenen */
			family: Family | null;
			/** Mitgliedsprofil des angemeldeten Erwachsenen in der aktiven Familie */
			member: Member | null;
			/** Gekoppeltes Kiosk-Tablet */
			device: Device | null;
			deviceFamily: Family | null;
		}
	}
}

export {};
