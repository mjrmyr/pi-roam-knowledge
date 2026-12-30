import { Field, IconButton, Input } from "@earendil-works/elanor-react";
import type { Context } from "@earendil-works/pi-roam/v1";
import { ConfirmSheet, DeleteIcon, EditIcon, Menu, MoreHorizIcon } from "@earendil-works/pi-roam/v1/web";
import { useState } from "react";
import { DeleteNoteDialog } from "./delete-note-dialog.tsx";
import styles from "./notebook.module.css";

export function NoteOptions({
	title,
	backlinks,
	renameNote,
	deleteNote,
}: {
	title: string;
	backlinks: readonly { id: string; title: string }[];
	renameNote: ((name: string, context: Context) => Promise<void>) | undefined;
	deleteNote: ((context: Context) => Promise<void>) | undefined;
}) {
	const [open, setOpen] = useState<"rename" | "delete">();
	const [name, setName] = useState(title);
	return (
		<>
			<Menu.Root>
				<Menu.Trigger
					render={<IconButton className={styles.action} hierarchy="tertiary" aria-label="Note options" />}
				>
					<MoreHorizIcon aria-hidden="true" />
				</Menu.Trigger>
				<Menu.Portal>
					<Menu.Positioner align="end" sideOffset={4}>
						<Menu.Popup>
							{renameNote && (
								<Menu.Item
									icon={<EditIcon />}
									onClick={() => {
										setName(title);
										setOpen("rename");
									}}
								>
									Rename note
								</Menu.Item>
							)}
							{deleteNote && (
								<Menu.Item icon={<DeleteIcon />} onClick={() => setOpen("delete")}>
									Delete note
								</Menu.Item>
							)}
						</Menu.Popup>
					</Menu.Positioner>
				</Menu.Portal>
			</Menu.Root>
			{open === "rename" && renameNote && (
				<ConfirmSheet
					title="Rename note"
					text="Links stored by ID will keep working."
					act="Rename"
					danger={false}
					onClose={() => setOpen(undefined)}
					onConfirm={(context) => renameNote(name.trim(), context)}
				>
					<Field.Root>
						<Field.Label>Note title</Field.Label>
						<Input required value={name} onChange={(event) => setName(event.target.value)} />
					</Field.Root>
				</ConfirmSheet>
			)}
			{open === "delete" && deleteNote && (
				<DeleteNoteDialog
					title={title}
					backlinks={backlinks}
					deleteNote={deleteNote}
					onClose={() => setOpen(undefined)}
				/>
			)}
		</>
	);
}
