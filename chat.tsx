import { Button } from "@earendil-works/elanor-react";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import { AgentConversation } from "@earendil-works/pi-roam/v1/sessions";
import { ErrorLine, NotAvailable, useHeld } from "@earendil-works/pi-roam/v1/web";
import { firstOffered, useSessionModels } from "@earendil-works/pi-roam/v1/web/providers";
import { FirstLogin, useMainConversation } from "@earendil-works/pi-roam/v1/web/sessions";
import {
	AttachDrop,
	type ComposerFooterViewProps,
	SessionComposer,
	type SessionComposerHandle,
	Transcript,
	TranscriptDock,
	useMarkRead,
} from "@earendil-works/pi-roam/v1/web/transcript";
import { createContext, useContext, useRef } from "react";
import styles from "./chat.module.css";
import controls from "./notebook.module.css";

const NO_READ = [] as const;
const InKnowledgeChat = createContext(false);

export function ComposerFooterWithoutLocationInKnowledge(props: ComposerFooterViewProps) {
	const { BuiltIn } = props;
	if (useContext(InKnowledgeChat)) return <BuiltIn {...props} location={null} />;
	return <BuiltIn {...props} />;
}

export function Chat({ session, title }: { session: SessionId; title: string }) {
	const composer = useRef<SessionComposerHandle>(null);
	const main = useMainConversation(session);
	const conversation = main.kind === "ready" ? main.main : undefined;
	const feed = useHeld(AgentConversation, conversation === undefined ? undefined : { session, conversation }, NO_READ);
	const canSend = feed.kind === "ready" && feed.held.can.send !== undefined;
	const models = useSessionModels(session, "new");
	const needsProvider = canSend && models.kind === "ready" && !firstOffered(models.rows);
	const { onShown, error } = useMarkRead(session);

	if (main.kind === "failed") return <ErrorLine text={main.error} />;
	if (main.kind === "unavailable") return <NotAvailable />;

	function insertNoteTitle() {
		composer.current?.insert(`About the Markdown note “${title}”: `);
	}

	return (
		<AttachDrop to={composer}>
			<div className={styles.chat} key={session}>
				{error && <ErrorLine text={error} />}
				<div className={styles.history}>
					<Transcript
						conversation={conversation}
						onPickModel={canSend ? () => composer.current?.pickModel() : undefined}
						onQuote={canSend ? (quote) => composer.current?.quote(quote) : undefined}
						onShown={onShown}
						session={session}
					/>
				</div>
				{needsProvider && <FirstLogin workspace={session} />}
				{canSend && conversation !== undefined && (
					<div className={styles.composer}>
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
							<InKnowledgeChat.Provider value>
								<SessionComposer
									conversation={conversation}
									key={conversation}
									ref={composer}
									session={session}
								/>
							</InKnowledgeChat.Provider>
						</TranscriptDock>
					</div>
				)}
			</div>
		</AttachDrop>
	);
}
