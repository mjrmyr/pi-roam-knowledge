import {
	Button,
	Field,
	Heading,
	Input,
	ProgressiveDisclosure,
	Search,
	Text,
	TextArea,
} from "@earendil-works/elanor-react";
import { idOf, type SessionId } from "@earendil-works/pi-roam/v1";
import { type DocumentId, DocumentKind, DocumentText } from "@earendil-works/pi-roam/v1/markdown-documents";
import {
	AddIcon,
	ArrowBackIcon,
	ChevronRightIcon,
	type CollabText,
	ErrorLine,
	TextEditor,
	useAction,
	useCollabText,
	useErrorText,
	useNarrowViewport,
	useThing,
	useThings,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import {
	activatePane,
	applyPaneEdit,
	closePanes,
	groupOf,
	groupsOf,
	openPane,
	type Pane,
	type PaneGroupId,
	type PaneId,
	PaneLayout,
	PaneShown,
	panesOf,
	paneTree,
	splitPane,
} from "@earendil-works/pi-roam/v1/web/layout";
import { useCallback, useEffect, useRef, useState } from "react";
import { Chat } from "./chat.tsx";
import { Graph } from "./graph.tsx";
import { AddPane, Rail, type ViewName } from "./navigation.tsx";
import styles from "./notebook.module.css";
import { indexNotes } from "./notes.ts";

const empty = [] as const;
const documents = { kind: DocumentKind, from: "here" } as const;
type NoteDocument = { text: CollabText; markdown: string; error: string | undefined };

function WatchNote({
	session,
	id,
	report,
}: {
	session: SessionId;
	id: DocumentId;
	report: (id: DocumentId, document: NoteDocument) => void;
}) {
	const hold = useThing(DocumentKind, session, id, empty);
	const held = hold.kind === "ready" ? hold.held : undefined;
	const text = useCollabText(DocumentText, held?.can.read, held?.can.write);
	const error = hold.kind === "failed" ? hold.error : undefined;

	useEffect(() => {
		const live = text.kind === "open" ? text.session : undefined;
		function refresh() {
			report(id, { text, markdown: live?.text.toString() ?? "", error });
		}
		refresh();
		return live?.follow(refresh);
	}, [id, text, error, report]);
	return null;
}

function NoteEditor({ document }: { document: NoteDocument | undefined }) {
	const errorText = useErrorText();
	const text = document?.text;
	if (text?.kind === "failed") return <ErrorLine text={errorText(text.error)} />;
	if (document?.error) return <ErrorLine text={document.error} />;
	if (text?.kind !== "open") return <Text render={<p />}>Opening note…</Text>;
	return <TextEditor className={styles.editor} label="Note" language="markdown" text={text} />;
}

type DocumentRow = { id: DocumentId; title: string };
type Source = { rows: DocumentRow[]; error?: string };

function DocumentsFrom({
	session,
	report,
}: {
	session: SessionId;
	report: (session: SessionId, source: Source) => void;
}) {
	const listing = useThings(session, documents);
	useEffect(() => {
		if (listing.kind === "loading") return;
		if (listing.kind !== "ready") {
			report(session, { rows: [], error: listing.kind === "failed" ? listing.error : "Notes are unavailable." });
			return;
		}
		const rows = listing.rows.flatMap((row) => {
			const id = idOf(DocumentKind, row);
			return id ? [{ id, title: row.name }] : [];
		});
		report(session, { rows });
	}, [listing, session, report]);
	return null;
}

type Browse = { kind: "list" } | { kind: "note"; id: string };
type Draft = { kind: "draft"; from: Browse; title: string; body: string; source?: { id: string; title: string } };
type Main = Browse | Draft;
const list: Browse = { kind: "list" };

export function Notebook({ session, sources }: { session: SessionId; sources: readonly SessionId[] }) {
	const [snapshots, setSnapshots] = useState<Record<string, Source>>({});
	const report = useCallback((from: SessionId, source: Source) => {
		setSnapshots((current) => {
			const previous = current[from];
			if (
				previous &&
				previous.error === source.error &&
				previous.rows.length === source.rows.length &&
				previous.rows.every(
					(row, index) => row.id === source.rows[index]?.id && row.title === source.rows[index]?.title,
				)
			)
				return current;
			return { ...current, [from]: source };
		});
	}, []);
	const workspace = useWorkspace(session, empty);
	const held = workspace.kind === "ready" ? workspace.held : undefined;
	const action = useAction(held);
	const make = held?.can.make;
	const [noteDocuments, setNoteDocuments] = useState<Record<string, NoteDocument>>({});
	const [main, setMain] = useState<Main>(list);
	const [layout, setLayout] = useState(() => ({
		tree: phoneWidth() ? paneTree([paneIds.main]) : openPane(paneTree([paneIds.main]), paneIds.chat, paneIds.main),
		focus: paneIds.main as PaneId | undefined,
	}));
	const narrow = useNarrowViewport();
	const [railOpen, showRail] = useState(false);
	const toggleDrawer = useCallback(() => showRail((open) => !open), []);
	const [railExpanded, expandRail] = useState(true);
	const [query, search] = useState("");
	const searchField = useRef<HTMLInputElement>(null);
	const reportDocument = useCallback((id: DocumentId, document: NoteDocument) => {
		setNoteDocuments((current) => {
			const previous = current[id];
			return previous?.text === document.text &&
				previous.markdown === document.markdown &&
				previous.error === document.error
				? current
				: { ...current, [id]: document };
		});
	}, []);
	const rows = sources.flatMap((from) => (snapshots[from]?.rows ?? []).map((row) => ({ ...row, session: from })));
	const notes = indexNotes(
		rows.map((row) => ({ id: row.id, title: row.title, text: noteDocuments[row.id]?.markdown ?? "" })),
	);
	const loaded = sources.every((from) => snapshots[from] !== undefined);
	const view = main.kind === "draft" ? main.from : main;
	const active = notes.find((note) => view.kind === "note" && note.id === view.id);
	const activeRow = rows.find((row) => row.id === active?.id);
	const chatSession = activeRow?.session ?? session;
	const incoming = notes.filter((note) => active && note.links.includes(active.id));
	const outgoing = notes.filter((note) => active?.links.includes(note.id));
	const duplicate =
		main.kind === "draft" && notes.some((note) => note.title.toLowerCase() === main.title.trim().toLowerCase());

	function openMain(next: Main) {
		setMain(next);
		setLayout((current) => {
			if (next.kind === "list") {
				const notesOpened = openPane(current.tree, paneIds.main);
				return closePanes(notesOpened, [paneIds.editor], paneIds.main);
			}
			if (groupOf(current.tree, paneIds.editor)) {
				return { tree: activatePane(current.tree, paneIds.editor), focus: paneIds.editor };
			}
			const notesOpened = openPane(current.tree, paneIds.main);
			const notesGroup = groupOf(notesOpened, paneIds.main);
			const editorOpened = openPane(notesOpened, paneIds.editor);
			const split = notesGroup
				? splitPane(editorOpened, paneIds.editor, notesGroup.paneGroup, "right")
				: editorOpened;
			return { tree: activatePane(split, paneIds.main), focus: paneIds.editor };
		});
		if (narrow) showRail(false);
	}
	function open(id: string) {
		openMain({ kind: "note", id });
	}
	function begin(source?: Draft["source"]) {
		openMain({ kind: "draft", from: source && view.kind === "note" ? view : list, title: "", body: "", source });
	}
	function focusSearch() {
		if (narrow) openMain(list);
		else setLayout((current) => ({ tree: openPane(current.tree, paneIds.main), focus: paneIds.main }));
		requestAnimationFrame(() => searchField.current?.focus());
	}
	function openView(name: ViewName, group?: PaneGroupId) {
		const pane = paneIds[name];
		setLayout((current) => {
			if (groupOf(current.tree, pane)) return { tree: activatePane(current.tree, pane), focus: pane };
			const anchorGroup =
				groupsOf(current.tree).find((entry) => entry.paneGroup === group) ??
				groupOf(current.tree, current.focus ?? paneIds.main);
			const anchor = anchorGroup?.active ?? anchorGroup?.tabs[0];
			const opened =
				anchor === undefined && panesOf(current.tree).length === 0
					? paneTree([pane])
					: openPane(current.tree, pane, anchor);
			const tree =
				anchorGroup && groupOf(opened, pane)?.paneGroup !== undefined
					? splitPane(opened, pane, anchorGroup.paneGroup, "right")
					: opened;
			return { tree, focus: pane };
		});
		if (narrow) showRail(false);
	}
	const editorTitle = main.kind === "draft" ? (main.source ? "Branch" : "New note") : "Note";

	function save(draft: Draft) {
		if (!make || duplicate || !draft.title.trim() || action.pending) return;
		const markdown = draft.source
			? `Continues [[${draft.source.id}|${draft.source.title}]]\n\n${draft.body}`
			: draft.body;
		void action.run(async (ctx) => {
			const result = await make.makeThing(
				{ kind: DocumentKind.name, name: draft.title.trim(), input: { markdown } },
				ctx,
			);
			search("");
			open(result.thing);
		});
	}

	const notesContent = (
		<main className={styles.primary}>
			{sources.map((from) => snapshots[from]?.error && <ErrorLine key={from} text={snapshots[from]?.error} />)}
			<section className={styles.list}>
				<div className={styles.notesToolbar}>
					{!narrow && <Heading level={2}>Notes</Heading>}
					<div className={styles.notesActions}>
						<Search
							density={narrow ? "default" : "compact"}
							rootClassName={styles.notesSearch}
							aria-label="Search notes"
							placeholder="Search notes"
							ref={searchField}
							value={query}
							onChange={(event) => search(event.target.value)}
						/>
						<Button
							hierarchy="tertiary"
							className={`${styles.action} ${styles.newNote}`}
							iconStart={<AddIcon />}
							disabled={!make}
							onClick={() => begin()}
						>
							New note
						</Button>
					</div>
				</div>
				{!loaded && <Text render={<p />}>Loading notes…</Text>}
				{notes.length === 0 && loaded && <Text render={<p />}>No notes yet. Create a note to start.</Text>}
				{notes
					.filter((note) => `${note.title} ${note.text}`.toLowerCase().includes(query.toLowerCase()))
					.map((note) => (
						<Button
							hierarchy="tertiary"
							className={`${styles.action} ${styles.noteRow}`}
							key={note.id}
							onClick={() => open(note.id)}
						>
							{note.title}
						</Button>
					))}
			</section>
		</main>
	);
	const editorContent = (
		<main className={styles.primary}>
			{main.kind === "note" && active && activeRow && (
				<article key={activeRow.id} className={styles.noteArticle}>
					<div className={styles.noteActions}>
						<Button
							className={styles.action}
							density="compact"
							hierarchy="tertiary"
							iconStart={<ArrowBackIcon aria-hidden="true" />}
							onClick={() => openMain(list)}
						>
							Back
						</Button>
						<Button
							className={styles.action}
							hierarchy="tertiary"
							density="compact"
							iconStart={<AddIcon />}
							disabled={!make}
							onClick={() => begin(active)}
						>
							Branch
						</Button>
					</div>
					<Heading level={2}>{active.title}</Heading>
					<NoteEditor document={noteDocuments[activeRow.id]} />
					{(outgoing.length > 0 || incoming.length > 0) && (
						<ProgressiveDisclosure.Root className={styles.links}>
							<ProgressiveDisclosure.Trigger
								render={
									<Button
										className={`${styles.action} ${styles.linksToggle}`}
										hierarchy="tertiary"
										density="compact"
										iconStart={<ChevronRightIcon className={styles.linksChevron} aria-hidden="true" />}
									/>
								}
							>
								Links ({outgoing.length}) · Backlinks ({incoming.length})
							</ProgressiveDisclosure.Trigger>
							<ProgressiveDisclosure.Panel>
								<div className={styles.linkGroups}>
									{outgoing.length > 0 && (
										<div className={styles.linkGroup}>
											<Heading level={3}>Links</Heading>
											{outgoing.map((note) => (
												<Button
													className={styles.action}
													hierarchy="tertiary"
													density="compact"
													key={note.id}
													onClick={() => open(note.id)}
												>
													{note.title}
												</Button>
											))}
										</div>
									)}
									{incoming.length > 0 && (
										<div className={styles.linkGroup}>
											<Heading level={3}>Backlinks</Heading>
											{incoming.map((note) => (
												<Button
													className={styles.action}
													hierarchy="tertiary"
													density="compact"
													key={note.id}
													onClick={() => open(note.id)}
												>
													{note.title}
												</Button>
											))}
										</div>
									)}
								</div>
							</ProgressiveDisclosure.Panel>
						</ProgressiveDisclosure.Root>
					)}
				</article>
			)}
			{main.kind === "note" && !active && <Text render={<p />}>{loaded ? "Opening note…" : "Loading notes…"}</Text>}
			{main.kind === "draft" && (
				<form
					className={styles.draft}
					onSubmit={(event) => {
						event.preventDefault();
						save(main);
					}}
				>
					<Heading level={2}>{main.source ? "Branch" : "New note"}</Heading>
					{main.source && <Text render={<p />}>Continues {main.source.title}</Text>}
					<Field.Root className={styles.draftField}>
						<Field.Label>Note title</Field.Label>
						<Input
							value={main.title}
							onChange={(event) => setMain({ ...main, title: event.target.value })}
							ref={focusTitle}
						/>
					</Field.Root>
					<Field.Root className={`${styles.draftField} ${styles.draftBody}`}>
						<Field.Label>Note body</Field.Label>
						<TextArea value={main.body} onChange={(event) => setMain({ ...main, body: event.target.value })} />
					</Field.Root>
					{duplicate && <Text render={<p />}>That title is taken.</Text>}
					<ErrorLine text={action.error} />
					<div className={styles.draftActions}>
						<Button
							type="submit"
							className={styles.action}
							hierarchy="tertiary"
							disabled={!make || !main.title.trim() || duplicate || action.pending}
						>
							Create note
						</Button>
						<Button
							className={styles.action}
							hierarchy="tertiary"
							disabled={action.pending}
							onClick={() => openMain(main.from)}
						>
							Cancel
						</Button>
					</div>
				</form>
			)}
		</main>
	);
	const openPanes = panesOf(layout.tree);
	const views: ViewName[] = ["main", "graph", "chat"];
	const available = views.filter((name) => !openPanes.includes(paneIds[name]));
	const panes: Pane[] = [
		{ pane: paneIds.main, title: "Notes", closable: true, keepMounted: true, content: notesContent },
		{ pane: paneIds.editor, title: editorTitle, closable: true, keepMounted: true, content: editorContent },
		{
			pane: paneIds.graph,
			title: "Graph",
			closable: true,
			content: (
				<div className={styles.secondary}>
					{notes.length ? (
						<Graph notes={notes} active={active?.id ?? ""} open={open} />
					) : (
						<Text render={<p />}>No notes to show yet.</Text>
					)}
				</div>
			),
		},
		{
			pane: paneIds.chat,
			title: "Chat",
			closable: true,
			keepMounted: true,
			content: (
				<div className={styles.secondary}>
					<Chat key={chatSession} session={chatSession} title={active?.title ?? ""} />
				</div>
			),
		},
	];
	function closeViews(closed: readonly PaneId[]) {
		if (closed.includes(paneIds.editor)) setMain(list);
		setLayout((current) => closePanes(current.tree, closed, current.focus));
	}
	const shownOnPhone = openPanes.find((pane) => pane === layout.focus) ?? openPanes[0];
	return (
		<div className={styles.book}>
			{sources.map((from) => (
				<DocumentsFrom key={from} session={from} report={report} />
			))}
			{rows.map((row) => (
				<WatchNote key={row.id} session={row.session} id={row.id} report={reportDocument} />
			))}
			<div className={styles.body}>
				<Rail
					narrow={narrow}
					expanded={narrow ? railOpen : railExpanded}
					toggle={narrow ? toggleDrawer : () => expandRail(!railExpanded)}
					newNote={() => begin()}
					search={focusSearch}
					browse={() => openMain(list)}
					canCreate={!!make}
					openExtra={openView}
				/>
				<div className={styles.work}>
					{narrow ? (
						panes.map((pane) => {
							const shown = pane.pane === shownOnPhone;
							if (!shown && (!pane.keepMounted || !openPanes.includes(pane.pane))) return null;
							return (
								<div key={pane.pane} className={styles.phonePane} hidden={!shown}>
									<PaneShown value={shown}>{pane.content}</PaneShown>
								</div>
							);
						})
					) : openPanes.length === 0 ? (
						<AddPane views={available} onOpen={openView} />
					) : (
						<PaneLayout
							panes={panes}
							tree={layout.tree}
							focused={layout.focus}
							groupEnd={(group) => <AddPane views={available} onOpen={(name) => openView(name, group)} />}
							onChange={(edit) =>
								setLayout((current) => ({ ...current, tree: applyPaneEdit(current.tree, edit) }))
							}
							onFocus={(focus) => setLayout((current) => ({ tree: activatePane(current.tree, focus), focus }))}
							onClose={closeViews}
						/>
					)}
				</div>
			</div>
		</div>
	);
}
const paneIds = { main: "notes" as PaneId, editor: "note" as PaneId, graph: "graph" as PaneId, chat: "chat" as PaneId };
function phoneWidth() {
	return window.matchMedia("(max-width: 48rem)").matches;
}
function focusTitle(input: HTMLInputElement | null) {
	input?.focus();
}
