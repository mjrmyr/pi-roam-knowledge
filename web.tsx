import { defineFacet, type SessionId, Translations } from "@earendil-works/pi-roam/v1";
import { appView, DraftIcon, homePath, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type HomeTileProps, homePart, type PixelGlyph } from "@earendil-works/pi-roam/v1/web/home";
import { useLayoutEffect, useState } from "react";
import { Notebook } from "./notebook.tsx";
import { knowledgePlugin } from "./plugin.ts";
import { Shelf } from "./shelf.tsx";

const messages = knowledgePlugin.messages({ en: { app: "Knowledge" }, de: { app: "Wissen" } });
const knowledgeApp = knowledgePlugin.app("app");
const book: PixelGlyph = {
	columns: 9,
	cells: [
		[0, 0, "coral"],
		[0, 1, "coral"],
		[0, 2, "yellow"],
		[1, 3, "yellow"],
		[1, 0, "coral"],
		[2, 0, "coral"],
		[3, 0, "coral"],
		[3, 1, "coral"],
		[3, 2, "yellow"],
		[4, 3, "yellow"],
		[1, 4, "yellow"],
		[2, 4, "yellow"],
		[3, 4, "yellow"],
		[4, 4, "yellow"],
		[1, 5, "cyan"],
		[0, 6, "cyan"],
		[0, 7, "blue"],
		[0, 8, "blue"],
		[1, 8, "blue"],
		[2, 8, "blue"],
		[3, 8, "blue"],
		[3, 7, "blue"],
		[3, 6, "cyan"],
		[4, 5, "cyan"],
	],
};
function KnowledgeTile({ onTile }: HomeTileProps) {
	const { t } = useMessages(messages);
	const title = t("app");
	useLayoutEffect(() => {
		onTile({ title, glyph: book, path: homePath([], knowledgeApp) });
	}, [title, onTile]);
	return null;
}
function Knowledge() {
	const [session, select] = useState<SessionId>();
	if (!session) return <Shelf select={select} />;
	return <Notebook key={session} session={session} close={() => select(undefined)} />;
}
export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	homePart(self, { slot: "tile", part: knowledgePlugin.id("notebooks"), component: KnowledgeTile });
	appView(self, {
		id: knowledgeApp,
		title: messages.message("app"),
		icon: DraftIcon,
		component: Knowledge,
	});
});
