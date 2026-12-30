import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { appView, Components, componentOf, homePath, useMessages, workspaceView } from "@earendil-works/pi-roam/v1/web";
import { type HomeTileProps, homePart, type PixelGlyph } from "@earendil-works/pi-roam/v1/web/home";
import { ComposerFooterView } from "@earendil-works/pi-roam/v1/web/transcript";
import { useLayoutEffect } from "react";
import { ComposerFooterWithoutLocationInKnowledge } from "./chat.tsx";
import { Collection, collectionRoute, NotebookPage } from "./collection.tsx";
import { notebookInfo } from "./notebook-directory.tsx";
import { NotebookGlyph } from "./notebook-glyph.tsx";
import { knowledgeApp, knowledgeMessages, knowledgePlugin, notebookView } from "./plugin.ts";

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
	const { t } = useMessages(knowledgeMessages);
	const title = t("app");
	useLayoutEffect(() => {
		onTile({ title, glyph: book, path: homePath([], knowledgeApp) });
	}, [title, onTile]);
	return null;
}
function KnowledgeIcon() {
	return <NotebookGlyph name="notebook" />;
}

export default defineFacet((_host, self) => {
	self.contribute(Translations, knowledgeMessages.translations);
	self.contribute(Components, [
		componentOf(ComposerFooterView, ComposerFooterWithoutLocationInKnowledge, { replaces: true }),
	]);
	homePart(self, { slot: "tile", part: knowledgePlugin.id("notebooks"), component: KnowledgeTile });
	workspaceView(self, {
		id: notebookView,
		title: knowledgeMessages.message("app"),
		kinds: [SessionWorkspace],
		read: notebookInfo,
		component: NotebookPage,
		nests: false,
	});
	appView(self, {
		id: knowledgeApp,
		title: knowledgeMessages.message("app"),
		icon: KnowledgeIcon,
		component: Collection,
		route: collectionRoute,
	});
});
