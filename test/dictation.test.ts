import assert from "node:assert/strict";
import test from "node:test";
import { EditorState } from "@codemirror/state";
import { insertDictation } from "../dictation.ts";

test("dictation replaces the selection and joins later speech without consuming the next word", () => {
	const state = EditorState.create({ doc: "First draft today.", selection: { anchor: 6, head: 11 } });
	const replacement = insertDictation(state, " notes ");
	assert.ok(replacement);
	const replaced = state.update(replacement).state;
	assert.equal(replaced.doc.toString(), "First notes today.");
	const followup = insertDictation(replaced, "for Knowledge");
	assert.ok(followup);
	assert.equal(replaced.update(followup).state.doc.toString(), "First notes for Knowledge today.");
});

test("dictation keeps punctuation and unspaced scripts together", () => {
	const english = EditorState.create({ doc: "Hello", selection: { anchor: 5 } });
	const punctuation = insertDictation(english, ", world!");
	assert.ok(punctuation);
	assert.equal(english.update(punctuation).state.doc.toString(), "Hello, world!");
	const japanese = EditorState.create({ doc: "今日は", selection: { anchor: 3 } });
	const continuation = insertDictation(japanese, "晴れ");
	assert.ok(continuation);
	assert.equal(japanese.update(continuation).state.doc.toString(), "今日は晴れ");
	assert.equal(insertDictation(english, "   "), undefined);
});
