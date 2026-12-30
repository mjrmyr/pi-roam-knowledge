import { plugin } from "@earendil-works/pi-roam/v1";
export const knowledgePlugin = plugin("mjrmyr.knowledge");
export const knowledgeMessages = knowledgePlugin.messages({
	en: { app: "Knowledge", chooseFolder: "Choose…" },
	de: { app: "Wissen", chooseFolder: "Auswählen…" },
});

export const knowledgeApp = knowledgePlugin.app("app");
export const notebookView = knowledgePlugin.view("notebook");
