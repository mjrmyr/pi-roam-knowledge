import { markdown, markdownLanguage } from "@codemirror/lang-markdown";

type NoteTitle = { id: string; title: string };
export type NoteTargets = {
	byId: ReadonlyMap<string, NoteTitle>;
	byTitle: ReadonlyMap<string, NoteTitle | null>;
};

export function titleKey(title: string): string {
	return title.trim().toLowerCase();
}

export function noteTargets(notes: readonly NoteTitle[]): NoteTargets {
	const byId = new Map<string, NoteTitle>();
	const byTitle = new Map<string, NoteTitle | null>();
	for (const { id, title } of notes) {
		const entry = { id, title };
		byId.set(id, entry);
		const key = titleKey(title);
		byTitle.set(key, byTitle.has(key) ? null : entry);
	}
	return { byId, byTitle };
}

export function wikiTarget(markup: string): string {
	return markup.slice(2, -2).split("|", 1)[0]?.trim() ?? "";
}

export function resolveWikiLink(target: string, notes: NoteTargets): NoteTitle | undefined {
	return notes.byId.get(target) ?? notes.byTitle.get(titleKey(target)) ?? undefined;
}

export const deletedNoteLabel = "[Deleted note]";
export const deletedNoteMarkdown = String.raw`\[Deleted note\]`;

export const noteMarkdown = markdown({
	base: markdownLanguage,
	extensions: {
		defineNodes: ["WikiLink", "DeletedNote"],
		parseInline: [
			{
				name: "DeletedNote",
				before: "Escape",
				parse(context, next, start) {
					if (next !== 92) return -1;
					const end = start + deletedNoteMarkdown.length;
					if (context.slice(start, end) !== deletedNoteMarkdown) return -1;
					return context.addElement(context.elt("DeletedNote", start, end));
				},
			},
			{
				name: "WikiLink",
				before: "Link",
				parse(context, next, start) {
					if (next !== 91 || context.char(start + 1) !== 91) return -1;
					const match = /^\[\[([^[\]\n]+)\]\]/.exec(context.slice(start, context.end));
					if (!match) return -1;
					return context.addElement(context.elt("WikiLink", start, start + match[0].length));
				},
			},
		],
	},
});

type WikiLink = { from: number; to: number; target: string };

export function wikiLinks(text: string): WikiLink[] {
	if (!text.includes("[[")) return [];
	const links: WikiLink[] = [];
	noteMarkdown.language.parser.parse(text).iterate({
		enter(node) {
			if (node.name === "WikiLink") {
				links.push({ from: node.from, to: node.to, target: wikiTarget(text.slice(node.from, node.to)) });
			}
		},
	});
	return links;
}

export function stabilizeWikiLinks(text: string, targets: NoteTargets, include: (link: WikiLink) => boolean) {
	return wikiLinks(text).flatMap((link) => {
		const { from, to, target } = link;
		if (targets.byId.has(target)) return [];
		const resolved = resolveWikiLink(target, targets);
		if (!resolved || !include(link)) return [];
		const separator = text.indexOf("|", from + 2);
		const endOfTarget = separator >= 0 && separator < to ? separator : to - 2;
		return [{ from: from + 2, to: endOfTarget, insert: resolved.id }];
	});
}
