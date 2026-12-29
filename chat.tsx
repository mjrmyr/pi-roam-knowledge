import { Button, Heading, Text } from "@earendil-works/elanor-react";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import { AgentConversation, SessionPresence } from "@earendil-works/pi-roam/v1/sessions";
import { ErrorLine, NotAvailable, PiMark, useHeld, useWatch } from "@earendil-works/pi-roam/v1/web";
import { useMainConversation } from "@earendil-works/pi-roam/v1/web/sessions";
import {
	AttachDrop,
	SessionComposer,
	type SessionComposerHandle,
	Transcript,
	TranscriptDock,
	useMarkRead,
} from "@earendil-works/pi-roam/v1/web/transcript";
import { useRef } from "react";
import styles from "./chat.module.css";
import controls from "./notebook.module.css";

const NO_READ = [] as const;

export function Chat({ session, title }: { session: SessionId; title: string }) {
	const composer = useRef<SessionComposerHandle>(null);
	const main = useMainConversation(session);
	const conversation = main.kind === "ready" ? main.main : undefined;
	const feed = useHeld(AgentConversation, conversation === undefined ? undefined : { session, conversation }, NO_READ);
	const view = useWatch(feed.kind === "ready" ? feed.held.can.read?.view : undefined);
	const atStart =
		typeof view === "object" &&
		view !== null &&
		"entries" in view &&
		Array.isArray(view.entries) &&
		view.entries.length === 0;
	const canSend = feed.kind === "ready" && feed.held.can.send !== undefined;
	const { onShown, error } = useMarkRead(session);
	useHeld(SessionPresence, { session }, NO_READ);

	if (main.kind === "failed") return <ErrorLine text={main.error} />;
	if (main.kind === "unavailable") return <NotAvailable />;

	function insertNoteTitle() {
		composer.current?.insert(`About the Markdown note “${title}”: `);
	}

	return (
		<AttachDrop to={composer}>
			<div className={styles.chat} data-start={atStart && canSend} key={session}>
				{error && <ErrorLine text={error} />}
				<div className={styles.history} hidden={atStart && canSend}>
					<Transcript
						conversation={conversation}
						onPickModel={canSend ? () => composer.current?.pickModel() : undefined}
						onQuote={canSend ? (quote) => composer.current?.quote(quote) : undefined}
						onShown={onShown}
						session={session}
					/>
				</div>
				{canSend && conversation !== undefined && (
					<div className={styles.composer}>
						{atStart && (
							<header className={styles.startHead}>
								<PiMark size={52} />
								<Heading level={2}>What do you want to do?</Heading>
								<Text render={<p />}>
									Work in <strong>Knowledge</strong>
								</Text>
							</header>
						)}
						<TranscriptDock>
							{title && (
								<Button
									className={controls.action}
									hierarchy="tertiary"
									onClick={insertNoteTitle}
									title={title}
								>
									Ask about this note
								</Button>
							)}
							<SessionComposer conversation={conversation} key={conversation} ref={composer} session={session} />
						</TranscriptDock>
					</div>
				)}
			</div>
		</AttachDrop>
	);
}
