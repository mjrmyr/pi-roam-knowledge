import { noteMarkdown } from "./wiki-links.ts";

type Span = { from: number; to: number };
export type SourceLink = { id: string; source: string; start: Span; end: Span };

const uuid = "[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}";
const startMarker = new RegExp(`^\\[\\]\\(<knowledge-source:(${uuid})/(${uuid})>\\)$`);
const endMarker = new RegExp(`^\\[\\]\\(<knowledge-source-end:(${uuid})>\\)$`);

export function isSourceMarker(markdown: string) {
	return startMarker.test(markdown) || endMarker.test(markdown);
}

export function sourceLinks(markdown: string) {
	return sourceMarkup(markdown).links;
}

export function sourceMarkup(markdown: string) {
	if (!markdown.includes("[](<knowledge-source")) return { links: [], markers: [] };
	const markers: Span[] = [];
	const links: SourceLink[] = [];
	const repeated = new Set<string>();
	const seen = new Set<string>();
	const starts = new Map<string, { source: string; start: Span }>();
	noteMarkdown.language.parser.parse(markdown).iterate({
		enter({ name, from, to }) {
			if (name !== "Link") return;
			const marker = markdown.slice(from, to);
			const start = startMarker.exec(marker);
			if (start) {
				markers.push({ from, to });
				if (seen.has(start[2])) repeated.add(start[2]);
				seen.add(start[2]);
				starts.set(start[2], { source: start[1], start: { from, to } });
			}
			const end = endMarker.exec(marker);
			if (!end) return;
			markers.push({ from, to });
			const pending = starts.get(end[1]);
			if (pending) {
				starts.delete(end[1]);
				if (markdown.slice(pending.start.to, from).replaceAll(sourceMarkers, "").trim())
					links.push({ id: end[1], ...pending, end: { from, to } });
			}
		},
	});
	return {
		links: links
			.filter((link) => !repeated.has(link.id))
			.sort((first, second) => first.start.from - second.start.from),
		markers,
	};
}

export function insertSourceLink(markdown: string, range: Span, source: string, id: string) {
	const changes = [
		{ from: range.from, insert: `[](<knowledge-source:${source}/${id}>)` },
		{ from: range.to, insert: `[](<knowledge-source-end:${id}>)` },
	];
	const marked =
		markdown.slice(0, range.from) +
		changes[0].insert +
		markdown.slice(range.from, range.to) +
		changes[1].insert +
		markdown.slice(range.to);
	const links = sourceLinks(marked);
	return links.some((link) => link.id === id) &&
		sourceLinks(markdown).every((before) => links.some((link) => link.id === before.id))
		? changes
		: undefined;
}

const sourceMarkers = new RegExp(
	`\\[\\]\\(<knowledge-source:(?:${uuid})/(?:${uuid})>\\)|\\[\\]\\(<knowledge-source-end:(?:${uuid})>\\)`,
	"g",
);

export function linkContext(markdown: string, link: SourceLink) {
	const before = markdown.slice(0, link.start.from);
	const after = markdown.slice(link.end.to);
	const paragraphBreak = before.lastIndexOf("\n\n");
	const paragraphBefore = paragraphBreak < 0 ? before : before.slice(paragraphBreak + 2);
	const paragraphAfter = after.split("\n\n", 1)[0];
	return {
		before: paragraphBefore.replaceAll(sourceMarkers, ""),
		linked: markdown.slice(link.start.to, link.end.from).replaceAll(sourceMarkers, ""),
		after: paragraphAfter.replaceAll(sourceMarkers, ""),
	};
}
