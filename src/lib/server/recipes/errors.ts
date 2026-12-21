export class RecipeError extends Error {}

export function unreachable(source: string, e: unknown): never {
	throw new RecipeError(
		`${source} ist nicht erreichbar: ${e instanceof Error ? e.message : String(e)}`
	);
}

export function cleanSteps(text: string): string[] {
	return text
		.split(/\r?\n+/)
		.map((s) =>
			s
				.replace(/^\s*(?:step\s*\d+|schritt\s*\d+|\d+[.)])\s*[:.-]?\s*/i, '')
				.replace(/\s+/g, ' ')
				.trim()
		)
		.filter((s) => s.length > 1)
		.slice(0, 40);
}
