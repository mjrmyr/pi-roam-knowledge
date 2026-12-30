import { syntaxTree } from "@codemirror/language";
import { EditorState, type Line, type Range, StateEffect, StateField } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, ViewPlugin, type ViewUpdate, WidgetType } from "@codemirror/view";

import { isSourceMarker } from "./source-links.ts";
import {
	deletedNoteLabel,
	linksToDeletedNote,
	type NoteTargets,
	noteMarkdown,
	noteTargets,
	resolveWikiLink,
	stabilizeWikiLinks,
	wikiTarget,
} from "./wiki-links.ts";

class MarkdownSymbol extends WidgetType {
	readonly symbol: string;
	readonly className: string;

	constructor(symbol: string, className = "") {
		super();
		this.symbol = symbol;
		this.className = className;
	}

	toDOM(view: EditorView) {
		const span = view.dom.ownerDocument.createElement("span");
		span.textContent = this.symbol;
		span.className = this.className;
		return span;
	}
}

class WikiLinkLabel extends WidgetType {
	readonly id: string;
	readonly title: string;
	readonly openNote: (id: string) => void;

	constructor(id: string, title: string, openNote: (id: string) => void) {
		super();
		this.id = id;
		this.title = title;
		this.openNote = openNote;
	}

	eq(label: WikiLinkLabel) {
		return label.id === this.id && label.title === this.title;
	}

	toDOM(view: EditorView) {
		const link = view.dom.ownerDocument.createElement("button");
		link.type = "button";
		link.className = "cm-wiki-link";
		link.textContent = this.title;
		link.addEventListener("click", () => this.openNote(this.id));
		return link;
	}
}

export const setWikiTargets = StateEffect.define<NoteTargets>();
const wikiTargets = StateField.define<NoteTargets>({
	create: () => noteTargets([]),
	update: (targets, transaction) => {
		for (const effect of transaction.effects) if (effect.is(setWikiTargets)) return effect.value;
		return targets;
	},
});

const hidden = Decoration.replace({});
const deletedNote = Decoration.replace({ widget: new MarkdownSymbol(deletedNoteLabel, "cm-deleted-note") });
const headingSizes = ["1.5em", "1.35em", "1.22em", "1.13em", "1.06em", "1em"];
const headingClasses = headingSizes.map((_, index) => `pi-markdown-heading-${index + 1}`);
const headingLines = headingClasses.map((className) => Decoration.line({ class: className }));
const bullet = Decoration.replace({ widget: new MarkdownSymbol("•") });
const unchecked = Decoration.replace({ widget: new MarkdownSymbol("☐") });
const checked = Decoration.replace({ widget: new MarkdownSymbol("☑") });

function preview(view: EditorView, openNote: (id: string) => void) {
	const { doc, selection } = view.state;
	const decorations: Range<Decoration>[] = [];
	const atomic: Range<Decoration>[] = [];
	const targets = view.state.field(wikiTargets);
	function onEditingLine(line: Line) {
		return view.hasFocus && selection.ranges.some((range) => range.from <= line.to && range.to >= line.from);
	}
	const { from, to } = view.viewport;
	syntaxTree(view.state).iterate({
		from,
		to,
		enter(node) {
			const line = doc.lineAt(node.from);
			const headingLevel = /^(?:ATX|Setext)Heading([1-6])$/.exec(node.name);
			const headingLine = headingLevel && headingLines[Number(headingLevel[1]) - 1];
			if (headingLine) decorations.push(headingLine.range(line.from));
			if (node.name === "WikiLink") {
				const target = wikiTarget(doc.sliceString(node.from, node.to));
				const note = resolveWikiLink(target, targets);
				if (!note && linksToDeletedNote(target, targets)) {
					const marker = deletedNote.range(node.from, node.to);
					atomic.push(marker);
					decorations.push(marker);
				}
				if (note) {
					const label = Decoration.replace({ widget: new WikiLinkLabel(note.id, note.title, openNote) });
					const replaced = label.range(node.from, node.to);
					atomic.push(replaced);
					decorations.push(replaced);
				}
				return false;
			}
			if (node.to > line.to || onEditingLine(line)) return;
			switch (node.name) {
				case "HeaderMark":
					if (node.node.parent?.name.startsWith("ATXHeading")) {
						const spaces = /^\s*/.exec(doc.sliceString(node.to, line.to))?.[0].length ?? 0;
						decorations.push(hidden.range(node.from, node.to + spaces));
					}
					break;
				case "EmphasisMark":
				case "StrikethroughMark":
				case "CodeMark":
					if (node.node.parent?.name !== "FencedCode") decorations.push(hidden.range(node.from, node.to));
					break;
				case "Link": {
					if (isSourceMarker(doc.sliceString(node.from, node.to))) return false;
					const marks = node.node.getChildren("LinkMark");
					if (marks.length === 4) {
						decorations.push(hidden.range(marks[0].from, marks[0].to), hidden.range(marks[1].from, node.to));
						return false;
					}
					break;
				}
				case "ListMark":
					if (node.node.parent?.parent?.name === "BulletList") decorations.push(bullet.range(node.from, node.to));
					break;
				case "TaskMarker":
					decorations.push(
						(doc.sliceString(node.from, node.to) === "[ ]" ? unchecked : checked).range(node.from, node.to),
					);
					break;
			}
		},
	});
	return { decorations: Decoration.set(decorations, true), atomic: Decoration.set(atomic, true) };
}

export function liveMarkdown(targets: NoteTargets, openNote: (id: string) => void) {
	const markdownPreview = ViewPlugin.fromClass(
		class {
			preview: { decorations: DecorationSet; atomic: DecorationSet };

			constructor(view: EditorView) {
				this.preview = preview(view, openNote);
			}

			update(update: ViewUpdate) {
				if (
					update.startState.field(wikiTargets) !== update.state.field(wikiTargets) ||
					update.docChanged ||
					update.selectionSet ||
					update.focusChanged ||
					update.viewportChanged ||
					syntaxTree(update.startState) !== syntaxTree(update.state)
				) {
					this.preview = preview(update.view, openNote);
				}
			}
		},
		{ decorations: (plugin) => plugin.preview.decorations },
	);
	return [
		noteMarkdown,
		EditorState.transactionFilter.of((transaction) => {
			if (!transaction.docChanged || !transaction.isUserEvent("input")) return transaction;
			const edited: { from: number; to: number }[] = [];
			const doc = transaction.newDoc;
			transaction.changes.iterChangedRanges((_oldFrom, _oldTo, from, to) => {
				if (doc.sliceString(doc.lineAt(from).from, doc.lineAt(to).to).includes("[[")) edited.push({ from, to });
			});
			if (edited.length === 0) return transaction;
			const targets = transaction.startState.field(wikiTargets);
			const changes = stabilizeWikiLinks(doc.toString(), targets, (link) =>
				edited.some(({ from, to }) => link.from < to && from < link.to),
			);
			return changes.length ? [transaction, { changes, sequential: true }] : transaction;
		}),
		wikiTargets.init(() => targets),
		markdownPreview,
		EditorView.atomicRanges.of((view) => view.plugin(markdownPreview)?.preview.atomic ?? Decoration.none),
		EditorView.theme({
			".cm-deleted-note": {
				color: "var(--semantic-color-text-secondary)",
				fontSize: "0.95em",
				whiteSpace: "nowrap",
			},
			".cm-wiki-link": {
				background: "none",
				border: "none",
				padding: "0",
				font: "inherit",
				color: "var(--semantic-color-text-primary)",
				textDecoration: "underline",
				textUnderlineOffset: "0.15em",
				cursor: "pointer",
			},
			".cm-content": { caretColor: "var(--semantic-color-text-primary)", cursor: "text" },
			...Object.fromEntries(
				headingClasses.map((className, index) => [
					`.cm-line.${className}`,
					{ fontSize: headingSizes[index], fontWeight: "bold" },
				]),
			),
		}),
	];
}
