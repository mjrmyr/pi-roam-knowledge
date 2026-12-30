import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import {
	Annotation,
	type ChangeSpec,
	Compartment,
	EditorState,
	StateEffect,
	StateField,
	Transaction,
} from "@codemirror/state";
import { Decoration, type DecorationSet, drawSelection, EditorView, keymap, WidgetType } from "@codemirror/view";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import { type CollabText, ErrorLine, useErrorText, useTargetNames } from "@earendil-works/pi-roam/v1/web";
import { tags } from "@lezer/highlight";
import { Suspense, useLayoutEffect, useRef, useState } from "react";
import { liveMarkdown } from "./live-markdown.ts";

type OpenText = Extract<CollabText, { kind: "open" }>;
type SharedCursor = ReturnType<OpenText["session"]["cursors"]>[number];
type NamedCursor = { name: string; client: number; anchor: number; head: number };
const fromSession = Annotation.define<boolean>();
const writeGrant = new Compartment();
const showCursors = StateEffect.define<readonly NamedCursor[]>();

export function NoteBody({ text, focusBody }: { text: OpenText; focusBody: boolean }) {
	const { session, writable } = text;
	const host = useRef<HTMLDivElement>(null);
	const currentView = useRef<EditorView>(null);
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
					liveMarkdown,
					syntaxHighlighting(markdownColors),
					cursorDecorations,
					editorTheme,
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
		}
		return () => {
			mounted = false;
			currentView.current = null;
			session.listen(undefined);
			view.destroy();
		};
	}, [session]);

	return (
		<>
			<div ref={host} data-text-editor="" />
			<Suspense fallback={null}>{refusal && <EditRefusal error={refusal.error} />}</Suspense>
		</>
	);
}

function EditRefusal({ error }: { error: unknown }) {
	const errorText = useErrorText();
	return <ErrorLine text={errorText(error)} />;
}

function editable(writable: boolean) {
	return [EditorState.readOnly.of(!writable), EditorView.editable.of(writable), writable ? drawSelection() : []];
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
	view.dispatch({ effects: showCursors.of(cursors.map((cursor) => ({ ...cursor, name: nameOf(cursor) }))) });
}

const cursorColors = Array.from({ length: 6 }, (_, index) => `var(--semantic-color-text-message-sender-${index + 1})`);
const cursorDecorations = StateField.define<DecorationSet>({
	create: () => Decoration.none,
	update(previous, transaction) {
		for (const effect of transaction.effects) {
			if (!effect.is(showCursors)) continue;
			return Decoration.set(
				effect.value.flatMap(({ client, name, anchor, head }) => {
					const color = client % cursorColors.length;
					const caret = Decoration.widget({ widget: new SharedCaret(name, color), side: 1 }).range(head);
					if (anchor === head) return [caret];
					const highlight = Decoration.mark({ class: `cursor-color-${color} collaborator-selection` });
					return [caret, highlight.range(Math.min(anchor, head), Math.max(anchor, head))];
				}),
				true,
			);
		}
		return previous.map(transaction.changes);
	},
	provide: (field) => EditorView.decorations.from(field),
});

class SharedCaret extends WidgetType {
	readonly name: string;
	readonly color: number;

	constructor(name: string, color: number) {
		super();
		this.name = name;
		this.color = color;
	}

	eq(other: SharedCaret) {
		return this.name === other.name && this.color === other.color;
	}

	toDOM(view: EditorView) {
		const caret = view.dom.ownerDocument.createElement("span");
		caret.className = `cursor-color-${this.color} collaborator-caret`;
		caret.dataset.textCaret = this.name;
		const label = view.dom.ownerDocument.createElement("span");
		label.textContent = this.name;
		caret.append(label);
		return caret;
	}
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
		lineHeight: "1.5",
	},
	"@media (max-width: 48rem)": { ".cm-content": { fontSize: "16px" } },
	"&.cm-focused": { outline: "none" },
	".cm-scroller": { overflow: "auto", fontFamily: "inherit" },
	".cm-content": { minHeight: "100%" },
	".cm-line": { paddingInline: "0" },
	".cm-cursorLayer .cm-cursor": { borderLeft: "2px solid currentColor", marginLeft: "-1px" },
	".cm-selectionBackground, &.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground": {
		backgroundColor: "color-mix(in srgb, currentColor 20%, transparent)",
	},
	"@media (prefers-reduced-motion: reduce)": {
		".cm-cursorLayer": { animationName: "none !important" },
	},
	".collaborator-selection": { backgroundColor: "color-mix(in srgb, var(--cursor-color) 20%, transparent)" },
	".collaborator-caret": {
		position: "relative",
		borderLeft: "2px solid var(--cursor-color)",
		marginLeft: "-1px",
		marginRight: "-1px",
	},
	".collaborator-caret > span": {
		position: "absolute",
		insetBlockEnd: "100%",
		insetInlineStart: "0",
		paddingInline: "4px",
		backgroundColor: "var(--cursor-color)",
		color: "var(--semantic-color-background-canvas)",
		whiteSpace: "nowrap",
		pointerEvents: "none",
	},
	...Object.fromEntries(cursorColors.map((color, index) => [`.cursor-color-${index}`, { "--cursor-color": color }])),
});
