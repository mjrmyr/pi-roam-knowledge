import { ChangeSet } from "@codemirror/state";
import type { CollabText } from "@earendil-works/pi-roam/v1/web";
import { type NoteTargets, stabilizeWikiLinks } from "./wiki-links.ts";

export async function preserveNoteLinks(
	noteId: string,
	targets: NoteTargets,
	readText: (id: string) => CollabText | undefined,
): Promise<void> {
	const updates = [];
	for (const entry of targets.byId.values()) {
		const text = readText(entry.id);
		if (text?.kind !== "open") throw new Error("Some notes couldn’t be read. Wait for them to load and try again.");
		const changes = stabilizeWikiLinks(text.session.text.toString(), targets, (_link, note) => note.id === noteId);
		if (!changes.length) continue;
		if (!text.writable) throw new Error(`“${entry.title}” links here, but you don’t have permission to update it.`);
		updates.push({ session: text.session, changes });
	}
	await Promise.all(
		updates.map(async ({ session, changes }) => {
			if (session.edit(ChangeSet.of(changes, session.text.length))) {
				throw new Error("A link couldn’t be updated. Try renaming the note again.");
			}
			await session.flush();
		}),
	);
	for (const entry of targets.byId.values()) {
		const text = readText(entry.id);
		if (
			text?.kind !== "open" ||
			stabilizeWikiLinks(text.session.text.toString(), targets, (_link, note) => note.id === noteId).length
		) {
			throw new Error("Another edit changed a link. Try renaming the note again.");
		}
	}
}
