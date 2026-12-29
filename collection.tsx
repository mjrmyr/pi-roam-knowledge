import { Button, Heading, Text } from "@earendil-works/elanor-react";
import { PI_WORKSPACE, sessionOf, type Workspace } from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	ErrorLine,
	type Held,
	NotAvailable,
	useAction,
	useRolePlaces,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { firstOffered, useSessionModels } from "@earendil-works/pi-roam/v1/web/providers";
import { FirstLogin, useNearestDefaults } from "@earendil-works/pi-roam/v1/web/sessions";
import { useState } from "react";
import styles from "./collection.module.css";
import { HomeLink } from "./home-link.tsx";
import { Notebook } from "./notebook.tsx";

const INFO = ["info"] as const;
const ALL_PLACES = {};
const COLLECTION = "Knowledge";

export function Collection() {
	const root = useWorkspace(PI_WORKSPACE, INFO);
	if (root.kind === "failed") return <ErrorLine text={root.error} />;
	if (root.kind === "unavailable") return <NotAvailable />;
	if (root.kind === "loading") return null;
	return <OpenCollection root={root.held} />;
}

type RootProps = { root: Held<typeof Workspace, typeof INFO> };
function OpenCollection({ root }: RootProps) {
	const places = useRolePlaces(root.data.info.workspace, ALL_PLACES);
	if (places.kind === "failed") return <ErrorLine text={places.error} />;
	if (places.kind === "unavailable") return <NotAvailable />;
	if (places.kind !== "ready") return <Text>Opening Knowledge…</Text>;
	const sources = places.rows.filter(
		(place) =>
			place.kind === SessionWorkspace.name && (place.name === COLLECTION || place.name.startsWith("Knowledge · ")),
	);
	const available = sources.sort((left, right) => left.workspace.localeCompare(right.workspace));
	const primary = available.find((place) => place.name === COLLECTION) ?? available[0];
	if (!primary) return <StartCollection root={root} />;
	return (
		<Notebook session={sessionOf(primary.workspace)} sources={available.map((place) => sessionOf(place.workspace))} />
	);
}

function StartCollection({ root }: RootProps) {
	const workspace = root.data.info.workspace;
	const make = root.can.make;
	const action = useAction(root);
	const defaults = useNearestDefaults(workspace);
	const models = useSessionModels(workspace, "new");
	const [created, setCreated] = useState(false);
	const loading = defaults.kind === "loading" || models.kind === "loading";
	const model =
		defaults.kind === "ready" && models.kind === "ready"
			? (defaults.defaults?.model ?? firstOffered(models.rows))
			: null;

	async function start() {
		if (!make || loading || action.pending || created) return;
		const result = await action.run((context) =>
			make.makeWorkspace(
				{
					kind: SessionWorkspace.name,
					name: COLLECTION,
					input: { shared: false, location: null, model, nameFromFirstMessage: false },
				},
				context,
			),
		);
		if (result.kind === "done") setCreated(true);
	}
	return (
		<div className={styles.start}>
			<HomeLink />
			<Heading level={2}>Knowledge</Heading>
			<Text>One collection for your ideas, reading notes, and connections.</Text>
			{make && (
				<Button
					onClick={start}
					disabled={loading || action.pending || created || models.kind === "failed" || defaults.kind === "failed"}
				>
					{created ? "Opening Knowledge…" : "Start your collection"}
				</Button>
			)}
			{!loading && !model && <FirstLogin workspace={workspace} />}
			{defaults.kind === "failed" && <ErrorLine text={defaults.error} />}
			{models.kind === "failed" && <ErrorLine text={models.error} />}
			{action.error && <ErrorLine text={action.error} />}
		</div>
	);
}
