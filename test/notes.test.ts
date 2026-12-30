import assert from "node:assert/strict";
import test from "node:test";
import { EditorState } from "@codemirror/state";

import { liveMarkdown } from "../live-markdown.ts";

import { indexNotes } from "../notes.ts";
import { noteTargets, resolveWikiLink, wikiLinks } from "../wiki-links.ts";

test("resolves titles and stable references without duplicate or self links", () => {
	const notes = indexNotes([
		{ id: "a", title: "First", text: "[[second]] [[b|old label]] [[First]] [[missing]]" },
		{ id: "b", title: "Second", text: "[[ First ]]" },
	]);
	assert.deepEqual(
		notes.map((note) => note.links),
		[["b"], ["a"]],
	);
});
test("ambiguous titles need an explicit id", () => {
	const duplicate = { title: "Draft", text: "" };
	const notes = indexNotes([
		{ id: "a", title: "Topic", text: "[[Draft]] [[c|Draft]]" },
		{ ...duplicate, id: "b" },
		{ ...duplicate, id: "c" },
	]);
	assert.deepEqual(notes[0]?.links, ["c"]);
});

test("resolves stable links against the current title, not a stored label", () => {
	const targets = noteTargets([{ id: "stable-id", title: "New title" }]);
	const [link] = wikiLinks("Continues [[stable-id|Old title]]");
	assert.equal(resolveWikiLink(link?.target ?? "", targets)?.title, "New title");
});

test("typing a resolved link stores its ID while leaving unknown names and code alone", () => {
	const targets = noteTargets([{ id: "first-id", title: "First note" }]);
	const state = EditorState.create({ extensions: liveMarkdown(targets, () => undefined) });
	const input = "[[First note]] [[Unknown note]] `[[First note]]`";
	const transaction = state.update({ changes: { from: 0, insert: input }, userEvent: "input.paste" });
	assert.equal(transaction.newDoc.toString(), "[[first-id]] [[Unknown note]] `[[First note]]`");
});
