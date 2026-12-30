import { Button, Drawer, Modal } from "@earendil-works/elanor-react";
import type { Context } from "@earendil-works/pi-roam/v1";
import { ErrorLine, useAction, useNarrowViewport } from "@earendil-works/pi-roam/v1/web";
import { useRef } from "react";
import styles from "./delete-note-dialog.module.css";
import { deletedNoteLabel } from "./wiki-links.ts";

export function DeleteNoteDialog({
	title,
	backlinks,
	deleteNote,
	onClose,
}: {
	title: string;
	backlinks: readonly { id: string; title: string }[];
	deleteNote: (context: Context) => Promise<void>;
	onClose: () => void;
}) {
	const action = useAction();
	const narrow = useNarrowViewport();
	const cancelButton = useRef<HTMLButtonElement>(null);

	function closeUnlessBusy(open: boolean) {
		if (!open && !action.pending) onClose();
	}

	async function confirmDelete() {
		const result = await action.run((context) => deleteNote(context));
		if (result.kind === "done") onClose();
	}

	function content(Title: typeof Modal.Title | typeof Drawer.Title) {
		return (
			<div className={styles.content} data-knowledge-delete-note="">
				<Title className={styles.title}>Delete “{title}”?</Title>
				<p className={styles.text}>This permanently deletes the note for everyone. It can’t be undone.</p>
				{backlinks.length > 0 ? (
					<div className={styles.impact}>
						<details className={styles.backlinks}>
							<summary>
								{backlinks.length === 1 ? "1 note links here" : `${backlinks.length} notes link here`}
							</summary>
							<ul>
								{backlinks.map((note) => (
									<li key={note.id}>{note.title}</li>
								))}
							</ul>
						</details>
						<p className={styles.text}>
							{backlinks.length === 1 ? "Its link" : "Their links"} will become{" "}
							<span className={styles.marker}>{deletedNoteLabel}</span> markers.
						</p>
					</div>
				) : (
					<p className={styles.text}>No other notes in this notebook link to it.</p>
				)}
				<ErrorLine text={action.error} />
				<div className={styles.actions}>
					<Button
						ref={cancelButton}
						className={styles.cancel}
						hierarchy="tertiary"
						disabled={action.pending}
						onClick={onClose}
					>
						Cancel
					</Button>
					<Button
						className={styles.confirm}
						semantic="negative"
						disabled={action.pending}
						onClick={() => void confirmDelete()}
					>
						Delete note
					</Button>
				</div>
			</div>
		);
	}

	if (narrow) {
		return (
			<Drawer.Root open onOpenChange={closeUnlessBusy} swipeDirection="down">
				<Drawer.Portal>
					<Drawer.Backdrop className={styles.backdrop} />
					<Drawer.Viewport className={styles.drawerViewport}>
						<Drawer.Popup className={`${styles.sheet} ${styles.drawer}`} initialFocus={cancelButton}>
							<span aria-hidden="true" className={styles.handle} />
							{content(Drawer.Title)}
						</Drawer.Popup>
					</Drawer.Viewport>
				</Drawer.Portal>
			</Drawer.Root>
		);
	}
	return (
		<Modal.Root open onOpenChange={closeUnlessBusy}>
			<Modal.Portal>
				<Modal.Backdrop className={styles.backdrop} />
				<Modal.Viewport className={styles.viewport}>
					<Modal.Popup className={styles.sheet} initialFocus={cancelButton}>
						{content(Modal.Title)}
					</Modal.Popup>
				</Modal.Viewport>
			</Modal.Portal>
		</Modal.Root>
	);
}
