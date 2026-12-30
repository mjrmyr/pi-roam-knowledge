import { Button } from "@earendil-works/elanor-react";
import { useLayoutEffect, useRef, useState } from "react";
import { browserSpeechRecognition, startDictation } from "./dictation.ts";
import styles from "./note-dictation.module.css";

type Phase = "idle" | "starting" | "listening" | "stopping";

export function NoteDictation({ insertTranscript }: { insertTranscript: (text: string) => void }) {
	const recognition = browserSpeechRecognition();
	const active = useRef<ReturnType<typeof startDictation>>(null);
	const [phase, setPhase] = useState<Phase>("idle");
	const [error, setError] = useState<string>();

	useLayoutEffect(
		() => () => {
			active.current?.cancel();
			active.current = null;
		},
		[],
	);

	function toggleDictation() {
		if (active.current) {
			if (phase === "starting") {
				active.current.cancel();
				active.current = null;
				setPhase("idle");
			} else {
				setPhase("stopping");
				active.current.stop();
			}
			return;
		}
		if (!recognition) return;
		setError(undefined);
		setPhase("starting");
		try {
			active.current = startDictation(recognition, navigator.language, {
				listening() {
					setPhase((previous) => (previous === "starting" ? "listening" : previous));
				},
				transcribed: insertTranscript,
				ended(reason) {
					active.current = null;
					setPhase("idle");
					if (reason) setError(dictationError(reason));
				},
			});
		} catch {
			setPhase("idle");
			setError(dictationError("unavailable"));
		}
	}

	if (!recognition) return null;
	const status =
		error ??
		(phase === "starting"
			? "Starting microphone…"
			: phase === "listening"
				? "Listening…"
				: phase === "stopping"
					? "Finishing…"
					: "");
	return (
		<div className={styles.dictation}>
			<Button
				type="button"
				hierarchy="tertiary"
				density="compact"
				disabled={phase === "stopping"}
				title="Dictate with your browser’s speech service"
				onClick={toggleDictation}
			>
				{phase === "idle" ? "Dictate" : "Stop dictation"}
			</Button>
			<output className={styles.status}>{status}</output>
		</div>
	);
}

function dictationError(reason: string) {
	switch (reason) {
		case "not-allowed":
		case "service-not-allowed":
			return "Allow microphone access in your browser to dictate.";
		case "audio-capture":
			return "No microphone is available.";
		case "no-speech":
			return "No speech was heard. Try again.";
		case "network":
			return "The browser’s speech service could not connect. Try again.";
		case "language-not-supported":
			return "The browser’s speech service does not support your language.";
		default:
			return "Dictation is unavailable. Try your keyboard’s microphone instead.";
	}
}
