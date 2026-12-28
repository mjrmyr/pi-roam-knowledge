export type Note = { id: string; title: string; text: string; links: string[] };
type Entry = Omit<Note, "links">;

export function indexNotes(entries: readonly Entry[]): Note[] {
	const titles = new Map<string, string | null>();
	const ids = new Set<string>();
	for (const entry of entries) {
		ids.add(entry.id);
		const key = entry.title.trim().toLowerCase();
		titles.set(key, titles.has(key) ? null : entry.id);
	}
	return entries.map((entry) => {
		const links = new Set<string>();
		for (const match of entry.text.matchAll(/\[\[([^[\]\n]+)\]\]/g)) {
			const target = match[1]?.split("|")[0]?.trim();
			if (!target) continue;
			const id = ids.has(target) ? target : titles.get(target.toLowerCase());
			if (id && id !== entry.id) links.add(id);
		}
		return { ...entry, links: [...links] };
	});
}
