import { idOf, type SessionId } from "@earendil-works/pi-roam/v1";
import { type DocumentId, DocumentKind, DocumentText } from "@earendil-works/pi-roam/v1/markdown-documents";
import {
	DockToRightIcon,
	ErrorLine,
	TextEditor,
	useAction,
	useCollabText,
	useErrorText,
	useThing,
	useThings,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { useCallback, useEffect, useState } from "react";
import { Chat } from "./chat.tsx";
import { Graph } from "./graph.tsx";
import { HomeLink } from "./home-link.tsx";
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
	const [selected, select] = useState<string>();
	const [query, search] = useState("");
	const [title, rename] = useState("");
	const [creating, create] = useState(false);
	const [branch, branchFrom] = useState("");
	const [graph, showGraph] = useState(false);
	const [chat, showChat] = useState(() => window.innerWidth > 950);
	const [rail, showRail] = useState(() => window.innerWidth > 950);
	const update = useCallback(
		(id: string, text: string) =>
			setTexts((current) => (current[id] === text ? current : { ...current, [id]: text })),
		[],
	);
	const rows = sources.flatMap((from) => (snapshots[from]?.rows ?? []).map((row) => ({ ...row, session: from })));
	const notes = indexNotes(rows.map((row) => ({ id: row.id, title: row.title, text: texts[row.id] ?? "" })));
	const loaded = sources.every((from) => snapshots[from] !== undefined);
	const active = notes.find((note) => note.id === selected) ?? notes[0];
	const chatSession = rows.find((row) => row.id === active?.id)?.session ?? session;
	const incoming = notes.filter((note) => active && note.links.includes(active.id));
	const outgoing = notes.filter((note) => active?.links.includes(note.id));
	const duplicate = notes.some((note) => note.title.toLowerCase() === title.trim().toLowerCase());
	function open(id: string) {
		select(id);
		showGraph(false);
		if (window.innerWidth <= 950) {
			showChat(false);
			showRail(false);
		}
	}
	function begin(parent: string) {
		branchFrom(parent);
		rename("");
		create(true);
		showRail(true);
		if (window.innerWidth <= 950) showChat(false);
	}
	function save() {
		if (!make || duplicate || !title.trim() || action.pending) return;
		const markdown = branch ? `Continues [[${branch}]]\n\n` : "";
		void action.run(async (ctx) => {
			const result = await make.makeThing({ kind: DocumentKind.name, name: title.trim(), input: { markdown } }, ctx);
			create(false);
			search("");
			open(result.thing);
		});
	}
	return (
		<div className={styles.book}>
			{sources.map((from) => (
				<DocumentsFrom key={from} session={from} report={report} />
			))}
			<header>
				<button
					type="button"
					className={styles.dock}
					aria-expanded={rail}
					aria-label={rail ? "Close Knowledge menu" : "Open Knowledge menu"}
					aria-controls="knowledge-menu"
					onClick={() => showRail(!rail)}
				>
					<DockToRightIcon aria-hidden="true" />
				</button>
			</header>
			<div className={styles.body} data-pane={chat ? "chat" : "editor"}>
				{rail && (
					<button
						className={styles.scrim}
						type="button"
						aria-label="Close Knowledge menu"
						onClick={() => showRail(false)}
					/>
				)}
				{rail && (
					<nav id="knowledge-menu" aria-label="Knowledge">
						<div className={styles.destinations}>
							<button
								type="button"
								aria-current={!graph && !chat}
								onClick={() => {
									showGraph(false);
									showChat(false);
									if (window.innerWidth <= 950) showRail(false);
								}}
							>
								My notes
							</button>
							<button
								type="button"
								aria-current={graph && !chat}
								onClick={() => {
									showGraph(true);
									showChat(false);
									if (window.innerWidth <= 950) showRail(false);
								}}
							>
								Graph
							</button>
							<button
								type="button"
								aria-current={chat}
								onClick={() => {
									showChat(true);
									if (window.innerWidth <= 950) showRail(false);
								}}
							>
								Chat
							</button>

							<HomeLink />
						</div>
						<button type="button" disabled={!make} onClick={() => begin("")}>
							＋ New note
						</button>
						{creating && (
							<form
								onSubmit={(event) => {
									event.preventDefault();
									save();
								}}
							>
								<input
									aria-label="Note title"
									placeholder="Note title"
									value={title}
									onChange={(event) => rename(event.target.value)}
									ref={focusTitle}
								/>
								{duplicate && <p>That title is taken.</p>}
								<button type="submit" disabled={duplicate || !title.trim() || action.pending}>
									Create
								</button>
								<button type="button" onClick={() => create(false)}>
									Cancel
								</button>
								<ErrorLine text={action.error} />
							</form>
						)}
						<input
							type="search"
							aria-label="Search notes"
							placeholder="Search notes"
							value={query}
							onChange={(event) => search(event.target.value)}
						/>
						{notes
							.filter((note) => `${note.title} ${note.text}`.toLowerCase().includes(query.toLowerCase()))
							.map((note) => (
								<button
									type="button"
									key={note.id}
									aria-current={note === active}
									onClick={() => open(note.id)}
								>
									{note.title}
								</button>
							))}
					</nav>
				)}
				<main>
					{sources.map((from) => snapshots[from]?.error && <ErrorLine key={from} text={snapshots[from]?.error} />)}
					{!loaded && !active && <p>Loading notes…</p>}
					{active && !graph && (
						<section>
							<h2>{active.title}</h2>
							<button type="button" disabled={!make} onClick={() => begin(`${active.id}|${active.title}`)}>
								＋ Branch
							</button>
						</section>
					)}
					{rows.map((row) => (
						<Document
							key={row.id}
							session={row.session}
							id={row.id}
							active={!graph && row.id === active?.id}
							update={update}
						/>
					))}
					{!active && loaded && (
						<div className={styles.start}>
							<h2>What are you thinking about?</h2>
							<p>Write one idea in your own words, or explore a question with Pi.</p>
							<button type="button" disabled={!make} onClick={() => begin("")}>
								＋ Create first note
							</button>
						</div>
					)}
					{active && graph && <Graph notes={notes} active={active.id} open={open} />}
					{active && !graph && (
						<footer>
							<div>
								Link a thought with <code>[[Note title]]</code>
							</div>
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
						</footer>
					)}
				</main>
				{chat && (
					<aside>
						<Chat key={chatSession} session={chatSession} title={active?.title ?? ""} />
					</aside>
				)}
			</div>
		</div>
	);
}
function focusTitle(input: HTMLInputElement | null) {
	input?.focus();
}
