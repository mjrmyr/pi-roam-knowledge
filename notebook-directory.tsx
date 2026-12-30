import { Button, IconButton } from "@earendil-works/elanor-react";
import { PI_WORKSPACE, type Workspace, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	type Held,
	homePath,
	Menu,
	useLinkHref,
	useLinks,
	useRolePlaces,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { createContext, useCallback, useContext, useLayoutEffect, useState } from "react";
import styles from "./collection.module.css";
import railStyles from "./notebook.module.css";
import { NotebookGlyph } from "./notebook-glyph.tsx";
import { knowledgeApp, notebookView } from "./plugin.ts";

export const notebookInfo = ["info"] as const;
export const notebookDestination = { kind: "app", app: knowledgeApp } as const;
export const notebookOverviewPiece = "notebooks";
const notebookOverview = homePath([notebookOverviewPiece], knowledgeApp);
const allPlaces = {};

type WorkspaceInfo = Held<typeof Workspace, typeof notebookInfo>["data"]["info"];
export type NotebookEntry = { workspace: WorkspaceId; name: string };
export const NotebookPicker = createContext<{
	entries: readonly NotebookEntry[];
	loading: boolean;
	create: (() => void) | undefined;
	openSettings: (() => void) | undefined;
}>({ entries: [], loading: false, create: undefined, openSettings: undefined });

type InspectedPlace =
	| { kind: "notebook"; entry: NotebookEntry }
	| { kind: "project"; entry: NotebookEntry }
	| { kind: "other" }
	| { kind: "unknown" };

export function opensInKnowledge(opensWith: WorkspaceInfo["opensWith"]) {
	return opensWith?.kind === "app" && opensWith.app === knowledgeApp;
}

export function isNotebook(info: Pick<WorkspaceInfo, "present" | "kind" | "opensWith">) {
	return (
		info.present &&
		info.kind === SessionWorkspace.name &&
		(opensInKnowledge(info.opensWith) || (info.opensWith?.kind === "view" && info.opensWith.view === notebookView))
	);
}

export function useNotebookDirectory() {
	const places = useRolePlaces(PI_WORKSPACE, allPlaces);
	const [inspected, setInspected] = useState<ReadonlyMap<WorkspaceId, InspectedPlace>>(new Map());
	const report = useCallback((workspace: WorkspaceId, result: InspectedPlace | undefined) => {
		setInspected((previous) => {
			if (previous.get(workspace) === result) return previous;
			const next = new Map(previous);
			if (result) next.set(workspace, result);
			else next.delete(workspace);
			return next;
		});
	}, []);
	const candidates =
		places.kind === "ready"
			? places.rows.filter((place) => place.kind === SessionWorkspace.name || place.kind === Project.name)
			: [];
	const entries: NotebookEntry[] = [];
	const projects: NotebookEntry[] = [];
	let loading = places.kind === "loading";
	let incomplete = places.kind === "failed" || places.kind === "unavailable";
	for (const { workspace } of candidates) {
		const result = inspected.get(workspace);
		if (!result) loading = true;
		else if (result.kind === "unknown") incomplete = true;
		else if (result.kind === "notebook") entries.push(result.entry);
		else if (result.kind === "project") projects.push(result.entry);
	}
	entries.sort((first, second) => first.name.localeCompare(second.name));
	projects.sort((first, second) => first.name.localeCompare(second.name));
	return {
		entries,
		project: projects[0],
		loading,
		incomplete,
		watchers: candidates.map(({ workspace }) => (
			<InspectPlace key={workspace} workspace={workspace} report={report} />
		)),
	};
}

function InspectPlace({
	workspace,
	report,
}: {
	workspace: WorkspaceId;
	report: (workspace: WorkspaceId, result: InspectedPlace | undefined) => void;
}) {
	const hold = useWorkspace(workspace, notebookInfo);
	const info = hold.kind === "ready" ? hold.held.data.info : undefined;
	const kind = hold.kind;
	useLayoutEffect(() => {
		if (info && isNotebook(info)) report(workspace, { kind: "notebook", entry: { workspace, name: info.name } });
		else if (info?.present && info.kind === Project.name && opensInKnowledge(info.opensWith))
			report(workspace, { kind: "project", entry: { workspace, name: info.name } });
		else if (kind === "failed") report(workspace, { kind: "unknown" });
		else if (kind !== "loading") report(workspace, { kind: "other" });
		else report(workspace, undefined);
	}, [info, kind, report, workspace]);
	useLayoutEffect(() => () => report(workspace, undefined), [report, workspace]);
	return null;
}

export function NotebookSwitcher({
	current,
	compact,
	closeDrawer,
}: {
	current: NotebookEntry | null;
	compact: boolean;
	closeDrawer: () => void;
}) {
	const { entries, loading, create } = useContext(NotebookPicker);
	const links = useLinks();
	const href = useLinkHref();
	const label = current ? `Switch notebook: ${current.name}` : "Choose a notebook";
	return (
		<Menu.Root>
			<Menu.Trigger
				render={
					compact ? (
						<IconButton className={railStyles.compactIcon} hierarchy="tertiary" aria-label={label} title={label}>
							<NotebookGlyph name="notebook" />
						</IconButton>
					) : (
						<Button
							className={`${railStyles.railRow} ${styles.switcher}`}
							hierarchy="tertiary"
							aria-label={label}
							title={current?.name ?? label}
						>
							<NotebookGlyph name="notebook" />
							<span className={styles.currentName}>{current?.name ?? label}</span>
							<NotebookGlyph name="chevron" />
						</Button>
					)
				}
			/>
			<Menu.Portal>
				<Menu.Positioner side={compact ? "right" : "bottom"} align="start" sideOffset={4}>
					<Menu.Popup
						className={`${railStyles.notebookPalette} ${styles.switcherMenu} ${compact ? styles.compactMenu : styles.alignedMenu}`}
					>
						<div className={styles.switcherList}>
							{entries.map((entry) => (
								<Menu.LinkItem
									key={entry.workspace}
									href={links.href({ kind: "workspace", workspace: entry.workspace }, notebookDestination)}
									aria-current={entry.workspace === current?.workspace ? "page" : undefined}
									onClick={closeDrawer}
									icon={<NotebookGlyph name={entry.workspace === current?.workspace ? "check" : "notebook"} />}
								>
									{entry.name}
								</Menu.LinkItem>
							))}
							{loading && <div className={styles.menuStatus}>Loading notebooks…</div>}
						</div>
						{(entries.length > 0 || loading) && <Menu.Separator />}
						<Menu.LinkItem
							href={href(notebookOverview)}
							icon={<NotebookGlyph name="notebooks" />}
							aria-current={current === null ? "page" : undefined}
							onClick={closeDrawer}
						>
							All notebooks
						</Menu.LinkItem>
						{create && (
							<Menu.Item
								icon={<NotebookGlyph name="add" />}
								onClick={() => {
									closeDrawer();
									create();
								}}
							>
								New notebook
							</Menu.Item>
						)}
					</Menu.Popup>
				</Menu.Positioner>
			</Menu.Portal>
		</Menu.Root>
	);
}
