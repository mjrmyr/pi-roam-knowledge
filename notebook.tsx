import { idOf, type SessionId } from "@earendil-works/pi-roam/v1";
import { type DocumentId, DocumentKind, DocumentText } from "@earendil-works/pi-roam/v1/markdown-documents";
import {
	ErrorLine,
	TextEditor,
	useAction,
	useCollabText,
	useErrorText,
	useThing,
	useThings,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { useCallback, useEffect, useRef, useState } from "react";
import { Chat } from "./chat.tsx";
import { Graph } from "./graph.tsx";
import { DockButton, type ExtraPane, PaneBar, Rail } from "./navigation.tsx";
import styles from "./notebook.module.css";
import { indexNotes } from "./notes.ts";

const empty = [] as const;
const documents = { kind: DocumentKind, from: "here" } as const;
function Document({
	session,
	id,
	active,
	update,
}: {
	session: SessionId;
	id: DocumentId;
	active: boolean;
	update: (id: string, text: string) => void;
}) {
	const hold = useThing(DocumentKind, session, id, empty);
	const held = hold.kind === "ready" ? hold.held : undefined;
	const text = useCollabText(DocumentText, held?.can.read, held?.can.write);
	const errorText = useErrorText();
	const live = text.kind === "open" ? text.session : undefined;
	useEffect(() => {
		if (!live) return;
		function refresh() {
			if (live) update(id, live.text.toString());
		}
		refresh();
		return live.follow(refresh);
	}, [id, live, update]);
	if (!active) return null;
	if (text.kind === "failed") return <ErrorLine text={errorText(text.error)} />;
	if (hold.kind === "failed") return <ErrorLine text={hold.error} />;
	if (text.kind !== "open") return <p>Opening note…</p>;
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
	const [texts, setTexts] = useState<Record<string, string>>({});
	const [main, setMain] = useState<Main>(list);
	const [mainOpen, showMain] = useState(true);
	const [phonePane, showPhonePane] = useState<"main" | ExtraPane>("main");
	const [graph, showGraph] = useState(false);
	const [chat, showChat] = useState(() => !phoneWidth());
	const [rail, showRail] = useState(() => !phoneWidth());
	const [query, search] = useState("");
	const searchField = useRef<HTMLInputElement>(null);
	const update = useCallback(
		(id: string, text: string) =>
			setTexts((current) => (current[id] === text ? current : { ...current, [id]: text })),
		[],
	);
	const rows = sources.flatMap((from) => (snapshots[from]?.rows ?? []).map((row) => ({ ...row, session: from })));
	const notes = indexNotes(rows.map((row) => ({ id: row.id, title: row.title, text: texts[row.id] ?? "" })));
	const loaded = sources.every((from) => snapshots[from] !== undefined);
	const view = main.kind === "draft" ? main.from : main;
	const active = notes.find((note) => view.kind === "note" && note.id === view.id);
	const chatSession = rows.find((row) => row.id === active?.id)?.session ?? session;
	const incoming = notes.filter((note) => active && note.links.includes(active.id));
	const outgoing = notes.filter((note) => active?.links.includes(note.id));
	const duplicate =
		main.kind === "draft" && notes.some((note) => note.title.toLowerCase() === main.title.trim().toLowerCase());

	function openMain(next: Main) {
		setMain(next);
		showMain(true);
		showPhonePane("main");
		if (phoneWidth()) showRail(false);
	}
	function open(id: string) {
		openMain({ kind: "note", id });
	}
	function begin(source?: Draft["source"]) {
		openMain({ kind: "draft", from: source && view.kind === "note" ? view : list, title: "", body: "", source });
	}
	function focusSearch() {
		openMain(list);
		requestAnimationFrame(() => searchField.current?.focus());
	}
	function openExtra(pane: ExtraPane) {
		if (pane === "graph") showGraph(true);
		else showChat(true);
		showPhonePane(pane);
		if (phoneWidth()) showRail(false);
	}
	const choices = { main: mainOpen, graph, chat, browse: () => openMain(list), openExtra };
	const mainTitle =
		main.kind === "list" ? "My notes" : main.kind === "draft" ? (main.source ? "Branch" : "New note") : "Note";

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

	return (
		<div className={styles.book}>
			{sources.map((from) => (
				<DocumentsFrom key={from} session={from} report={report} />
			))}
			<div className={styles.phoneBar}>
				<DockButton open={rail} toggle={() => showRail(!rail)} />
				<span>{phonePane === "main" ? "Knowledge" : phonePane === "graph" ? "Graph" : "Chat"}</span>
			</div>
			<div className={styles.body} data-phone-pane={phonePane}>
				{rail && (
					<button
						className={styles.scrim}
						type="button"
						aria-label="Close Knowledge sidebar"
						onClick={() => showRail(false)}
					/>
				)}
				<Rail
					expanded={rail}
					toggle={() => showRail(!rail)}
					newNote={() => begin()}
					search={focusSearch}
					browse={() => openMain(list)}
					canCreate={!!make}
					openExtra={openExtra}
				/>
				<div className={styles.work}>
					<div className={styles.panes}>
						{!mainOpen && !graph && !chat && <PaneBar choices={choices} />}

						<main className={styles.primary} data-pane="main" data-closed={!mainOpen}>
							<PaneBar title={mainTitle} close={() => showMain(false)} choices={choices} />
							{sources.map(
								(from) => snapshots[from]?.error && <ErrorLine key={from} text={snapshots[from]?.error} />,
							)}
							{main.kind === "list" && (
								<section className={styles.list}>
									<div className={styles.heading}>
										<h2>My notes</h2>
										<button type="button" disabled={!make} onClick={() => begin()}>
											＋ New note
										</button>
									</div>
									<input
										type="search"
										aria-label="Search notes"
										placeholder="Search notes"
										ref={searchField}
										value={query}
										onChange={(event) => search(event.target.value)}
									/>
									{!loaded && <p>Loading notes…</p>}
									{notes.length === 0 && loaded && <p>No notes yet. Create a note to start.</p>}
									{notes
										.filter((note) =>
											`${note.title} ${note.text}`.toLowerCase().includes(query.toLowerCase()),
										)
										.map((note) => (
											<button
												type="button"
												className={styles.noteRow}
												key={note.id}
												onClick={() => open(note.id)}
											>
												{note.title}
											</button>
										))}
								</section>
							)}
							{main.kind === "note" && active && (
								<div className={styles.noteHeading}>
									<button type="button" onClick={() => openMain(list)}>
										‹ My notes
									</button>
									<div className={styles.heading}>
										<h2>{active.title}</h2>
										<button type="button" disabled={!make} onClick={() => begin(active)}>
											＋ Branch
										</button>
									</div>
								</div>
							)}
							{rows.map((row) => (
								<Document
									key={row.id}
									session={row.session}
									id={row.id}
									active={main.kind === "note" && row.id === active?.id}
									update={update}
								/>
							))}
							{main.kind === "note" && active && (
								<div className={styles.links}>
									<span>
										Link a thought with <code>[[Note title]]</code>
									</span>
									{outgoing.length > 0 && (
										<div>
											Links{" "}
											{outgoing.map((note) => (
												<button type="button" key={note.id} onClick={() => open(note.id)}>
													{note.title}
												</button>
											))}
										</div>
									)}
									{incoming.length > 0 && (
										<div>
											Backlinks{" "}
											{incoming.map((note) => (
												<button type="button" key={note.id} onClick={() => open(note.id)}>
													{note.title}
												</button>
											))}
										</div>
									)}
								</div>
							)}
							{main.kind === "note" && !active && <p>{loaded ? "Opening note…" : "Loading notes…"}</p>}
							{main.kind === "draft" && (
								<form
									className={styles.draft}
									onSubmit={(event) => {
										event.preventDefault();
										save(main);
									}}
								>
									<h2>{main.source ? "Branch" : "New note"}</h2>
									{main.source && <p>Continues {main.source.title}</p>}
									<label>
										Note title
										<input
											value={main.title}
											onChange={(event) => setMain({ ...main, title: event.target.value })}
											ref={focusTitle}
										/>
									</label>
									<label className={styles.draftBody}>
										Note body
										<textarea
											value={main.body}
											onChange={(event) => setMain({ ...main, body: event.target.value })}
										/>
									</label>
									{duplicate && <p>That title is taken.</p>}
									<ErrorLine text={action.error} />
									<div className={styles.draftActions}>
										<button
											type="submit"
											disabled={!make || !main.title.trim() || duplicate || action.pending}
										>
											Create note
										</button>
										<button type="button" disabled={action.pending} onClick={() => openMain(main.from)}>
											Cancel
										</button>
									</div>
								</form>
							)}
						</main>
						{graph && (
							<section className={styles.secondary} data-pane="graph" aria-label="Graph">
								<PaneBar title="Graph" close={() => showGraph(false)} choices={choices} />
								<div className={styles.paneContent}>
									{notes.length ? (
										<Graph notes={notes} active={active?.id ?? ""} open={open} />
									) : (
										<p>No notes to show yet.</p>
									)}
								</div>
							</section>
						)}
						{chat && (
							<aside className={styles.secondary} data-pane="chat" aria-label="Chat">
								<PaneBar title="Chat" close={() => showChat(false)} choices={choices} />
								<div className={styles.paneContent}>
									<Chat key={chatSession} session={chatSession} title={active?.title ?? ""} />
								</div>
							</aside>
						)}
					</div>
				</div>
			</div>
		</div>
	);
}

function phoneWidth() {
	return window.matchMedia("(max-width: 950px)").matches;
}
function focusTitle(input: HTMLInputElement | null) {
	input?.focus();
}
