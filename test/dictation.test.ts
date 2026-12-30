import assert from "node:assert/strict";
import test from "node:test";
import { EditorState } from "@codemirror/state";
import { insertDictation, startDictation } from "../dictation.ts";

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

type SpeechEngine = InstanceType<Parameters<typeof startDictation>[0]>;

class FakeSpeechEngine implements SpeechEngine {
	static latest: FakeSpeechEngine;
	continuous = false;
	lang = "";
	onstart: SpeechEngine["onstart"] = null;
	onresult: SpeechEngine["onresult"] = null;
	onerror: SpeechEngine["onerror"] = null;
	onend: SpeechEngine["onend"] = null;
	stopped = false;
	aborted = false;

	constructor() {
		FakeSpeechEngine.latest = this;
	}

	start() {}

	stop() {
		this.stopped = true;
	}

	abort() {
		this.aborted = true;
	}

	speak(resultIndex: number, ...phrases: { text: string; final: boolean }[]) {
		this.onresult?.({
			resultIndex,
			results: phrases.map(({ text, final }) => ({ 0: { transcript: text }, isFinal: final })),
		});
	}
}

test("only new final phrases are inserted, including the last phrase after stop", () => {
	const transcript: string[] = [];
	const dictation = startDictation(FakeSpeechEngine, "en-US", {
		listening() {},
		transcribed(text) {
			transcript.push(text);
		},
		ended() {},
	});
	const speech = FakeSpeechEngine.latest;
	assert.equal(speech.lang, "en-US");
	assert.equal(speech.continuous, true);
	speech.speak(0, { text: "firs", final: false });
	assert.deepEqual(transcript, []);
	speech.speak(0, { text: "first", final: true });
	dictation.stop();
	assert.equal(speech.stopped, true);
	speech.speak(0, { text: "first", final: true }, { text: "second", final: true });
	speech.onend?.();
	assert.deepEqual(transcript, ["first", "second"]);
	assert.equal(speech.onresult, null);
});

test("cancel detaches callbacks and aborts speech recognition", () => {
	const dictation = startDictation(FakeSpeechEngine, "en-US", {
		listening() {},
		transcribed() {
			assert.fail("Dictation inserted text after it was cancelled");
		},
		ended() {},
	});
	dictation.cancel();
	const speech = FakeSpeechEngine.latest;
	speech.speak(0, { text: "discard me", final: true });
	assert.equal(speech.onend, null);
	assert.equal(speech.aborted, true);
});
