import { defineFacet, invalid } from "@earendil-works/pi-roam/v1";
import { thingServer } from "@earendil-works/pi-roam/v1/server";
import { knowledgePlugin } from "./plugin.ts";
import { SourceDetails, SourceKind } from "./source-contract.ts";

const details = knowledgePlugin.thingValue(SourceKind, "source-details", {
	version: 1,
	schema: SourceDetails,
	empty: { type: "Other" as const, author: "", url: "" },
});

export default defineFacet((host) => {
	thingServer(host, SourceKind, {
		values: [details],
		implement: ({ thing, self }) => {
			const source = details.at(self, thing);
			return { details: () => source.value };
		},
		async making({ thing, input }, context) {
			if (input.url && !URL.canParse(input.url)) throw invalid("args", "Enter a valid http or https link.");
			await details.start(thing, input, context);
		},
	});
});
