import { Button } from "@earendil-works/elanor-react";
import styles from "./collection.module.css";
import { NotebookGlyph } from "./notebook-glyph.tsx";

export function CreateButton({
	label,
	disabled,
	onClick,
}: {
	label: "New note" | "New notebook" | "Add source";
	disabled: boolean;
	onClick: () => void;
}) {
	return (
		<Button className={styles.createButton} hierarchy="tertiary" disabled={disabled} onClick={onClick}>
			<NotebookGlyph name="add" />
			<span>{label}</span>
		</Button>
	);
}
