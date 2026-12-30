import { Button, ButtonLink, Field, Heading, Input, Text } from "@earendil-works/elanor-react";
import { PI_WORKSPACE, sessionOf, type Workspace, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { A2A_SWITCHES, MessagesKind } from "@earendil-works/pi-roam/v1/agent-to-agent";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	AddIcon,
	type AppProps,
	ErrorLine,
	type Held,
	MenuBookIcon,
	NotAvailable,
	type RouteShape,
	SheetFrame,
	useAction,
	useLinks,
	useSheet,
	useThings,
	useWorkspace,
	type WorkspaceViewProps,
} from "@earendil-works/pi-roam/v1/web";
import { firstOffered, useSessionModels } from "@earendil-works/pi-roam/v1/web/providers";
import { FirstLogin, useNearestDefaults } from "@earendil-works/pi-roam/v1/web/sessions";
import { useEffect, useRef, useState } from "react";
import styles from "./collection.module.css";
import { HomeLink } from "./home-link.tsx";
import { Notebook } from "./notebook.tsx";
import {
	isNotebook,
	NotebookPicker,
	notebookDestination,
	notebookInfo,
	notebookOverviewPiece,
	opensInKnowledge,
	useNotebookDirectory,
} from "./notebook-directory.tsx";
import { notebookView } from "./plugin.ts";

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
				<OpenNotebook key={workspace} workspace={workspace} />
			) : (
				<NotebookIndex
					key={entry ? "start" : "overview"}
					directory={directory}
					entry={entry}
					create={mayCreate ? create : undefined}
				/>
			)}
			{mayCreate && held && sheet.isOpen("create-notebook") && (
				<SheetFrame title="New notebook" onClose={sheet.close}>
					<CreateNotebook root={held} onClose={sheet.close} />
				</SheetFrame>
			)}
		</NotebookPicker.Provider>
	);
}

function OpenNotebook({ workspace }: { workspace: WorkspaceId }) {
	const hold = useWorkspace(workspace, notebookInfo);
	if (hold.kind === "failed") return <ErrorLine text={hold.error} />;
	if (hold.kind === "unavailable") return <NotAvailable />;
	if (hold.kind === "loading") return <Text>Opening notebook…</Text>;
	if (!isNotebook(hold.held.data.info)) return <NotAvailable />;
	return <NotebookBoundary workspace={workspace} held={hold.held} />;
}

function NotebookIndex({
	directory,
	entry,
	create,
}: {
	directory: ReturnType<typeof useNotebookDirectory>;
	entry: boolean;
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
		<main className={styles.start}>
			<HomeLink />
			<header className={styles.overviewHeader}>
				<Heading level={2}>All notebooks</Heading>
				{create && (
					<Button iconStart={<AddIcon />} onClick={create}>
						New notebook
					</Button>
				)}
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
								href={links.href({ kind: "workspace", workspace: entry.workspace }, notebookDestination)}
							>
								{entry.name}
							</ButtonLink>
						</li>
					))}
				</ul>
			)}
		</main>
	);
}

function CreateNotebook({ root, onClose }: { root: Held<typeof Workspace, typeof notebookInfo>; onClose: () => void }) {
	const workspace = root.data.info.workspace;
	const make = root.can.make;
	const action = useAction(root);
	const links = useLinks();
	const defaults = useNearestDefaults(workspace);
	const models = useSessionModels(workspace, "new");
	const [name, setName] = useState("");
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

	return (
		<form
			className={styles.create}
			onSubmit={(event) => {
				event.preventDefault();
				void create();
			}}
		>
			<Field.Root>
				<Field.Label>Notebook name</Field.Label>
				<Input maxLength={200} value={name} onChange={(event) => setName(event.target.value)} />
			</Field.Root>
			<div className={styles.createActions}>
				<Button type="submit" disabled={disabled}>
					Create notebook
				</Button>
				<Button hierarchy="tertiary" onClick={onClose}>
					Cancel
				</Button>
			</div>
			{!loading && !model && <FirstLogin workspace={workspace} />}
			{defaults.kind === "failed" && <ErrorLine text={defaults.error} />}
			{models.kind === "failed" && <ErrorLine text={models.error} />}
			<ErrorLine text={action.error} />
		</form>
	);
}

export function NotebookPage({ workspace, held }: WorkspaceViewProps<typeof notebookInfo>) {
	if (!isNotebook(held.data.info)) return <NotAvailable />;
	return <NotebookCollection workspace={workspace} entry={false} />;
}

function NotebookBoundary({
	workspace,
	held,
}: {
	workspace: WorkspaceId;
	held: Held<typeof Workspace, typeof notebookInfo>;
}) {
	const network = useThings(workspace, notebookNetwork);
	if (network.kind === "failed") return <ErrorLine text={network.error} />;
	if (network.kind === "unavailable") return <NotAvailable />;
	if (network.kind === "loading") return <Text>Opening notebook…</Text>;
	const hasNetwork = network.rows.length > 0;
	if (!hasNetwork || !opensInKnowledge(held.data.info.opensWith)) {
		return <SetUpNotebook held={held} hasNetwork={hasNetwork} />;
	}
	return <Notebook session={sessionOf(workspace)} name={held.data.info.name} canShare={!!held.can.share} />;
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
