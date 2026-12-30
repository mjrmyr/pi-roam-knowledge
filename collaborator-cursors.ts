import { StateEffect, StateField } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, ViewPlugin, WidgetType } from "@codemirror/view";

type NamedCursor = { name: string; client: number; anchor: number; head: number };
const showCursors = StateEffect.define<readonly NamedCursor[]>();

export function setCollaboratorCursors(view: EditorView, cursors: readonly NamedCursor[]) {
	view.dispatch({ effects: showCursors.of(cursors) });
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

function measureCaretLabels(view: EditorView) {
	const carets = view.contentDOM.querySelectorAll<HTMLElement>("[data-text-caret]");
	if (!carets.length) return [];
	const scrollport = view.scrollDOM.getBoundingClientRect();
	const width = view.scrollDOM.clientWidth;
	const bottom = scrollport.top + view.scrollDOM.clientHeight;
	return Array.from(carets, (caret) => {
		const label = caret.firstElementChild as HTMLElement;
		const anchor = caret.getBoundingClientRect();
		const labelWidth = Math.min(label.scrollWidth, width);
		const labelHeight = label.offsetHeight;
		const left = Math.max(scrollport.left, Math.min(anchor.right, scrollport.left + width - labelWidth));
		const above = anchor.top - labelHeight;
		const preferredTop = above >= scrollport.top ? above : anchor.bottom;
		const top = Math.max(scrollport.top, Math.min(preferredTop, bottom - labelHeight));
		const visible = anchor.bottom > scrollport.top && anchor.top < bottom;
		return { label, width, left: left - anchor.right, top: top - anchor.top, visible };
	});
}

function positionCaretLabels(view: EditorView) {
	view.requestMeasure({
		key: measureCaretLabels,
		read: measureCaretLabels,
		write(positions) {
			for (const { label, width, left, top, visible } of positions) {
				label.style.maxWidth = `${width}px`;
				label.style.left = `${left}px`;
				label.style.top = `${top}px`;
				label.style.visibility = visible ? "visible" : "hidden";
			}
		},
	});
}

const keepLabelsInView = ViewPlugin.define(
	() => ({
		update(update) {
			positionCaretLabels(update.view);
		},
	}),
	{
		eventObservers: {
			scroll(_event, view) {
				positionCaretLabels(view);
			},
		},
	},
);

const cursorTheme = EditorView.theme({
	".collaborator-selection": { backgroundColor: "color-mix(in srgb, var(--cursor-color) 20%, transparent)" },
	".collaborator-caret": {
		position: "relative",
		borderLeft: "2px solid var(--cursor-color)",
		marginLeft: "-1px",
		marginRight: "-1px",
	},
	".collaborator-caret > span": {
		position: "absolute",
		visibility: "hidden",
		boxSizing: "border-box",
		fontSize: "0.8125rem",
		lineHeight: "1.4",
		borderRadius: "3px",
		paddingInline: "4px",
		backgroundColor: "var(--cursor-color)",
		color: "var(--semantic-color-background-canvas)",
		whiteSpace: "nowrap",
		overflow: "hidden",
		textOverflow: "ellipsis",
		pointerEvents: "none",
	},
	...Object.fromEntries(cursorColors.map((color, index) => [`.cursor-color-${index}`, { "--cursor-color": color }])),
});

export const collaboratorCursors = [cursorDecorations, keepLabelsInView, cursorTheme];
