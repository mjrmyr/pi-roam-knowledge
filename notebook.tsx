import { Button, Field, Heading, Input, ProgressiveDisclosure, Text } from "@earendil-works/elanor-react";
import { type Context, idOf, type SessionId } from "@earendil-works/pi-roam/v1";
import { type DocumentId, DocumentKind } from "@earendil-works/pi-roam/v1/markdown-documents";
import { SessionPresence } from "@earendil-works/pi-roam/v1/sessions";
import {
	AddIcon,
	ArrowBackIcon,
	ChevronRightIcon,
	type CollabText,
	ErrorLine,
	ManageDialog,
	useAction,
	useErrorText,
	useHeld,
	useSheet,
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
import { type ReactNode, useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Chat } from "./chat.tsx";
import { CreateButton } from "./create-button.tsx";
import { Graph } from "./graph.tsx";
import { KnowledgeList, KnowledgeListRow } from "./knowledge-list.tsx";
import { AddPane, type NotebookRailState, Rail, type ViewName } from "./navigation.tsx";
import { NoteBody } from "./note-body.tsx";
import { useNoteCollaboration } from "./note-collaboration.ts";
import { NoteOptions } from "./note-options.tsx";
import styles from "./notebook.module.css";
import { SourcesView, useNotebookSources } from "./notebook-sources.tsx";
import { indexNotes } from "./notes.ts";
import { type NewSource, SourceKind } from "./source-contract.ts";
import type { NoteSources } from "./source-editor.tsx";
import { SourcePicker } from "./source-picker.tsx";
import { type NoteTargets, noteTargets, titleKey } from "./wiki-links.ts";

const empty = [] as const;
const documents = { kind: DocumentKind, from: "here" } as const;
type NoteDocument = {
	text: CollabText;
	markdown: string;
	error: string | undefined;
	resendSelection: () => void;
};

type NoteWatch = {
	session: SessionId;
	id: DocumentId;
	report: (id: DocumentId, document: NoteDocument) => void;
};

function WatchNote({ showingEditor, ...note }: NoteWatch & { showingEditor: boolean }) {
	const [watch, setWatch] = useState({ showingEditor, generation: 0 });
	if (watch.showingEditor !== showingEditor) {
		setWatch({ showingEditor, generation: watch.generation + (showingEditor ? 0 : 1) });
	}
	return <WatchNoteText key={watch.generation} {...note} />;
}

function WatchNoteText({ session, id, report }: NoteWatch) {
	const hold = useThing(DocumentKind, session, id, empty);
	const held = hold.kind === "ready" ? hold.held : undefined;
	const { text, resendSelection } = useNoteCollaboration(held?.can.read, held?.can.write);
	const error = hold.kind === "failed" ? hold.error : undefined;

	useLayoutEffect(() => {
		const live = text.kind === "open" ? text.session : undefined;
		function refresh() {
			report(id, { text, markdown: live?.text.toString() ?? "", error, resendSelection });
		}
		refresh();
		return live?.follow(refresh);
	}, [id, text, error, report, resendSelection]);
	return null;
}

function NoteEditor({
	document,
	focusBody,
	title,
	back,
	branch,
	options,
	targets,
	openNote,
	sources,
}: {
	document: NoteDocument | undefined;
	focusBody: boolean;
	title: string;
	back: () => void;
	branch: (() => void) | undefined;
	options: ReactNode;
	targets: NoteTargets;
	openNote: (id: string) => void;
	sources: NoteSources;
}) {
	const errorText = useErrorText();
	const text = document?.text;
	function renderHeader(dictation: ReactNode) {
		return (
			<header>
				<div className={styles.noteActions}>
					<Button
						className={styles.action}
						density="compact"
						hierarchy="tertiary"
						iconStart={<ArrowBackIcon aria-hidden="true" />}
						onClick={back}
					>
						Notes
					</Button>
					<div className={styles.noteTools}>
						{dictation}
						<Button
							className={styles.action}
							hierarchy="tertiary"
							density="compact"
							iconStart={<AddIcon />}
							disabled={!branch}
							onClick={branch}
						>
							Branch
						</Button>
						{options}
					</div>
				</div>
				<Heading level={2}>{title}</Heading>
			</header>
		);
	}
	if (document && text?.kind === "open" && !document.error) {
		return (
			<NoteBody
				text={text}
				focusBody={focusBody}
				resendSelection={document.resendSelection}
				renderHeader={renderHeader}
				targets={targets}
				openNote={openNote}
				sources={sources}
			/>
		);
	}
	const error = text?.kind === "failed" ? errorText(text.error) : document?.error;
	return (
		<>
			{renderHeader(null)}
			{error ? <ErrorLine text={error} /> : <Text render={<p />}>Opening note…</Text>}
		</>
	);
}

type Browse = { kind: "list" } | { kind: "note"; id: string; focusBody: boolean; reveal?: { link: string } };
type Draft = { kind: "draft"; from: Browse; title: string; source?: { id: string; title: string } };
type Main = Browse | Draft | { kind: "sources"; id: string | undefined };
const list: Browse = { kind: "list" };

export function Notebook({
	session,
	name,
	canShare,
	rail,
}: {
	session: SessionId;
	name: string;
	canShare: boolean;
	rail: NotebookRailState;
}) {
	const shareSheet = useSheet();
	const newSourceSheet = useSheet();
	const sourceDirectory = useNotebookSources(session);
	useHeld(SessionPresence, { session }, empty);
	const listing = useThings(session, documents);
	const workspace = useWorkspace(session, ["makes"]);
	const held = workspace.kind === "ready" ? workspace.held : undefined;
	const action = useAction(held);
	const make = held?.can.make;
	const canCreateSource = make && held.data.makes.includes(SourceKind.name);
	const move = held?.can.move;
	const rename = held?.can.rename;
	const [noteDocuments, setNoteDocuments] = useState<Record<string, NoteDocument>>({});
	const [main, setMain] = useState<Main>(list);
	const [layout, setLayout] = useState(() => ({
		tree: phoneWidth() ? paneTree([paneIds.main]) : openPane(paneTree([paneIds.main]), paneIds.chat, paneIds.main),
		focus: paneIds.main as PaneId | undefined,
	}));
	const { narrow, closeDrawer } = rail;
	const [query, search] = useState("");
	const searchField = useRef<HTMLInputElement>(null);
	const reportDocument = useCallback((id: DocumentId, document: NoteDocument) => {
		setNoteDocuments((current) => {
			const previous = current[id];
			const markdown = document.text.kind === "loading" ? (previous?.markdown ?? "") : document.markdown;
			return previous?.text === document.text &&
				previous.markdown === markdown &&
				previous.error === document.error &&
				previous.resendSelection === document.resendSelection
				? current
				: { ...current, [id]: { ...document, markdown } };
		});
	}, []);
	const visibleRows = listing.kind === "ready" ? listing.rows : empty;
	const rows = useMemo(
		() =>
			visibleRows.flatMap((row) => {
				const id = idOf(DocumentKind, row);
				return id
					? [
							{
								id,
								title: row.name,
								canDelete: row.kept === null && row.places,
								canRename: row.letIn && !row.fixed,
							},
						]
					: [];
			}),
		[visibleRows],
	);
	const targets = useMemo(() => noteTargets(rows), [rows]);
	const notes = indexNotes(
		rows.map((row) => ({ id: row.id, title: row.title, text: noteDocuments[row.id]?.markdown ?? "" })),
		targets,
	);
	const loading = listing.kind === "loading";
	const view = main.kind === "draft" ? main.from : main;
	const active = notes.find((note) => view.kind === "note" && note.id === view.id);
	const activeRow = rows.find((row) => row.id === active?.id);
	const incoming = notes.filter((note) => active && note.links.includes(active.id));
	const outgoing = notes.filter((note) => active?.links.includes(note.id));
	const duplicate = main.kind === "draft" && notes.some((note) => titleKey(note.title) === titleKey(main.title));

	function shareNotebook() {
		closeDrawer();
		shareSheet.open("share-notebook");
	}

	function openMain(next: Main) {
		setMain(next);
		setLayout((current) => ({ tree: openPane(current.tree, paneIds.main), focus: paneIds.main }));
		if (narrow) closeDrawer();
	}
	function open(id: string) {
		openMain({ kind: "note", id, focusBody: false });
	}
	function openSource(id?: string) {
		openMain({ kind: "sources", id });
	}
	function openSourceLink(id: string, link: string) {
		openMain({ kind: "note", id, focusBody: false, reveal: { link } });
	}
	async function createSource({ title, ...details }: NewSource) {
		if (!canCreateSource || !make) throw new Error("You do not have permission to create a source here.");
		const result = await action.run((context) =>
			make.makeThing({ kind: SourceKind.name, name: title, input: details }, context),
		);
		if (result.kind === "done") return result.value.thing;
		throw new Error(result.kind === "failed" ? result.error : "Another change is in progress.");
	}
	function begin(source?: Draft["source"]) {
		openMain({
			kind: "draft",
			from: source && view.kind === "note" ? { ...view, focusBody: false } : list,
			title: "",
			source,
		});
	}
	function focusSearch() {
		openMain(list);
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
		if (narrow) closeDrawer();
	}
	const mainTitle =
		main.kind === "sources"
			? "Sources"
			: main.kind === "list"
				? "Notes"
				: main.kind === "draft"
					? main.source
						? "Branch"
						: "New note"
					: "Note";

	function save(draft: Draft) {
		if (!make || duplicate || !draft.title.trim() || action.pending) return;
		const markdown = draft.source ? `Continues [[${draft.source.id}]]\n\n` : "";
		void action.run(async (ctx) => {
			const result = await make.makeThing(
				{ kind: DocumentKind.name, name: draft.title.trim(), input: { markdown } },
				ctx,
			);
			search("");
			openMain({
				kind: "note",
				id: result.thing,
				focusBody: !phoneWidth() && matchMedia("(pointer: fine)").matches,
			});
		});
	}

	function noteOptions(row: (typeof rows)[number]) {
		const renameThing = row.canRename ? rename?.renameThing : undefined;
		const removeThing = row.canDelete ? move?.removeThing : undefined;
		if (!renameThing && !removeThing) return null;

		async function renameNote(name: string, context: Context) {
			if (!renameThing || name === row.title) return;
			if (!name) throw new Error("Enter a note title.");
			if (rows.some((other) => other.id !== row.id && titleKey(other.title) === titleKey(name))) {
				throw new Error("A note with that title already exists.");
			}
			await renameThing({ thing: row.id, name }, context);
		}

		async function deleteNote(context: Context) {
			if (!removeThing) return;
			await removeThing({ thing: row.id }, context);
			setMain((current) => (current.kind === "note" && current.id === row.id ? list : current));
		}

		return (
			<NoteOptions
				title={row.title}
				backlinks={incoming}
				renameNote={renameThing ? renameNote : undefined}
				deleteNote={removeThing ? deleteNote : undefined}
			/>
		);
	}

	const openPanes = panesOf(layout.tree);
	const shownOnPhone = openPanes.find((pane) => pane === layout.focus) ?? openPanes[0];
	const activePane = narrow ? shownOnPhone : layout.focus;
	const activeView =
		activePane === paneIds.main
			? main.kind === "sources"
				? "sources"
				: "main"
			: activePane === paneIds.graph
				? "graph"
				: activePane === paneIds.chat
					? "chat"
					: undefined;
	const mainPaneShown = narrow
		? shownOnPhone === paneIds.main
		: groupOf(layout.tree, paneIds.main)?.active === paneIds.main;
	const shownNoteId = mainPaneShown && main.kind === "note" ? main.id : undefined;
	const mainContent = (
		<main className={styles.primary}>
			{main.kind === "sources" && (
				<SourcesView
					directory={sourceDirectory}
					selected={main.id}
					narrow={narrow}
					notes={notes}
					openSource={openSource}
					openLink={openSourceLink}
					addSource={canCreateSource ? () => newSourceSheet.open("new-source") : undefined}
				/>
			)}
			{listing.kind === "failed" && <ErrorLine text={listing.error} />}
			{listing.kind === "unavailable" && <ErrorLine text="Notes are unavailable." />}
			{main.kind === "list" && (
				<KnowledgeList
					title="Notes"
					narrow={narrow}
					search={{ label: "Search notes", query, change: search, inputRef: searchField }}
					create={<CreateButton label="New note" disabled={!make} onClick={() => begin()} />}
					status={
						<>
							{loading && <Text render={<p />}>Loading notes…</Text>}
							{notes.length === 0 && listing.kind === "ready" && (
								<Text render={<p />}>No notes yet. Create a note to start.</Text>
							)}
						</>
					}
				>
					{notes
						.filter((note) => `${note.title} ${note.text}`.toLowerCase().includes(query.toLowerCase()))
						.map((note) => (
							<KnowledgeListRow key={note.id} title={note.title} open={{ select: () => open(note.id) }} />
						))}
				</KnowledgeList>
			)}
			{main.kind === "note" && active && activeRow && (
				<article key={activeRow.id} className={styles.noteArticle}>
					{mainPaneShown && (
						<NoteEditor
							document={noteDocuments[activeRow.id]}
							focusBody={main.focusBody}
							title={active.title}
							back={() => openMain(list)}
							branch={make ? () => begin(active) : undefined}
							targets={targets}
							openNote={open}
							sources={{
								sources: sourceDirectory.sources,
								create: canCreateSource ? createSource : undefined,
								open: openSource,
								reveal: main.reveal,
							}}
							options={noteOptions(activeRow)}
						/>
					)}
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
			{main.kind === "note" && !active && (
				<article className={styles.noteArticle}>
					<Button
						hierarchy="tertiary"
						density="compact"
						onClick={() => openMain(list)}
						iconStart={<ArrowBackIcon />}
					>
						Notes
					</Button>
					<Text render={<p />}>{loading ? "Loading notes…" : "This note is no longer available."}</Text>
				</article>
			)}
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
	const views: ViewName[] = ["main", "graph", "chat"];
	const available = views.filter((name) => !openPanes.includes(paneIds[name]));
	const panes: Pane[] = [
		{ pane: paneIds.main, title: mainTitle, closable: true, keepMounted: true, content: mainContent },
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
					<Chat session={session} title={active?.title ?? ""} />
				</div>
			),
		},
	];
	function add(name: ViewName, group?: PaneGroupId) {
		if (name === "main") setMain(list);
		openView(name, group);
	}
	return (
		<div className={styles.book}>
			{shareSheet.isOpen("share-notebook") && <ManageDialog workspace={session} onClose={shareSheet.close} />}
			{sourceDirectory.watchers}
			{main.kind === "sources" && newSourceSheet.isOpen("new-source") && (
				<SourcePicker
					anchor={undefined}
					selection={undefined}
					sources={sourceDirectory.sources}
					createSource={
						canCreateSource
							? async (source) => {
									const id = await createSource(source);
									openSource(id);
									return id;
								}
							: undefined
					}
					linkSource={undefined}
					onClose={newSourceSheet.close}
				/>
			)}
			{rows.map((row) => (
				<WatchNote
					key={row.id}
					session={session}
					id={row.id}
					showingEditor={row.id === shownNoteId}
					report={reportDocument}
				/>
			))}
			<div className={styles.body}>
				<Rail
					{...rail}
					notebook={{
						current: { workspace: session, name },
						activeView,
						newNote: () => begin(),
						search: focusSearch,
						browse: () => openMain(list),
						browseSources: () => openSource(),
						canCreate: !!make,
						share: canShare ? shareNotebook : undefined,
						openExtra: openView,
					}}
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
						<AddPane views={available} onOpen={add} />
					) : (
						<PaneLayout
							panes={panes}
							tree={layout.tree}
							focused={layout.focus}
							groupEnd={(group) => <AddPane views={available} onOpen={(name) => add(name, group)} />}
							onChange={(edit) =>
								setLayout((current) => ({ ...current, tree: applyPaneEdit(current.tree, edit) }))
							}
							onFocus={(focus) => setLayout((current) => ({ tree: activatePane(current.tree, focus), focus }))}
							onClose={(closed) => setLayout((current) => closePanes(current.tree, closed, current.focus))}
						/>
					)}
				</div>
			</div>
		</div>
	);
}
const paneIds = { main: "notes" as PaneId, graph: "graph" as PaneId, chat: "chat" as PaneId };
function phoneWidth() {
	return window.matchMedia("(max-width: 48rem)").matches;
}
function focusTitle(input: HTMLInputElement | null) {
	input?.focus();
}
