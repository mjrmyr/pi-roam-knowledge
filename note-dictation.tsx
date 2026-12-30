import { plugin, useComponent } from "@earendil-works/pi-roam/v1/web";
import styles from "./note-dictation.module.css";

const VoiceDictation = plugin("mjrmyr.pi-roam-voice").component<{
	target: "chat" | "note";
	onPhrase: (text: string, signal: AbortSignal) => void | Promise<void>;
}>("dictation");

export function NoteDictation({ insertTranscript }: { insertTranscript: (text: string) => void }) {
	const DictationControl = useComponent(VoiceDictation);
	if (!DictationControl) return null;
	return (
		<div className={styles.dictation}>
			<DictationControl target="note" onPhrase={insertTranscript} />
		</div>
	);
}
