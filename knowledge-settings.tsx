import { Button, Text } from "@earendil-works/elanor-react";
import { sessionOf, Workspace, withTicks } from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { Files } from "@earendil-works/pi-roam/v1/files";
import type { Location } from "@earendil-works/pi-roam/v1/harness";
import { SessionDefaultsKind } from "@earendil-works/pi-roam/v1/sessions";
import { ErrorLine, type Held, useAction, useHost, useThing } from "@earendil-works/pi-roam/v1/web";
import { LocationPicker, useConversationLocation, useNearestDefaults } from "@earendil-works/pi-roam/v1/web/sessions";
import { useRef, useState } from "react";
import { knowledgeFolder } from "./knowledge-folder.ts";
import styles from "./knowledge-settings.module.css";
import creationStyles from "./notebook-creation.module.css";
import { NotebookDialog } from "./notebook-dialog.tsx";
import { type NotebookEntry, notebookDestination, type notebookInfo } from "./notebook-directory.tsx";
import { knowledgeMessages } from "./plugin.ts";

export function KnowledgeSettings({
	root,
	project,
	discovering,
	notebooks,
	onClose,
}: {
	root: Held<typeof Workspace, typeof notebookInfo>;
	project: NotebookEntry | undefined;
	discovering: boolean;
	notebooks: readonly NotebookEntry[];
	onClose: () => void;
}) {
	const action = useAction();
	const host = useHost();
	const workspace = project?.workspace ?? root.data.info.workspace;
	const nearest = useNearestDefaults(workspace);
	const defaults = useThing(
		SessionDefaultsKind,
		nearest.kind === "ready" ? (nearest.home ?? workspace) : workspace,
		nearest.kind === "ready" && nearest.home === project?.workspace ? nearest.thing : undefined,
		["defaults"],
	);
	const [parent, setParent] = useState<Location | null>(null);
	const [changing, setChanging] = useState(false);
	const closeButton = useRef<HTMLButtonElement>(null);
	const current =
		project && nearest.kind === "ready" && nearest.home === project.workspace ? projectFolder(nearest) : null;
	const edit = project && defaults.kind === "ready" ? defaults.held.can.edit : undefined;
	const make = project ? undefined : root.can.make;
	const target = parent ? knowledgeFolder(parent) : undefined;
	const loading =
		discovering || (project !== undefined && (nearest.kind === "loading" || defaults.kind === "loading"));
	const failed = nearest.kind === "failed" ? nearest.error : defaults.kind === "failed" ? defaults.error : undefined;
	const canSave = !!parent && !!target && !loading && !action.pending && (project ? !!edit : !!make);

	async function save() {
		if (!parent || !target || !canSave) return;
		const result = await action.run(async (context) => {
			const files = await host.get(
				Files,
				{
					workspace,
					machine: parent.machine,
				},
				context,
			);
			try {
				const folder = await files.makeFolder({ path: target }, context);
				const location = { machine: parent.machine, folder };
				if (project) {
					if (!edit) throw new Error("You do not have permission to change the Knowledge folder.");
					await edit.setFields({ location: { kind: "folder", location } }, context);
					return;
				}
				if (!make) throw new Error("You do not have permission to create the Knowledge project.");
				const made = await make.makeWorkspace(
					{
						kind: Project.name,
						name: "Knowledge",
						input: { folder, machine: parent.machine },
					},
					context,
				);
				const created = await host.get(Workspace, { workspace: made.workspace }, context);
				try {
					const rename = withTicks(created, "rename");
					if (!rename) throw new Error("The Knowledge project could not be connected to Knowledge.");
					await rename.setOpensWith({ opensWith: notebookDestination }, context);
				} finally {
					created.release();
				}
			} finally {
				files.release();
			}
		});
		if (result.kind === "done") onClose();
	}

	const content = (
		<div className={styles.settings}>
			<div className={styles.folderField}>
				<span className={styles.fieldLabel}>Knowledge folder</span>
				<div className={styles.folderRow}>
					{current && !changing ? (
						<>
							<code>{current.folder}</code>
							{edit && (
								<Button hierarchy="tertiary" onClick={() => setChanging(true)}>
									Change…
								</Button>
							)}
						</>
					) : (
						<>
							{!current && !parent && <span>No folder chosen</span>}
							<LocationPicker
								workspace={workspace}
								value={parent}
								onChange={setParent}
								empty={knowledgeMessages.message("chooseFolder")}
								look="row"
							/>
						</>
					)}
				</div>
				{!parent && (!current || changing) && (
					<span>
						Choose a parent folder. Knowledge creates a <code>knowledge</code> folder there.
					</span>
				)}
				{parent && target && (
					<Text render={<span />}>
						Knowledge will use {target}. Existing notebook folders stay where they are.
					</Text>
				)}
			</div>
			{current && notebooks.length > 0 && (
				<div className={styles.notebookFolders}>
					<span>Notebook folders</span>
					<ul>
						{notebooks.map((notebook) => (
							<NotebookFolderRow key={notebook.workspace} notebook={notebook} />
						))}
					</ul>
				</div>
			)}
			<div className={creationStyles.createActions}>
				<Button
					hierarchy="tertiary"
					className={creationStyles.createSubmit}
					disabled={!canSave}
					onClick={() => void save()}
				>
					Save
				</Button>
				<Button hierarchy="tertiary" className={creationStyles.createCancel} onClick={onClose}>
					Cancel
				</Button>
			</div>
			{loading && <Text>Loading Knowledge folder…</Text>}
			{failed && <ErrorLine text={failed} />}
			<ErrorLine text={action.error} />
		</div>
	);
	return (
		<NotebookDialog wide title="Knowledge settings" focus={closeButton} closeButton={closeButton} onClose={onClose}>
			{content}
		</NotebookDialog>
	);
}

function projectFolder(nearest: ReturnType<typeof useNearestDefaults>): Location | null {
	if (nearest.kind !== "ready" || nearest.defaults?.location?.kind !== "folder") return null;
	return nearest.defaults.location.location;
}

function NotebookFolderRow({ notebook }: { notebook: NotebookEntry }) {
	const location = useConversationLocation(sessionOf(notebook.workspace), undefined);
	return location.kind === "ready" && location.chosen ? (
		<li>
			<span>{notebook.name}</span>
			<code>{location.chosen.folder}</code>
		</li>
	) : null;
}
