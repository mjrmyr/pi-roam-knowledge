import { Button, Heading, Text } from "@earendil-works/elanor-react";
import { type IdOf, idOf, type SessionId } from "@earendil-works/pi-roam/v1";
import { ArrowBackIcon, ErrorLine, useThing, useThings } from "@earendil-works/pi-roam/v1/web";
import { useCallback, useLayoutEffect, useMemo, useState } from "react";
import { CreateButton } from "./create-button.tsx";
import { KnowledgeList } from "./knowledge-list.tsx";
import { type Source, SourceKind } from "./source-contract.ts";
import { linkContext, sourceLinks } from "./source-links.ts";
import styles from "./sources.module.css";

type SourceId = IdOf<typeof SourceKind>;
const onlySources = { kind: SourceKind, from: "here" } as const;
const noRows = [] as const;
const readDetails = ["details"] as const;

export function useNotebookSources(session: SessionId) {
	const listing = useThings(session, onlySources);
	const [read, setRead] = useState<ReadonlyMap<SourceId, Source | null>>(new Map());
	const report = useCallback((id: SourceId, source: Source | null | undefined) => {
		setRead((previous) => {
			if (previous.get(id) === source) return previous;
			const next = new Map(previous);
			if (source === undefined) next.delete(id);
			else next.set(id, source);
			return next;
		});
	}, []);
	const rows = listing.kind === "ready" ? listing.rows : noRows;
	const ids = useMemo(
		() =>
			rows.flatMap((row) => {
				const id = idOf(SourceKind, row);
				return id && row.letIn ? [{ id, title: row.name }] : [];
			}),
		[rows],
	);
	const sources = useMemo(() => ids.flatMap(({ id }) => read.get(id) ?? []), [ids, read]);
	return {
		sources,
		loading: listing.kind === "loading" || ids.some(({ id }) => !read.has(id)),
		error:
			listing.kind === "failed"
				? listing.error
				: listing.kind === "unavailable"
					? "Sources are unavailable."
					: undefined,
		watchers: ids.map(({ id, title }) => (
			<ReadSource key={id} id={id} title={title} session={session} report={report} />
		)),
	};
}

function ReadSource({
	id,
	title,
	session,
	report,
}: {
	id: SourceId;
	title: string;
	session: SessionId;
	report: (id: SourceId, source: Source | null | undefined) => void;
}) {
	const hold = useThing(SourceKind, session, id, readDetails);
	const details = hold.kind === "ready" ? hold.held.data.details : undefined;
	const loading = hold.kind === "loading";
	useLayoutEffect(() => {
		if (!loading) report(id, details ? { id, title, ...details } : null);
		return () => report(id, undefined);
	}, [id, title, details, loading, report]);
	return null;
}

export function sourceByline(source: Source) {
	return [source.type, source.author].filter(Boolean).join(" · ");
}

export function SourcesView({
	directory,
	selected,
	narrow,
	notes,
	openSource,
	openLink,
	addSource,
}: {
	directory: ReturnType<typeof useNotebookSources>;
	selected: string | undefined;
	narrow: boolean;
	notes: readonly { id: string; title: string; text: string }[];
	openSource: (id?: string) => void;
	openLink: (note: string, link: string) => void;
	addSource: (() => void) | undefined;
}) {
	const [query, search] = useState("");
	const source = directory.sources.find(({ id }) => id === selected);
	if (source) {
		const incoming = notes.flatMap((note) =>
			sourceLinks(note.text)
				.filter((link) => link.source === source.id)
				.map((link) => ({ note, link, passage: linkContext(note.text, link) })),
		);
		return (
			<section className={styles.detail}>
				<Button
					hierarchy="tertiary"
					density="compact"
					iconStart={<ArrowBackIcon />}
					className={styles.back}
					onClick={() => openSource()}
				>
					Sources
				</Button>
				<Heading level={2}>{source.title}</Heading>
				<Text className={styles.muted}>{sourceByline(source)}</Text>
				{source.url && (
					<a className={styles.original} href={source.url} target="_blank" rel="noopener noreferrer">
						Open original ↗
					</a>
				)}
				<section className={styles.incoming}>
					<Heading level={3}>Linked from</Heading>
					{incoming.length === 0 && <Text className={styles.muted}>No links from notes yet.</Text>}
					<ul className={styles.rows}>
						{incoming.map(({ note, link, passage }) => (
							<li key={`${note.id}:${link.id}`}>
								<button type="button" className={styles.row} onClick={() => openLink(note.id, link.id)}>
									<strong>{note.title} ↗</strong>
									<span className={styles.passage}>
										{passage.before}
										<mark>{passage.linked}</mark>
										{passage.after}
									</span>
								</button>
							</li>
						))}
					</ul>
				</section>
			</section>
		);
	}
	return (
		<KnowledgeList
			title="Sources"
			narrow={narrow}
			search={{ label: "Search sources", query, change: search, inputRef: null }}
			create={addSource && <CreateButton label="Add source" disabled={false} onClick={addSource} />}
			status={
				<>
					<ErrorLine text={directory.error} />
					{directory.loading && <Text>Loading sources…</Text>}
					{selected && !directory.loading && <Text>This source is no longer available.</Text>}
					{!selected && !directory.loading && !directory.error && directory.sources.length === 0 && (
						<Text>Select text in a note to link a source.</Text>
					)}
				</>
			}
		>
			{directory.sources
				.filter((source) => matchesSource(source, query))
				.map((source) => (
					<li key={source.id}>
						<button type="button" className={styles.row} onClick={() => openSource(source.id)}>
							<strong>{source.title}</strong>
							<small>{sourceByline(source)}</small>
						</button>
					</li>
				))}
		</KnowledgeList>
	);
}

export function matchesSource(source: Source, query: string) {
	return `${source.title} ${sourceByline(source)}`.toLowerCase().includes(query.trim().toLowerCase());
}
