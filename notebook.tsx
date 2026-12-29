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

export function Notebook({ session, close }: { session: SessionId; close: () => void }) {
	const listing = useThings(session, documents);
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
	const rows = listing.kind === "ready" ? listing.rows : [];
	const notes = indexNotes(rows.map((row) => ({ id: row.thing, title: row.name, text: texts[row.thing] ?? "" })));
	const active = notes.find((note) => note.id === selected) ?? notes[0];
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
			<div className={styles.body} data-pane={rail ? "notes" : chat ? "chat" : "editor"}>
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
							<button type="button" onClick={close}>
								Notebooks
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
									placeholder="One idea…"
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
					{listing.kind === "failed" && <ErrorLine text={listing.error} />}
					{active && !graph && (
						<section>
							<h2>{active.title}</h2>
							<button type="button" disabled={!make} onClick={() => begin(`${active.id}|${active.title}`)}>
								＋ Branch
							</button>
						</section>
					)}
					{rows.map((row) => {
						const id = idOf(DocumentKind, row);
						return (
							id && (
								<Document
									key={row.thing}
									session={session}
									id={id}
									active={!graph && row.thing === active?.id}
									update={update}
								/>
							)
						);
					})}
					{!active && listing.kind === "ready" && (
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
						<Chat session={session} title={active?.title ?? ""} />
					</aside>
				)}
			</div>
		</div>
	);
}
function focusTitle(input: HTMLInputElement | null) {
	input?.focus();
}
