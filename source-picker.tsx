import { Button, IconButton, Input, Popover } from "@earendil-works/elanor-react";
import { CloseIcon, ErrorLine, useAction } from "@earendil-works/pi-roam/v1/web";
import { type RefObject, useId, useLayoutEffect, useRef, useState } from "react";
import { NotebookDialog } from "./notebook-dialog.tsx";
import { matchesSource, sourceByline } from "./notebook-sources.tsx";
import { type NewSource, type Source, sourceTypes } from "./source-contract.ts";
import styles from "./sources.module.css";

export function SourcePicker({
	selection,
	anchor,
	sources,
	createSource,
	linkSource,
	onClose,
}: {
	selection: string | undefined;
	anchor: RefObject<HTMLButtonElement | null> | undefined;
	sources: readonly Source[];
	createSource: ((source: NewSource) => Promise<string>) | undefined;
	linkSource: ((id: string) => Promise<void>) | undefined;
	onClose: () => void;
}) {
	const [creating, setCreating] = useState(!linkSource);
	const [query, search] = useState("");
	const [selected, select] = useState<string>();
	const [type, setType] = useState<NewSource["type"]>("Book");
	const [showTypes, setShowTypes] = useState(false);
	const [created, setCreated] = useState<string>();
	const action = useAction();
	const formId = useId();
	const close = useRef<HTMLButtonElement>(null);
	const field = useRef<HTMLInputElement>(null);
	const typeButton = useRef<HTMLButtonElement>(null);
	useLayoutEffect(() => {
		if (creating) field.current?.focus();
	}, [creating]);

	function finish(save: () => Promise<void>) {
		void action.run(async () => {
			await save();
			onClose();
		});
	}

	const title = creating ? "New source" : "Link source";
	const content = (
		<div className={styles.picker}>
			{selection && <p className={styles.selection}>{selection}</p>}
			{creating ? (
				<form
					className={styles.form}
					onSubmit={(event) => {
						event.preventDefault();
						if (!createSource) return;
						const data = new FormData(event.currentTarget);
						const title = String(data.get("title")).trim();
						if (!title && !created) return;
						const author = String(data.get("author")).trim();
						const url = String(data.get("url")).trim();
						finish(async () => {
							const id = created ?? (await createSource({ title, type, author, url }));
							setCreated(id);
							await linkSource?.(id);
						});
					}}
				>
					<label htmlFor={`${formId}-title`}>
						Title
						<Input
							id={`${formId}-title`}
							ref={field}
							name="title"
							required
							maxLength={200}
							disabled={!!created || action.pending}
						/>
					</label>
					<div className={styles.typeField}>
						<span>Type</span>
						<button
							ref={typeButton}
							className={styles.typeTrigger}
							type="button"
							aria-label={`Source type: ${type}`}
							aria-expanded={showTypes}
							aria-controls={`${formId}-types`}
							onClick={() => setShowTypes(!showTypes)}
							disabled={!!created || action.pending}
						>
							{type}
							<span aria-hidden="true">⌄</span>
						</button>
						{showTypes && (
							<div className={styles.types} id={`${formId}-types`}>
								{sourceTypes.map((choice) => (
									<button
										type="button"
										key={choice}
										aria-pressed={type === choice}
										onClick={() => {
											setType(choice);
											setShowTypes(false);
										}}
									>
										{choice}
										{type === choice && <span aria-hidden="true">✓</span>}
									</button>
								))}
							</div>
						)}
					</div>
					<label htmlFor={`${formId}-author`}>
						Author or speaker (optional)
						<Input id={`${formId}-author`} name="author" maxLength={200} disabled={!!created || action.pending} />
					</label>
					<label htmlFor={`${formId}-url`}>
						Link (optional)
						<Input
							id={`${formId}-url`}
							name="url"
							type="url"
							placeholder="https://…"
							maxLength={2000}
							disabled={!!created || action.pending}
						/>
					</label>
					<div className={styles.actions}>
						<Button
							type="submit"
							hierarchy="tertiary"
							className={styles.primary}
							disabled={action.pending || !createSource}
						>
							{linkSource ? (created ? "Link source" : "Create and link") : "Save source"}
						</Button>
						<Button hierarchy="tertiary" onClick={onClose} disabled={action.pending}>
							Cancel
						</Button>
					</div>
				</form>
			) : (
				<>
					<Input
						ref={field}
						type="text"
						aria-label="Find a source"
						placeholder="Find a source"
						value={query}
						onChange={(event) => search(event.target.value)}
					/>
					<ul className={styles.rows}>
						{sources
							.filter((source) => matchesSource(source, query))
							.map((source) => (
								<li key={source.id}>
									<button
										type="button"
										className={styles.row}
										aria-pressed={selected === source.id}
										onClick={() => select(source.id)}
									>
										<strong>{source.title}</strong>
										<small>{sourceByline(source)}</small>
									</button>
								</li>
							))}
					</ul>
					<div className={styles.actions}>
						<Button
							hierarchy="tertiary"
							className={styles.primary}
							disabled={!selected || action.pending}
							onClick={() => {
								if (selected && linkSource) finish(() => linkSource(selected));
							}}
						>
							Link to selection
						</Button>
						{createSource && (
							<Button hierarchy="tertiary" disabled={action.pending} onClick={() => setCreating(true)}>
								＋ New source
							</Button>
						)}
					</div>
				</>
			)}
			<ErrorLine text={action.error} />
		</div>
	);
	if (anchor) {
		return (
			<Popover.Root
				open
				onOpenChange={(open) => {
					if (!open && !action.pending) onClose();
				}}
			>
				<Popover.Portal>
					<Popover.Positioner
						anchor={anchor}
						side="bottom"
						align="start"
						sideOffset={6}
						className={styles.positioner}
					>
						<Popover.Popup aria-label={title} className={styles.popup} initialFocus={field}>
							<header>
								<strong>{title}</strong>
								<div className={styles.actions}>
									{creating && !created && (
										<Button
											hierarchy="tertiary"
											density="compact"
											disabled={action.pending}
											onClick={() => setCreating(false)}
										>
											Choose existing
										</Button>
									)}
									<IconButton
										hierarchy="tertiary"
										aria-label="Close"
										onClick={onClose}
										disabled={action.pending}
									>
										<CloseIcon />
									</IconButton>
								</div>
							</header>
							{content}
						</Popover.Popup>
					</Popover.Positioner>
				</Popover.Portal>
			</Popover.Root>
		);
	}
	return (
		<NotebookDialog wide title={title} focus={field} closeButton={close} onClose={onClose}>
			{content}
		</NotebookDialog>
	);
}
