import { ChangeSet } from "@codemirror/state";
import type { CollabText } from "@earendil-works/pi-roam/v1/web";
import { deletedNoteMarkdown, type NoteTargets, resolveWikiLink, wikiLinks } from "./wiki-links.ts";

export function deletedNoteLinkChanges(markdown: string, noteId: string, targets: NoteTargets) {
	return wikiLinks(markdown).flatMap(({ from, to, target }) =>
		resolveWikiLink(target, targets)?.id === noteId ? [{ from, to, insert: deletedNoteMarkdown }] : [],
	);
}

export async function markDeletedNoteLinks(
	noteId: string,
	targets: NoteTargets,
	readText: (id: string) => CollabText | undefined,
): Promise<void> {
	const updates = [];
	for (const note of targets.byId.values()) {
		if (note.id === noteId) continue;
		const text = readText(note.id);
		if (text?.kind !== "open") throw new Error("Some notes couldn’t be checked. Try deleting again in a moment.");
		const changes = deletedNoteLinkChanges(text.session.text.toString(), noteId, targets);
		if (changes.length === 0) continue;
		if (!text.writable) throw new Error(`Couldn’t update the links in “${note.title}”.`);
		updates.push({ session: text.session, changes });
	}

	await Promise.all(
		updates.map(async ({ session, changes }) => {
			if (session.edit(ChangeSet.of(changes, session.text.length))) {
				throw new Error("A link couldn’t be updated. Try deleting the note again.");
			}
			await session.flush();
		}),
	);

	for (const note of targets.byId.values()) {
		if (note.id === noteId) continue;
		const text = readText(note.id);
		if (text?.kind !== "open" || deletedNoteLinkChanges(text.session.text.toString(), noteId, targets).length > 0) {
			throw new Error("The links changed. Review the updated list and try again.");
		}
	}
}
