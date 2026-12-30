import assert from "node:assert/strict";
import { test } from "node:test";
import { insertSourceLink, linkContext, sourceLinks, sourceMarkup } from "../source-links.ts";
import { wikiLinks } from "../wiki-links.ts";

const source = "c2fb6168-6912-4c45-8f83-b4bc9bfab91e";
const first = "214126e8-6595-4ebe-9db6-9ef7d63fbbbb";
const second = "9f148de1-239e-40bd-92ba-4d106aeea6a7";

function link(markdown: string, from: number, to: number, id = first) {
	const changes = insertSourceLink(markdown, { from, to }, source, id);
	assert.ok(changes);
	return changes
		.toReversed()
		.reduce((text, change) => text.slice(0, change.from) + change.insert + text.slice(change.from), markdown);
}

test("recovers the exact selected occurrence and its paragraph after edits before it", () => {
	const markdown = "Another paragraph.\n\nSame words. Same words. After.";
	const start = markdown.lastIndexOf("Same words.");
	const written = link(markdown, start, start + "Same words.".length);
	const updated = `Preface.\n\n${written}`;
	const [reference] = sourceLinks(updated);
	assert.equal(reference.source, source);
	assert.equal(reference.id, first);
	assert.deepEqual(linkContext(updated, reference), {
		before: "Same words. ",
		linked: "Same words.",
		after: " After.",
	});
});

test("links a paragraph without breaking its existing wiki or Markdown links", () => {
	const markdown = "See [[Other note]] and the [site](https://example.com).";
	const written = link(markdown, 0, markdown.length);
	assert.deepEqual(
		wikiLinks(written).map(({ target }) => target),
		["Other note"],
	);
	assert.equal(linkContext(written, sourceLinks(written)[0]).linked, markdown);
});

test("keeps independent links to the same words without showing their markers as context", () => {
	const markdown = "Before. Same words. After.";
	const written = link(markdown, 8, 19);
	const [original] = sourceLinks(written);
	const both = link(written, original.start.to, original.end.from, second);
	assert.deepEqual(
		sourceLinks(both).map(({ id }) => id),
		[first, second],
	);
	for (const reference of sourceLinks(both)) assert.equal(linkContext(both, reference).linked, "Same words.");
});

test("does not offer stale jumps for deleted or duplicated passages", () => {
	const written = link("Sentence.", 0, 9);
	const deleted = written.replace("Sentence.", "");
	assert.equal(sourceMarkup(deleted).markers.length, 2);
	assert.deepEqual(sourceLinks(deleted), []);
	assert.deepEqual(sourceLinks(`${written}\n\n${written}`), []);
	assert.deepEqual(sourceLinks(`\`\`\`md\n${written}\n\`\`\``), []);
});
