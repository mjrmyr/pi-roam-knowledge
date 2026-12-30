import { Button, ButtonLink, Field, Heading, Input, Text } from "@earendil-works/elanor-react";
import { PI_WORKSPACE, sessionOf, type Workspace, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { A2A_SWITCHES, MessagesKind } from "@earendil-works/pi-roam/v1/agent-to-agent";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	type AppProps,
	ErrorLine,
	type Held,
	MenuBookIcon,
	NotAvailable,
	useAction,
	useLinks,
	useRolePlaces,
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
import { knowledgeApp, notebookView } from "./plugin.ts";

export const notebookInfo = ["info"] as const;
const allPlaces = {};
const notebookNetwork = { kind: MessagesKind, from: "here" } as const;
const notebookDestination = { kind: "app", app: knowledgeApp } as const;

type WorkspaceInfo = Held<typeof Workspace, typeof notebookInfo>["data"]["info"];
function opensInKnowledge(opensWith: WorkspaceInfo["opensWith"]) {
	return opensWith?.kind === "app" && opensWith.app === knowledgeApp;
}

function isNotebook(info: Pick<WorkspaceInfo, "present" | "kind" | "opensWith">) {
	return (
		info.present &&
		info.kind === SessionWorkspace.name &&
		(opensInKnowledge(info.opensWith) || (info.opensWith?.kind === "view" && info.opensWith.view === notebookView))
	);
}

export function Collection({ path }: AppProps) {
	const place = path.at(-1);
	if (place && isNotebook(place)) return <OpenNotebook key={place.workspace} workspace={place.workspace} />;
	return <CollectionHome />;
}

function OpenNotebook({ workspace }: { workspace: WorkspaceId }) {
	const hold = useWorkspace(workspace, notebookInfo);
	if (hold.kind === "failed") return <ErrorLine text={hold.error} />;
	if (hold.kind === "unavailable") return <NotAvailable />;
	if (hold.kind === "loading") return <Text>Opening notebook…</Text>;
	if (!isNotebook(hold.held.data.info)) return <NotAvailable />;
	return <NotebookBoundary workspace={workspace} held={hold.held} />;
}

function CollectionHome() {
	const root = useWorkspace(PI_WORKSPACE, notebookInfo);
	if (root.kind === "failed") return <ErrorLine text={root.error} />;
	if (root.kind === "unavailable") return <NotAvailable />;
	if (root.kind === "loading") return null;
	return <NotebookIndex root={root.held} />;
}

function NotebookIndex({ root }: { root: Held<typeof Workspace, typeof notebookInfo> }) {
	const places = useRolePlaces(root.data.info.workspace, allPlaces);
	return (
		<main className={styles.start}>
			<HomeLink />
			<Heading level={2}>Notebooks</Heading>
			<Text>Each notebook has its own notes, graph, and Pi chat.</Text>
			{places.kind === "failed" && <ErrorLine text={places.error} />}
			{places.kind === "unavailable" && <NotAvailable />}
			{places.kind === "loading" && <Text>Loading notebooks…</Text>}
			{places.kind === "ready" && (
				<ul className={styles.notebooks}>
					{places.rows
						.filter((place) => place.kind === SessionWorkspace.name)
						.map((place) => (
							<NotebookLink key={place.workspace} workspace={place.workspace} />
						))}
				</ul>
			)}
			{root.can.make && <CreateNotebook root={root} />}
		</main>
	);
}

function NotebookLink({ workspace }: { workspace: WorkspaceId }) {
	const hold = useWorkspace(workspace, notebookInfo);
	const links = useLinks();
	if (hold.kind !== "ready" || !isNotebook(hold.held.data.info)) return null;
	const target = { kind: "workspace", workspace } as const;
	return (
		<li>
			<ButtonLink
				className={styles.notebook}
				hierarchy="tertiary"
				iconStart={<MenuBookIcon />}
				href={links.href(target, notebookDestination)}
			>
				{hold.held.data.info.name}
			</ButtonLink>
		</li>
	);
}

function CreateNotebook({ root }: { root: Held<typeof Workspace, typeof notebookInfo> }) {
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
		if (result.kind === "done")
			links.open({ kind: "workspace", workspace: result.value.workspace }, notebookDestination);
	}

	return (
		<form
			className={styles.create}
			onSubmit={(event) => {
				event.preventDefault();
				void create();
			}}
		>
			<Field.Root className={styles.create}>
				<Field.Label>Notebook name</Field.Label>
				<Input maxLength={200} value={name} onChange={(event) => setName(event.target.value)} />
			</Field.Root>
			<Button type="submit" disabled={disabled}>
				Create notebook
			</Button>
			{!loading && !model && <FirstLogin workspace={workspace} />}
			{defaults.kind === "failed" && <ErrorLine text={defaults.error} />}
			{models.kind === "failed" && <ErrorLine text={models.error} />}
			<ErrorLine text={action.error} />
		</form>
	);
}

export function NotebookPage({ workspace, held }: WorkspaceViewProps<typeof notebookInfo>) {
	if (!isNotebook(held.data.info)) return <NotAvailable />;
	return <NotebookBoundary key={workspace} workspace={workspace} held={held} />;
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
	return <Notebook session={sessionOf(workspace)} canShare={!!held.can.share} />;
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
