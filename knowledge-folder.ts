import { appendedPath } from "@earendil-works/pi-roam/v1";
import type { Location } from "@earendil-works/pi-roam/v1/harness";

export function knowledgeFolder(parent: Location): string | undefined {
	return folderNamed(parent, "knowledge");
}

export function notebookFolder(parent: Location, notebookName: string): string | undefined {
	return folderNamed(parent, notebookName.trim());
}

function folderNamed(parent: Location, name: string): string | undefined {
	if (name === "" || name === "." || name === ".." || /[/\\\0]/.test(name)) return undefined;
	return appendedPath(parent.folder, name);
}
