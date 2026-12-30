import { plugin } from "@earendil-works/pi-roam/v1";
export const knowledgePlugin = plugin("mjrmyr.knowledge");

export const knowledgeApp = knowledgePlugin.app("app");
export const notebookView = knowledgePlugin.view("notebook");
