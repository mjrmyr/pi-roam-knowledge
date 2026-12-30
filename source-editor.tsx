import { isolateHistory } from "@codemirror/commands";
import { type EditorState, StateEffect, StateField } from "@codemirror/state";
import { Decoration, EditorView, ViewPlugin, WidgetType } from "@codemirror/view";
import { Button } from "@earendil-works/elanor-react";
import type { TextAnchor } from "@earendil-works/pi-roam/v1";
import { type CollabText, LinkIcon, useSheet } from "@earendil-works/pi-roam/v1/web";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { NewSource, Source } from "./source-contract.ts";
import { insertSourceLink, sourceMarkup } from "./source-links.ts";
import { SourcePicker } from "./source-picker.tsx";
import styles from "./sources.module.css";

export type NoteSources = {
	sources: readonly Source[];
	create: ((source: NewSource) => Promise<string>) | undefined;
	open: (id: string) => void;
	reveal: { link: string } | undefined;
};
type TextSession = Extract<CollabText, { kind: "open" }>["session"];
const setSources = StateEffect.define<readonly Source[]>();
const revealLink = StateEffect.define<string>();
const sourcesState = StateField.define<readonly Source[]>({
	create: () => [],
	update: (sources, transaction) => transaction.effects.find((effect) => effect.is(setSources))?.value ?? sources,
});
const shownLink = StateField.define<string | undefined>({
	create: () => undefined,
	update: (link, transaction) =>
		transaction.effects.find((effect) => effect.is(revealLink))?.value ?? (transaction.selection ? undefined : link),
});
const hideMarker = Decoration.replace({});
const sourceHighlight = Decoration.mark({ class: "cm-source-passage" });

class SourceLabel extends WidgetType {
	readonly source: Source;
	readonly open: (id: string) => void;
	constructor(source: Source, open: (id: string) => void) {
		super();
		this.source = source;
		this.open = open;
	}
	eq(label: SourceLabel) {
		return this.source.id === label.source.id && this.source.title === label.source.title;
	}
	toDOM(view: EditorView) {
		const label = view.dom.ownerDocument.createElement("button");
		label.type = "button";
		label.className = "cm-source-label";
		label.textContent = this.source.title;
		label.addEventListener("click", () => this.open(this.source.id));
		return label;
	}
}

function sourceDecorations(open: (id: string) => void) {
	function decorate(state: EditorState) {
		const { links, markers } = sourceMarkup(state.doc.toString());
		const sources = state.field(sourcesState);
		const labels = new Map(links.map((link) => [link.end.from, sources.find(({ id }) => id === link.source)]));
		const hidden = markers.map(({ from, to }) => {
			const source = labels.get(from);
			return source
				? Decoration.replace({ widget: new SourceLabel(source, open) }).range(from, to)
				: hideMarker.range(from, to);
		});
		const shown = links.find((link) => link.id === state.field(shownLink));
		return {
			decorations: Decoration.set(
				shown ? [...hidden, sourceHighlight.range(shown.start.to, shown.end.from)] : hidden,
				true,
			),
			atomic: Decoration.set(hidden, true),
		};
	}
	const preview = ViewPlugin.fromClass(
		class {
			decorations;
			constructor(view: EditorView) {
				this.decorations = decorate(view.state);
			}
			update(update: import("@codemirror/view").ViewUpdate) {
				if (
					update.docChanged ||
					update.startState.field(sourcesState) !== update.state.field(sourcesState) ||
					update.startState.field(shownLink) !== update.state.field(shownLink)
				) {
					this.decorations = decorate(update.state);
				}
			}
		},
		{ decorations: (plugin) => plugin.decorations.decorations },
	);
	return [
		sourcesState,
		shownLink,
		preview,
		EditorView.atomicRanges.of((view) => view.plugin(preview)?.decorations.atomic ?? Decoration.none),
		EditorView.theme({
			".cm-source-passage": { backgroundColor: "color-mix(in srgb, currentColor 16%, transparent)" },
			".cm-source-label": {
				marginInline: "0.4em",
				padding: "0",
				border: "0",
				background: "transparent",
				color: "var(--semantic-color-text-secondary)",
				fontFamily: "inherit",
				fontSize: "0.7em",
				textDecoration: "underline",
				textUnderlineOffset: "0.15em",
				cursor: "pointer",
			},
		}),
	];
}

export function useSourceEditor(viewRef: { current: EditorView | null }, session: TextSession, sources: NoteSources) {
	const current = useRef(sources);
	current.current = sources;
	const sheet = useSheet();
	const trigger = useRef<HTMLButtonElement>(null);
	const [position, setPosition] = useState<{ left: number; top: number }>();
	const [selection, setSelection] = useState<{ anchor: TextAnchor; text: string }>();
	const open = sheet.isOpen("link-source");

	const measure = useCallback((view: EditorView) => {
		view.requestMeasure({
			key: setPosition,
			read(view) {
				const range = view.state.selection.main;
				if (view.state.readOnly || range.empty || !view.state.sliceDoc(range.from, range.to).trim())
					return undefined;
				const point = view.coordsAtPos(range.from, 1);
				if (!point) return undefined;
				const viewport = view.scrollDOM.getBoundingClientRect();
				if (point.top < Math.max(viewport.top, 0) || point.top > Math.min(viewport.bottom, window.innerHeight))
					return undefined;
				return { left: Math.max(8, Math.min(point.left, window.innerWidth - 125)), top: point.top - 4 };
			},
			write(next) {
				setPosition((previous) => (previous?.left === next?.left && previous?.top === next?.top ? previous : next));
			},
		});
	}, []);

	const extensions = useCallback(() => {
		return [
			sourceDecorations((id) => current.current.open(id)),
			sourcesState.init(() => current.current.sources),
			EditorView.updateListener.of((update) => {
				if (
					update.selectionSet ||
					update.docChanged ||
					update.viewportChanged ||
					update.geometryChanged ||
					update.startState.readOnly !== update.state.readOnly
				)
					measure(update.view);
			}),
		];
	}, [measure]);

	useLayoutEffect(() => {
		const view = viewRef.current;
		if (view && view.state.field(sourcesState) !== sources.sources)
			view.dispatch({ effects: setSources.of(sources.sources) });
	}, [sources.sources, viewRef]);
	const reveal = useCallback((view: EditorView) => {
		const link = sourceMarkup(view.state.doc.toString()).links.find(({ id }) => id === current.current.reveal?.link);
		if (link)
			view.dispatch({
				effects: [revealLink.of(link.id), EditorView.scrollIntoView(link.start.to, { y: "center" })],
			});
	}, []);
	useLayoutEffect(() => {
		const view = viewRef.current;
		if (view && sources.reveal) reveal(view);
	}, [sources.reveal, viewRef, reveal]);
	useLayoutEffect(() => {
		function moved() {
			if (viewRef.current) measure(viewRef.current);
		}
		window.addEventListener("scroll", moved, true);
		window.addEventListener("resize", moved);
		return () => {
			window.removeEventListener("scroll", moved, true);
			window.removeEventListener("resize", moved);
		};
	}, [viewRef, measure]);

	function openPicker() {
		const view = viewRef.current;
		if (!view || view.state.readOnly) return;
		const { from, to } = view.state.selection.main;
		const text = view.state.sliceDoc(from, to);
		if (!text.trim()) return;
		setSelection({ anchor: session.anchor(from, to), text });
		sheet.open("link-source");
	}

	async function insert(source: string) {
		const view = viewRef.current;
		if (!view || view.state.readOnly || !selection) throw new Error("This note is no longer editable.");
		const range = session.rangeOf(selection.anchor);
		if (range.kind !== "range" || view.state.sliceDoc(range.from, range.to) !== selection.text) {
			throw new Error("The selection changed. Close this picker and select the text again.");
		}
		const id = crypto.randomUUID();
		const changes = insertSourceLink(view.state.doc.toString(), range, source, id);
		if (!changes)
			throw new Error(
				"That selection crosses Markdown formatting. Select a sentence or paragraph without cutting through its formatting.",
			);
		view.dispatch({
			changes,
			selection: { anchor: range.to + changes[0].insert.length + changes[1].insert.length },
			effects: revealLink.of(id),
			annotations: isolateHistory.of("full"),
			userEvent: "source.link",
		});
		await session.flush();
	}

	return {
		extensions,
		reveal,
		interface: (
			<>
				{position &&
					createPortal(
						<Button
							ref={trigger}
							className={styles.floating}
							iconStart={<LinkIcon />}
							aria-expanded={open}
							style={{ left: position.left, top: position.top, transform: "translateY(-100%)" }}
							hierarchy="tertiary"
							density="compact"
							onMouseDown={(event) => event.preventDefault()}
							onClick={openPicker}
						>
							Link source
						</Button>,
						document.body,
					)}
				{open && selection && (
					<SourcePicker
						anchor={trigger}
						selection={selection.text}
						sources={sources.sources}
						createSource={sources.create}
						linkSource={insert}
						onClose={sheet.close}
					/>
				)}
			</>
		),
	};
}
