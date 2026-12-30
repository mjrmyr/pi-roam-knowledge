import type { EditorState, TransactionSpec } from "@codemirror/state";

type SpeechResult = { readonly isFinal: boolean; readonly 0: { readonly transcript: string } };
type SpeechResults = { readonly resultIndex: number; readonly results: ArrayLike<SpeechResult> };
type BrowserDictation = {
	continuous: boolean;
	lang: string;
	onstart: (() => void) | null;
	onresult: ((event: SpeechResults) => void) | null;
	onerror: ((event: { error: string }) => void) | null;
	onend: (() => void) | null;
	start(): void;
	stop(): void;
	abort(): void;
};
type SpeechRecognition = new () => BrowserDictation;

type DictationEvents = {
	listening(): void;
	transcribed(text: string): void;
	ended(error?: string): void;
};

export function browserSpeechRecognition() {
	const browser: Window & { SpeechRecognition?: SpeechRecognition; webkitSpeechRecognition?: SpeechRecognition } =
		window;
	return browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
}

export function startDictation(Recognition: SpeechRecognition, language: string, events: DictationEvents) {
	const recognition = new Recognition();
	let nextFinalResult = 0;
	recognition.continuous = true;
	recognition.lang = language;
	recognition.onstart = events.listening;
	recognition.onresult = ({ resultIndex, results }) => {
		for (let index = Math.max(resultIndex, nextFinalResult); index < results.length; index += 1) {
			const result = results[index];
			if (!result.isFinal) break;
			nextFinalResult = index + 1;
			events.transcribed(result[0].transcript);
		}
	};
	recognition.onerror = ({ error }) => finish(error);
	recognition.onend = () => finish();
	recognition.start();

	function detach() {
		recognition.onstart = null;
		recognition.onresult = null;
		recognition.onerror = null;
		recognition.onend = null;
	}

	function finish(error?: string) {
		detach();
		events.ended(error);
	}

	return {
		stop() {
			recognition.stop();
		},
		cancel() {
			detach();
			recognition.abort();
		},
	};
}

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
