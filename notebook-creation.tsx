import { Button, Field, Input, Text } from "@earendil-works/elanor-react";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { Files } from "@earendil-works/pi-roam/v1/files";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { ErrorLine, useAction, useHost, useLinks, useWorkspace } from "@earendil-works/pi-roam/v1/web";
import { firstOffered, useSessionModels } from "@earendil-works/pi-roam/v1/web/providers";
import { useNearestDefaults } from "@earendil-works/pi-roam/v1/web/sessions";
import { useRef, useState } from "react";
import { notebookFolder } from "./knowledge-folder.ts";
import styles from "./notebook-creation.module.css";
import { NotebookDialog } from "./notebook-dialog.tsx";
import { type NotebookEntry, notebookDestination, notebookInfo } from "./notebook-directory.tsx";
import { notebookView } from "./plugin.ts";

export function CreateNotebook({
	root,
	onOpenSettings,
	project,
	loading: directoryLoading,
	onClose,
}: {
	root: WorkspaceId;
	onOpenSettings: () => void;
	project: NotebookEntry | undefined;
	loading: boolean;
	onClose: () => void;
}) {
	const workspace = project?.workspace ?? root;
	const parentHold = useWorkspace(workspace, notebookInfo);
	const parent = parentHold.kind === "ready" ? parentHold.held : undefined;
	const make = project ? parent?.can.make : undefined;
	const action = useAction(parent);
	const links = useLinks();
	const host = useHost();
	const defaults = useNearestDefaults(workspace);
	const models = useSessionModels(workspace, "new");
	const [name, setName] = useState("");
	const nameField = useRef<HTMLInputElement>(null);
	const closeButton = useRef<HTMLButtonElement>(null);
	const loading =
		directoryLoading ||
		(!!project && parentHold.kind === "loading") ||
		defaults.kind === "loading" ||
		models.kind === "loading";
	const model =
		defaults.kind === "ready" && models.kind === "ready"
			? (defaults.defaults?.model ?? firstOffered(models.rows))
			: null;
	const parentFolder =
		project &&
		defaults.kind === "ready" &&
		defaults.home === project.workspace &&
		defaults.defaults?.location?.kind === "folder"
			? defaults.defaults.location.location
			: null;
	const target = parentFolder ? notebookFolder(parentFolder, name) : undefined;
	const failed =
		(parentHold.kind === "failed" ? parentHold.error : undefined) ??
		(defaults.kind === "failed" ? defaults.error : undefined) ??
		(models.kind === "failed" ? models.error : undefined);
	const disabled = !make || !name.trim() || !target || loading || action.pending || failed !== undefined;

	async function create() {
		if (disabled || !project || !make || !target || !parentFolder) return;
		const result = await action.run(async (context) => {
			const files = await host.get(Files, { workspace: project.workspace, machine: parentFolder.machine }, context);
			try {
				const folder = await files.makeFolder({ path: target }, context);
				return await make.makeWorkspace(
					{
						kind: SessionWorkspace.name,
						name: name.trim(),
						input: {
							shared: false,
							location: { kind: "folder", location: { machine: parentFolder.machine, folder } },
							model,
							opensWith: notebookView,
							nameFromFirstMessage: false,
						},
					},
					context,
				);
			} finally {
				files.release();
			}
		});
		if (result.kind === "done") {
			onClose();
			links.open({ kind: "workspace", workspace: result.value.workspace }, notebookDestination);
		}
	}

	const content =
		!loading && !parentFolder && !failed ? (
			<div className={styles.setupRequired}>
				<div className={styles.setupNotice}>
					<p>Choose a Knowledge folder before making a notebook.</p>
					<Button hierarchy="tertiary" className={styles.settingsLink} onClick={onOpenSettings}>
						Open Knowledge settings →
					</Button>
				</div>
				<p>Every notebook has its own folder. Notebook chats work in that folder.</p>
				<div className={styles.createActions}>
					<Button hierarchy="tertiary" className={styles.createCancel} onClick={onClose}>
						Cancel
					</Button>
				</div>
			</div>
		) : (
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
				{parentFolder && target && <code className={styles.notebookPath}>{target}</code>}
				{parentFolder && name.trim() && !target && (
					<ErrorLine text="Notebook names cannot be “.” or “..” or contain /, \\, or a null character." />
				)}
				<div className={styles.createActions}>
					<Button type="submit" hierarchy="tertiary" className={styles.createSubmit} disabled={disabled}>
						Create notebook
					</Button>
					<Button hierarchy="tertiary" className={styles.createCancel} onClick={onClose}>
						Cancel
					</Button>
				</div>
				{loading && <Text>Loading notebook settings…</Text>}
				{failed && <ErrorLine text={failed} />}
				<ErrorLine text={action.error} />
			</form>
		);
	return (
		<NotebookDialog
			wide={!parentFolder}
			title="New notebook"
			focus={parentFolder ? nameField : closeButton}
			closeButton={closeButton}
			onClose={onClose}
		>
			{content}
		</NotebookDialog>
	);
}
