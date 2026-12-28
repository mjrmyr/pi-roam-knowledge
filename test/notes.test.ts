import assert from "node:assert/strict";
import test from "node:test";
import { indexNotes } from "../notes.ts";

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
