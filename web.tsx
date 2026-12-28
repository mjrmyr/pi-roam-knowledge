import { defineFacet, type SessionId, Translations } from "@earendil-works/pi-roam/v1";
import { appView, DraftIcon } from "@earendil-works/pi-roam/v1/web";
import { useState } from "react";
import { Notebook } from "./notebook.tsx";
import { knowledgePlugin } from "./plugin.ts";
import { Shelf } from "./shelf.tsx";

const messages = knowledgePlugin.messages({ en: { app: "Knowledge" }, de: { app: "Wissen" } });
function Knowledge() {
	const [session, select] = useState<SessionId>();
	if (!session) return <Shelf select={select} />;
	return <Notebook key={session} session={session} close={() => select(undefined)} />;
}
export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	appView(self, {
		id: knowledgePlugin.app("app"),
		title: messages.message("app"),
		icon: DraftIcon,
		component: Knowledge,
	});
});
