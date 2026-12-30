import type { EditorState, TransactionSpec } from "@codemirror/state";

const unspacedScript = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u;

function wordSeparator(left: string, right: string) {
	const lastCharacter = [...left].at(-1) ?? "";
	const firstCharacter = [...right][0] ?? "";
	return /[\p{L}\p{M}\p{N}.,!?;:…]/u.test(lastCharacter) &&
		/[\p{L}\p{M}\p{N}]/u.test(firstCharacter) &&
		!unspacedScript.test(lastCharacter) &&
		!unspacedScript.test(firstCharacter)
		? " "
		: "";
}

export function insertDictation(state: EditorState, transcript: string): TransactionSpec | undefined {
	const text = transcript.trim();
	if (!text) return undefined;
	const { from, to } = state.selection.main;
	const prefix = wordSeparator(state.sliceDoc(Math.max(0, from - 2), from), text);
	const suffix = wordSeparator(text, state.sliceDoc(to, to + 2));
	return {
		changes: { from, to, insert: prefix + text + suffix },
		selection: { anchor: from + prefix.length + text.length },
		scrollIntoView: true,
		userEvent: "input.dictation",
	};
}
