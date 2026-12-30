import { type NoteTargets, noteTargets, resolveWikiLink, wikiLinks } from "./wiki-links.ts";

export type Note = { id: string; title: string; text: string; links: string[] };
type Entry = Omit<Note, "links">;

export function indexNotes(entries: readonly Entry[], targets: NoteTargets = noteTargets(entries)): Note[] {
	return entries.map((entry) => {
		const links = new Set<string>();
		for (const { target } of wikiLinks(entry.text)) {
			const id = resolveWikiLink(target, targets)?.id;
			if (id && id !== entry.id) links.add(id);
		}
		return { ...entry, links: [...links] };
	});
}
