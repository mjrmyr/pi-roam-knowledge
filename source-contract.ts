import { editor, obj, oneOf, type Static, str, viewer } from "@earendil-works/pi-roam/v1";
import { knowledgeMessages, knowledgePlugin } from "./plugin.ts";

export const sourceTypes = ["Book", "Article", "Interview", "Podcast", "Video", "Conversation", "Other"] as const;
export const SourceDetails = obj({
	type: oneOf(...sourceTypes),
	author: str({ max: 200 }),
	url: str({ max: 2000, pattern: "^(?:https?://.+)?$" }),
});
export type SourceDetails = Static<typeof SourceDetails>;

export const SourceKind = knowledgePlugin.thing("source", {
	version: 1,
	make: { atLeast: editor },
	input: SourceDetails,
	state: { details: SourceDetails },
	ticks: { read: { label: knowledgeMessages.message("readSource"), atLeast: viewer, gives: ["details"] } },
});

export type Source = SourceDetails & { id: string; title: string };
export type NewSource = SourceDetails & { title: string };
