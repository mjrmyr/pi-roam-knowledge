import { Button, Drawer, Field, IconButton, Input, Modal } from "@earendil-works/elanor-react";
import type { Workspace } from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	CloseIcon,
	ErrorLine,
	type Held,
	useAction,
	useLinks,
	useNarrowViewport,
} from "@earendil-works/pi-roam/v1/web";
import { firstOffered, useSessionModels } from "@earendil-works/pi-roam/v1/web/providers";
import { useNearestDefaults } from "@earendil-works/pi-roam/v1/web/sessions";
import { useRef, useState } from "react";
import styles from "./notebook-creation.module.css";
import { notebookDestination, type notebookInfo } from "./notebook-directory.tsx";
import { notebookView } from "./plugin.ts";

export function CreateNotebook({
	root,
	onClose,
}: {
	root: Held<typeof Workspace, typeof notebookInfo>;
	onClose: () => void;
}) {
	const workspace = root.data.info.workspace;
	const make = root.can.make;
	const action = useAction(root);
	const links = useLinks();
	const defaults = useNearestDefaults(workspace);
	const models = useSessionModels(workspace, "new");
	const [name, setName] = useState("");
	const nameField = useRef<HTMLInputElement>(null);
	const narrow = useNarrowViewport();
	const loading = defaults.kind === "loading" || models.kind === "loading";
	const model =
		defaults.kind === "ready" && models.kind === "ready"
			? (defaults.defaults?.model ?? firstOffered(models.rows))
			: null;
	const disabled =
		!make || !name.trim() || loading || action.pending || defaults.kind === "failed" || models.kind === "failed";

	async function create() {
		if (disabled) return;
		const result = await action.run((context) =>
			make.makeWorkspace(
				{
					kind: SessionWorkspace.name,
					name: name.trim(),
					input: { shared: false, location: null, model, opensWith: notebookView, nameFromFirstMessage: false },
				},
				context,
			),
		);
		if (result.kind === "done") {
			onClose();
			links.open({ kind: "workspace", workspace: result.value.workspace }, notebookDestination);
		}
	}

	const form = (
		<form
			className={styles.create}
			onSubmit={(event) => {
				event.preventDefault();
				void create();
			}}
		>
			<Field.Root className={styles.createField}>
				<Field.Label>Notebook name</Field.Label>
				<Input
					ref={nameField}
					required
					maxLength={200}
					value={name}
					onChange={(event) => setName(event.target.value)}
				/>
			</Field.Root>
			<div className={styles.createActions}>
				<Button type="submit" hierarchy="tertiary" className={styles.createSubmit} disabled={disabled}>
					Create notebook
				</Button>
				<Button hierarchy="tertiary" className={styles.createCancel} onClick={onClose}>
					Cancel
				</Button>
			</div>
			{defaults.kind === "failed" && <ErrorLine text={defaults.error} />}
			{models.kind === "failed" && <ErrorLine text={models.error} />}
			<ErrorLine text={action.error} />
		</form>
	);
	const close = (
		<IconButton className={styles.createClose} hierarchy="tertiary" aria-label="Close" onClick={onClose}>
			<CloseIcon />
		</IconButton>
	);
	function closeOnDismiss(open: boolean) {
		if (!open) onClose();
	}
	if (narrow) {
		return (
			<Drawer.Root open onOpenChange={closeOnDismiss} swipeDirection="down">
				<Drawer.Portal>
					<Drawer.Backdrop className={styles.createBackdrop} />
					<Drawer.Viewport className={styles.createDrawerViewport}>
						<Drawer.Popup className={`${styles.createSheet} ${styles.createDrawer}`} initialFocus={nameField}>
							<header className={styles.createHeader}>
								<Drawer.Title>New notebook</Drawer.Title>
								{close}
							</header>
							{form}
						</Drawer.Popup>
					</Drawer.Viewport>
				</Drawer.Portal>
			</Drawer.Root>
		);
	}
	return (
		<Modal.Root open onOpenChange={closeOnDismiss}>
			<Modal.Portal>
				<Modal.Backdrop className={styles.createBackdrop} />
				<Modal.Viewport className={styles.createViewport}>
					<Modal.Popup className={styles.createSheet} initialFocus={nameField}>
						<header className={styles.createHeader}>
							<Modal.Title>New notebook</Modal.Title>
							{close}
						</header>
						{form}
					</Modal.Popup>
				</Modal.Viewport>
			</Modal.Portal>
		</Modal.Root>
	);
}
