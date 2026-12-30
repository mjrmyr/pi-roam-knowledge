import { DocumentText } from "@earendil-works/pi-roam/v1/markdown-documents";
import { useCollabText } from "@earendil-works/pi-roam/v1/web";
import { useCallback, useRef } from "react";

type NoteRead = Parameters<typeof useCollabText<"text">>[1];
type NoteWrite = Parameters<typeof useCollabText<"text">>[2];

export function useNoteCollaboration(read: NoteRead, write: NoteWrite) {
	const resend = useRef<() => void>(undefined);
	const resendSelection = useCallback(() => resend.current?.(), []);
	const text = useCollabText(
		DocumentText,
		read && {
			...read,
			textSelect(args, context) {
				const select = read.textSelect;
				function sendSelectionAgain() {
					void select(args, context).catch(() => undefined);
				}
				resend.current = args.selection === null ? undefined : sendSelectionAgain;
				return select(args, context);
			},
		},
		write,
	);
	return { text, resendSelection };
}
