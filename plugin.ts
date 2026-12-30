import { plugin } from "@earendil-works/pi-roam/v1";
export const knowledgePlugin = plugin("mjrmyr.knowledge");
export const knowledgeMessages = knowledgePlugin.messages({
	en: { app: "Knowledge", chooseFolder: "Choose…", readSource: "Read source" },
	de: { app: "Wissen", chooseFolder: "Auswählen…", readSource: "Quelle lesen" },
});

export const knowledgeApp = knowledgePlugin.app("app");
export const notebookView = knowledgePlugin.view("notebook");
