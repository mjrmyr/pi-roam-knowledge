import assert from "node:assert/strict";
import { test } from "node:test";
import type { FolderPath } from "@earendil-works/pi-roam/v1";
import type { MachineId } from "@earendil-works/pi-roam/v1/environments";
import { knowledgeFolder, notebookFolder } from "../knowledge-folder.ts";

const parent = { machine: "test-device" as MachineId, folder: "/home/writer" as FolderPath };

test("puts Knowledge and notebook folders beneath their chosen parent", () => {
	assert.equal(knowledgeFolder(parent), "/home/writer/knowledge");
	assert.equal(notebookFolder(parent, " Field notes "), "/home/writer/Field notes");
});

test("never treats a notebook name as a path", () => {
	for (const name of ["", ".", "..", "../Elsewhere", "Nested/Notebook", "Nested\\Notebook", "Null\0byte"]) {
		assert.equal(notebookFolder(parent, name), undefined);
	}
});
