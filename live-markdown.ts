import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { syntaxTree } from "@codemirror/language";
import type { Line, Range } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, ViewPlugin, type ViewUpdate, WidgetType } from "@codemirror/view";

class MarkdownSymbol extends WidgetType {
	readonly symbol: string;

	constructor(symbol: string) {
		super();
		this.symbol = symbol;
	}

	toDOM(view: EditorView) {
		const span = view.dom.ownerDocument.createElement("span");
		span.textContent = this.symbol;
		return span;
	}
}

const hidden = Decoration.replace({});
const heading = Decoration.line({ class: "pi-markdown-heading" });
const headingLarge = Decoration.line({ class: "pi-markdown-heading pi-markdown-heading-large" });
const bullet = Decoration.replace({ widget: new MarkdownSymbol("•") });
const unchecked = Decoration.replace({ widget: new MarkdownSymbol("☐") });
const checked = Decoration.replace({ widget: new MarkdownSymbol("☑") });

function preview(view: EditorView): DecorationSet {
	const { doc, selection } = view.state;
	const decorations: Range<Decoration>[] = [];
	function onEditingLine(line: Line) {
		return view.hasFocus && selection.ranges.some((range) => range.from <= line.to && range.to >= line.from);
	}
	const { from, to } = view.viewport;
	syntaxTree(view.state).iterate({
		from,
		to,
		enter(node) {
			const line = doc.lineAt(node.from);
			if (/^(ATX|Setext)Heading[1-6]$/.test(node.name) && !onEditingLine(line)) {
				const style = /Heading[12]$/.test(node.name) ? headingLarge : heading;
				decorations.push(style.range(line.from));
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
	return Decoration.set(decorations, true);
}

export const liveMarkdown = [
	markdown({ base: markdownLanguage }),
	ViewPlugin.fromClass(
		class {
			decorations: DecorationSet;

			constructor(view: EditorView) {
				this.decorations = preview(view);
			}

			update(update: ViewUpdate) {
				if (
					update.docChanged ||
					update.selectionSet ||
					update.focusChanged ||
					update.viewportChanged ||
					syntaxTree(update.startState) !== syntaxTree(update.state)
				) {
					this.decorations = preview(update.view);
				}
			}
		},
		{ decorations: (plugin) => plugin.decorations },
	),
	EditorView.theme({
		".cm-content": { caretColor: "var(--semantic-color-text-primary)", cursor: "text" },
		".cm-line.pi-markdown-heading": { fontSize: "1.1em", fontWeight: "bold" },
		".cm-line.pi-markdown-heading-large": { fontSize: "1.25em" },
	}),
];
