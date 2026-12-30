import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { Annotation, type ChangeSpec, Compartment, EditorState, Transaction } from "@codemirror/state";
import { drawSelection, EditorView, keymap, placeholder } from "@codemirror/view";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import { type CollabText, ErrorLine, useErrorText, useTargetNames } from "@earendil-works/pi-roam/v1/web";
import { tags } from "@lezer/highlight";
import { type ReactNode, Suspense, useLayoutEffect, useRef, useState } from "react";
import { collaboratorCursors, setCollaboratorCursors } from "./collaborator-cursors.ts";
import { insertDictation } from "./dictation.ts";
import { liveMarkdown, setWikiTargets } from "./live-markdown.ts";
import { NoteDictation } from "./note-dictation.tsx";
import { type NoteSources, useSourceEditor } from "./source-editor.tsx";
import type { NoteTargets } from "./wiki-links.ts";

type OpenText = Extract<CollabText, { kind: "open" }>;
type SharedCursor = ReturnType<OpenText["session"]["cursors"]>[number];
const fromSession = Annotation.define<boolean>();
const writeGrant = new Compartment();

export function NoteBody({
	text,
	focusBody,
	resendSelection,
	renderHeader,
	targets,
	openNote,
	sources,
}: {
	text: OpenText;
	focusBody: boolean;
	resendSelection: () => void;
	renderHeader: (dictation: ReactNode) => ReactNode;
	targets: NoteTargets;
	openNote: (id: string) => void;
	sources: NoteSources;
}) {
	const { session, writable } = text;
	const host = useRef<HTMLDivElement>(null);
	const currentView = useRef<EditorView>(null);
	const {
		extensions: sourceExtensions,
		reveal: revealSource,
		interface: sourceActions,
	} = useSourceEditor(currentView, session, sources);
	const wikiLinks = useRef({ targets, openNote });
	useLayoutEffect(() => {
		if (wikiLinks.current.targets !== targets) currentView.current?.dispatch({ effects: setWikiTargets.of(targets) });
		wikiLinks.current = { targets, openNote };
	}, [targets, openNote]);
	const initialFocus = useRef(focusBody);
	const write = useRef(writable);
	const [refusal, refuse] = useState<{ error: unknown }>();
	const [agentSessions, setAgentSessions] = useState<readonly SessionId[]>([]);
	const agentNames = useTargetNames({ workspaces: agentSessions }).workspaces;
	const resolveName = useRef<(cursor: SharedCursor) => string>(cursorName);

	useLayoutEffect(() => {
		resolveName.current = (cursor) => {
			if (cursor.kind === "person") return cursor.name;
			const named = agentNames.get(cursor.session);
			return named?.present ? named.name : "Agent";
		};
		if (currentView.current) drawCursors(currentView.current, session.cursors(), resolveName.current);
	}, [agentNames, session]);

	useLayoutEffect(() => {
		write.current = writable;
		currentView.current?.dispatch({ effects: writeGrant.reconfigure(editable(writable)) });
	}, [writable]);

	useLayoutEffect(() => {
		const element = host.current;
		if (!element) return;
		const shadow = element.shadowRoot ?? mountEditorShadow(element);
		let mounted = true;
		let refusedEdit = false;
		let visiblePeople = new Set<number>();
		const view = new EditorView({
			parent: shadow,
			root: shadow,
			state: EditorState.create({
				doc: session.text.toString(),
				extensions: [
					EditorState.lineSeparator.of("\n"),
					writeGrant.of(editable(write.current)),
					EditorView.lineWrapping,
					EditorView.contentAttributes.of({ "aria-label": "Note body" }),
					history(),
					keymap.of([...defaultKeymap, ...historyKeymap]),
					liveMarkdown(wikiLinks.current.targets, (id) => wikiLinks.current.openNote(id)),
					syntaxHighlighting(markdownColors),
					collaboratorCursors,
					editorTheme,
					sourceExtensions(),
					EditorView.updateListener.of((update) => {
						for (const transaction of update.transactions) {
							if (!transaction.docChanged || transaction.annotation(fromSession)) continue;
							if (refusedEdit) {
								refusedEdit = false;
								refuse(undefined);
							}
							const correction = session.edit(transaction.changes);
							if (correction)
								queueMicrotask(() => {
									if (mounted) applyChanges(correction);
								});
						}
						if (update.docChanged || update.selectionSet || (update.focusChanged && update.view.hasFocus)) {
							const { anchor, head } = update.state.selection.main;
							session.select(anchor, head);
						}
					}),
				],
			}),
		});
		function applyChanges(changes: Parameters<OpenText["session"]["edit"]>[0]) {
			const replacements: ChangeSpec[] = [];
			changes.iterChanges((from, to, _insertFrom, _insertTo, insert) => {
				replacements.push({ from, to, insert: insert.toString() });
			});
			view.dispatch({
				changes: replacements,
				annotations: [fromSession.of(true), Transaction.addToHistory.of(false)],
			});
		}
		function refreshCursors() {
			const cursors = session.cursors();
			const people = new Set(cursors.flatMap((cursor) => (cursor.kind === "person" ? [cursor.client] : [])));
			const newcomer = [...people].some((client) => !visiblePeople.has(client));
			visiblePeople = people;
			if (newcomer) resendSelection();
			const sessions = [
				...new Set(cursors.flatMap((cursor) => (cursor.kind === "agent" ? [cursor.session] : []))),
			].sort();
			setAgentSessions((previous) =>
				previous.length === sessions.length && previous.every((id, index) => id === sessions[index])
					? previous
					: sessions,
			);
			drawCursors(view, cursors, resolveName.current);
		}
		currentView.current = view;
		if (!initialFocus.current) revealSource(view);
		session.listen({
			changes(changes) {
				applyChanges(changes);
				refreshCursors();
			},
			cursors: refreshCursors,
			refused(error) {
				refusedEdit = true;
				refuse({ error });
			},
		});
		refreshCursors();
		if (write.current && initialFocus.current) {
			view.dispatch({ selection: { anchor: view.state.doc.length }, scrollIntoView: true });
			view.focus();
		} else {
			session.select(0, 0);
		}
		return () => {
			mounted = false;
			currentView.current = null;
			session.listen(undefined);
			view.destroy();
		};
	}, [session, resendSelection, sourceExtensions, revealSource]);

	function insertTranscript(transcript: string) {
		const view = currentView.current;
		if (!view || view.state.readOnly) return;
		const edit = insertDictation(view.state, transcript);
		if (edit) view.dispatch(edit);
	}

	return (
		<>
			{renderHeader(writable ? <NoteDictation insertTranscript={insertTranscript} /> : null)}
			<div ref={host} data-text-editor="" />
			{sourceActions}
			<Suspense fallback={null}>{refusal && <EditRefusal error={refusal.error} />}</Suspense>
		</>
	);
}

function EditRefusal({ error }: { error: unknown }) {
	const errorText = useErrorText();
	return <ErrorLine text={errorText(error)} />;
}

const writableExtensions = [drawSelection(), placeholder("Start writing…")];

function editable(writable: boolean) {
	return [EditorState.readOnly.of(!writable), EditorView.editable.of(writable), writable ? writableExtensions : []];
}

function mountEditorShadow(host: HTMLDivElement) {
	const shadow = host.attachShadow({ mode: "open" });
	const sheet = new CSSStyleSheet();
	sheet.replaceSync(":host { display: block; flex: 1; min-height: 0; }");
	shadow.adoptedStyleSheets = [sheet];
	return shadow;
}

function cursorName(cursor: SharedCursor) {
	return cursor.kind === "person" ? cursor.name : "Agent";
}

function drawCursors(view: EditorView, cursors: SharedCursor[], nameOf: (cursor: SharedCursor) => string) {
	setCollaboratorCursors(
		view,
		cursors.map((cursor) => ({ ...cursor, name: nameOf(cursor) })),
	);
}

const markdownColors = HighlightStyle.define([
	{ tag: [tags.heading, tags.strong], fontWeight: "bold" },
	{ tag: tags.emphasis, fontStyle: "italic" },
	{ tag: tags.strikethrough, textDecoration: "line-through" },
	{ tag: tags.link, color: "var(--semantic-color-text-link)", textDecoration: "underline" },
	{ tag: tags.monospace, fontFamily: "var(--semantic-typography-code-primary-font-family)" },
	{ tag: tags.processingInstruction, color: "var(--semantic-color-text-secondary)" },
]);

const editorTheme = EditorView.theme({
	"&": {
		height: "100%",
		color: "var(--semantic-color-text-primary)",
		fontSize: "18px",
		lineHeight: "1.6",
	},
	"@media (max-width: 48rem)": { ".cm-content": { fontSize: "16px" } },
	"&.cm-focused": { outline: "none" },
	".cm-placeholder": { color: "var(--semantic-color-text-secondary)" },
	"&.cm-focused .cm-placeholder": { display: "none" },
	".cm-scroller": { overflow: "auto", fontFamily: "inherit" },
	".cm-content": { minHeight: "100%" },
	".cm-line": { paddingInline: "0" },
	".cm-cursorLayer .cm-cursor": { borderLeft: "2px solid currentColor", marginLeft: "0" },
	".cm-selectionBackground, &.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground": {
		backgroundColor: "color-mix(in srgb, currentColor 20%, transparent)",
	},
	"@media (prefers-reduced-motion: reduce)": {
		".cm-cursorLayer": { animationName: "none !important" },
	},
});
