import { Button, Heading, Input, Text } from "@earendil-works/elanor-react";
import { PI_WORKSPACE, type SessionId, sessionOf, type Workspace } from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	ChevronRightIcon,
	ErrorLine,
	type Held,
	MenuBookIcon,
	NotAvailable,
	useAction,
	useRolePlaces,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { firstOffered, useSessionModels } from "@earendil-works/pi-roam/v1/web/providers";
import { FirstLogin, useNearestDefaults } from "@earendil-works/pi-roam/v1/web/sessions";
import { type FormEvent, useState } from "react";
import { HomeLink } from "./home-link.tsx";
import styles from "./shelf.module.css";

const NOTEBOOK_PREFIX = "Knowledge · ";
const INFO = ["info"] as const;
const ALL_PLACES = {};

type ShelfProps = { select: (session: SessionId) => void };

export function Shelf({ select }: ShelfProps) {
	const root = useWorkspace(PI_WORKSPACE, INFO);
	if (root.kind === "failed") return <ErrorLine text={root.error} />;
	if (root.kind === "unavailable") return <NotAvailable />;
	if (root.kind === "loading") return null;
	return <Notebooks root={root.held} select={select} />;
}

type NotebooksProps = ShelfProps & { root: Held<typeof Workspace, typeof INFO> };

function Notebooks({ root, select }: NotebooksProps) {
	const places = useRolePlaces(root.data.info.workspace, ALL_PLACES);
	const notebooks =
		places.kind === "ready"
			? places.rows
					.filter((place) => place.kind === SessionWorkspace.name && place.name.startsWith(NOTEBOOK_PREFIX))
					.sort((left, right) => left.name.localeCompare(right.name))
			: [];
	return (
		<div className={styles.shelf}>
			<section className={styles.notebooks}>
				<HomeLink />
				<Heading level={2}>Notebooks</Heading>
				<NewNotebook root={root} select={select} />
				{places.kind === "loading" && <Text>Loading notebooks…</Text>}
				{places.kind === "failed" && <ErrorLine text={places.error} />}
				{places.kind === "unavailable" && <NotAvailable />}
				{places.kind === "ready" && notebooks.length === 0 && (
					<Text className={styles.hint}>
						No notebooks yet. Keep Markdown notes and a conversation with Pi in each notebook.
					</Text>
				)}
				{notebooks.map((notebook) => (
					<button
						key={notebook.workspace}
						type="button"
						className={styles.notebook}
						onClick={() => select(sessionOf(notebook.workspace))}
					>
						<MenuBookIcon />
						<span>{notebook.name.slice(NOTEBOOK_PREFIX.length)}</span>
						<ChevronRightIcon />
					</button>
				))}
			</section>
		</div>
	);
}

function NewNotebook({ root, select }: NotebooksProps) {
	const [name, setName] = useState("");
	const workspace = root.data.info.workspace;
	const make = root.can.make;
	const action = useAction(root);
	const defaults = useNearestDefaults(workspace);
	const models = useSessionModels(workspace, "new");
	if (!make) return null;
	if (defaults.kind === "failed") return <ErrorLine text={defaults.error} />;
	if (models.kind === "failed") return <ErrorLine text={models.error} />;
	if (models.kind === "unavailable") return <ErrorLine text={models.why} />;
	const isLoading = defaults.kind === "loading" || models.kind === "loading";
	const model = isLoading ? null : (defaults.defaults?.model ?? firstOffered(models.rows));
	const title = name.trim();
	const canCreate = !isLoading && !action.pending && title.length > 0;

	async function createNotebook(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!make || !canCreate) return;
		const result = await action.run((context) =>
			make.makeWorkspace(
				{
					kind: SessionWorkspace.name,
					name: NOTEBOOK_PREFIX + title,
					input: { shared: false, location: null, model },
				},
				context,
			),
		);
		if (result.kind === "done") select(sessionOf(result.value.workspace));
	}

	return (
		<div className={styles.create}>
			<form onSubmit={createNotebook} className={styles.form}>
				<Input
					aria-label="Notebook name"
					placeholder="Notebook name"
					value={name}
					onChange={(event) => setName(event.currentTarget.value)}
					disabled={action.pending}
				/>
				<Button type="submit" disabled={!canCreate}>
					Create notebook
				</Button>
			</form>
			<Text className={styles.hint}>New notebooks are private.</Text>
			{!isLoading && !model && <FirstLogin workspace={workspace} />}
			{action.error && <ErrorLine text={action.error} />}
		</div>
	);
}
