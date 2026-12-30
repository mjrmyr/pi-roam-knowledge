import { ButtonLink, Heading, Text } from "@earendil-works/elanor-react";
import { PI_WORKSPACE, sessionOf, type Workspace, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { A2A_SWITCHES, MessagesKind } from "@earendil-works/pi-roam/v1/agent-to-agent";
import {
	type AppProps,
	ErrorLine,
	type Held,
	MenuBookIcon,
	NotAvailable,
	type RouteShape,
	useAction,
	useLinks,
	useSheet,
	useThings,
	useWorkspace,
	type WorkspaceViewProps,
} from "@earendil-works/pi-roam/v1/web";
import { useEffect, useRef, useState } from "react";
import styles from "./collection.module.css";
import { CreateButton } from "./create-button.tsx";
import { type NotebookRailState, Rail, useNotebookRail } from "./navigation.tsx";
import notebookStyles from "./notebook.module.css";
import { Notebook } from "./notebook.tsx";
import { CreateNotebook } from "./notebook-creation.tsx";
import {
	isNotebook,
	NotebookPicker,
	notebookDestination,
	notebookInfo,
	notebookOverviewPiece,
	opensInKnowledge,
	useNotebookDirectory,
} from "./notebook-directory.tsx";

const notebookNetwork = { kind: MessagesKind, from: "here" } as const;

type KnowledgeRoute = "start" | "overview";
export const collectionRoute: RouteShape<KnowledgeRoute> = {
	parse(segments) {
		if (segments[0] === notebookOverviewPiece) return { value: "overview", inner: segments.slice(1) };
		return { value: "start", inner: segments };
	},
	format(value) {
		return value === "overview" ? [notebookOverviewPiece] : [];
	},
};

export function Collection({ path, route }: AppProps<KnowledgeRoute>) {
	const place = path.at(-1);
	return (
		<NotebookCollection
			workspace={place && isNotebook(place) ? place.workspace : undefined}
			entry={route.value === "start"}
		/>
	);
}

function NotebookCollection({ workspace, entry }: { workspace: WorkspaceId | undefined; entry: boolean }) {
	const root = useWorkspace(PI_WORKSPACE, notebookInfo);
	const directory = useNotebookDirectory();
	const rail = useNotebookRail();
	const sheet = useSheet();
	const held = root.kind === "ready" ? root.held : undefined;
	const mayCreate = held?.can.make;
	function create() {
		sheet.open("create-notebook");
	}
	return (
		<NotebookPicker.Provider
			value={{ entries: directory.entries, loading: directory.loading, create: mayCreate ? create : undefined }}
		>
			{directory.watchers}
			{workspace ? (
				<OpenNotebook key={workspace} workspace={workspace} rail={rail} />
			) : (
				<NotebookIndex
					key={entry ? "start" : "overview"}
					directory={directory}
					entry={entry}
					rail={rail}
					create={mayCreate ? create : undefined}
				/>
			)}
			{mayCreate && held && sheet.isOpen("create-notebook") && <CreateNotebook root={held} onClose={sheet.close} />}
		</NotebookPicker.Provider>
	);
}

function OpenNotebook({ workspace, rail }: { workspace: WorkspaceId; rail: NotebookRailState }) {
	const hold = useWorkspace(workspace, notebookInfo);
	if (hold.kind === "failed") return <ErrorLine text={hold.error} />;
	if (hold.kind === "unavailable") return <NotAvailable />;
	if (hold.kind === "loading") return <Text>Opening notebook…</Text>;
	if (!isNotebook(hold.held.data.info)) return <NotAvailable />;
	return <NotebookBoundary workspace={workspace} held={hold.held} rail={rail} />;
}

function NotebookIndex({
	directory,
	entry,
	rail,
	create,
}: {
	directory: ReturnType<typeof useNotebookDirectory>;
	entry: boolean;
	rail: NotebookRailState;
	create: (() => void) | undefined;
}) {
	const links = useLinks();
	const [arrived, setArrived] = useState(!entry);
	const onlyNotebook = !directory.incomplete && directory.entries.length === 1 ? directory.entries[0] : undefined;
	useEffect(() => {
		if (arrived || directory.loading) return;
		if (onlyNotebook) links.replace({ kind: "workspace", workspace: onlyNotebook.workspace }, notebookDestination);
		else setArrived(true);
	}, [arrived, directory.loading, links, onlyNotebook]);
	if (!arrived)
		return (
			<main className={styles.start}>
				<Text>{directory.loading ? "Loading notebooks…" : "Opening notebook…"}</Text>
			</main>
		);
	return (
		<div className={notebookStyles.book}>
			<div className={notebookStyles.body}>
				<Rail {...rail} notebook={null} />
				<main className={styles.overviewWork}>
					<div className={styles.start}>
						<Text className={styles.overviewLabel}>Knowledge</Text>
						<header className={styles.overviewHeader}>
							<Heading level={2}>All notebooks</Heading>
							{create && <CreateButton label="New notebook" disabled={false} onClick={create} />}
						</header>
						{directory.loading && <Text>Loading notebooks…</Text>}
						{directory.incomplete && <ErrorLine text="Some notebooks could not be loaded." />}
						{!directory.loading && !directory.incomplete && directory.entries.length === 0 && (
							<Text>{create ? "Create your first notebook to start writing." : "No notebooks yet."}</Text>
						)}
						{directory.entries.length > 0 && (
							<ul className={styles.notebooks}>
								{directory.entries.map((entry) => (
									<li key={entry.workspace}>
										<ButtonLink
											className={styles.notebook}
											hierarchy="tertiary"
											iconStart={<MenuBookIcon />}
											href={links.href(
												{ kind: "workspace", workspace: entry.workspace },
												notebookDestination,
											)}
										>
											{entry.name}
										</ButtonLink>
									</li>
								))}
							</ul>
						)}
					</div>
				</main>
			</div>
		</div>
	);
}

export function NotebookPage({ workspace, held }: WorkspaceViewProps<typeof notebookInfo>) {
	if (!isNotebook(held.data.info)) return <NotAvailable />;
	return <NotebookCollection workspace={workspace} entry={false} />;
}

function NotebookBoundary({
	workspace,
	held,
	rail,
}: {
	workspace: WorkspaceId;
	held: Held<typeof Workspace, typeof notebookInfo>;
	rail: NotebookRailState;
}) {
	const network = useThings(workspace, notebookNetwork);
	if (network.kind === "failed") return <ErrorLine text={network.error} />;
	if (network.kind === "unavailable") return <NotAvailable />;
	if (network.kind === "loading") return <Text>Opening notebook…</Text>;
	const hasNetwork = network.rows.length > 0;
	if (!hasNetwork || !opensInKnowledge(held.data.info.opensWith)) {
		return <SetUpNotebook held={held} hasNetwork={hasNetwork} />;
	}
	return (
		<Notebook session={sessionOf(workspace)} name={held.data.info.name} canShare={!!held.can.share} rail={rail} />
	);
}

function SetUpNotebook({
	held,
	hasNetwork,
}: {
	held: Held<typeof Workspace, typeof notebookInfo>;
	hasNetwork: boolean;
}) {
	const action = useAction(held);
	const started = useRef(false);
	const make = held.can.make;
	const rename = held.can.rename;
	const canSetUp = !!held.can.share && !!rename && (hasNetwork || !!make);
	const run = action.run;
	useEffect(() => {
		if (!canSetUp || !rename || started.current) return;
		started.current = true;
		void run(async (context) => {
			if (!hasNetwork && make) {
				await make.makeThing(
					{
						kind: MessagesKind.name,
						name: "Agent to agent",
						input: { disabled: [...A2A_SWITCHES, "manage"] },
					},
					context,
				);
			}
			await rename.setOpensWith({ opensWith: notebookDestination }, context);
		});
	}, [canSetUp, hasNetwork, make, rename, run]);
	if (!canSetUp) return <ErrorLine text="The notebook owner needs to finish setting it up." />;
	if (action.error) return <ErrorLine text={action.error} />;
	return <Text>Setting up notebook…</Text>;
}
