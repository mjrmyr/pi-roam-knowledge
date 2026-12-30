import assert from "node:assert/strict";
import test from "node:test";
import { ChangeSet, Text } from "@codemirror/state";
import { deletedNoteLinkChanges } from "../note-deletion.ts";
import { indexNotes } from "../notes.ts";
import { deletedNoteMarkdown, noteTargets } from "../wiki-links.ts";

const targets = noteTargets([
	{ id: "removed", title: "Removed note" },
	{ id: "other", title: "Other note" },
]);

test("deletion replaces each reference with a marker and does not change surrounding text or code", () => {
	const markdown = "See [[removed|Old title]] and [[Removed note]]. Keep [[other]]. `[[removed]]` stays literal.";
	const changes = deletedNoteLinkChanges(markdown, "removed", targets);
	const updated = ChangeSet.of(changes, markdown.length)
		.apply(Text.of([markdown]))
		.toString();
	assert.equal(
		updated,
		`See ${deletedNoteMarkdown} and ${deletedNoteMarkdown}. Keep [[other]]. \`[[removed]]\` stays literal.`,
	);
	assert.deepEqual(deletedNoteLinkChanges(updated, "removed", targets), []);
	assert.deepEqual(indexNotes([{ id: "source", title: "Source", text: updated }], targets)[0]?.links, ["other"]);
});
