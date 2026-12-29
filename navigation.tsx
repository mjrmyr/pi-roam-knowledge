import { Button, IconButton } from "@earendil-works/elanor-react";
import { HomeApp } from "@earendil-works/pi-roam/v1/home";
import {
	AddIcon,
	AppsIcon,
	CloseIcon,
	DockToRightIcon,
	DraftIcon,
	ForumIcon,
	homePath,
	Menu,
	PiMark,
	SearchIcon,
	useLinkHref,
} from "@earendil-works/pi-roam/v1/web";
import styles from "./notebook.module.css";
export type ExtraPane = "graph" | "chat";

export function DockButton({ open, toggle }: { open: boolean; toggle: () => void }) {
	return (
		<IconButton
			hierarchy="tertiary"
			aria-controls="knowledge-sidebar"
			aria-expanded={open}
			aria-label={open ? "Collapse sidebar" : "Expand sidebar"}
			onClick={toggle}
		>
			<DockToRightIcon />
		</IconButton>
	);
}

export function Rail({
	expanded,
	toggle,
	newNote,
	search,
	browse,
	canCreate,
	openExtra,
}: {
	expanded: boolean;
	toggle: () => void;
	newNote: () => void;
	search: () => void;
	browse: () => void;
	canCreate: boolean;
	openExtra: (pane: ExtraPane) => void;
}) {
	const href = useLinkHref();
	return (
		<nav id="knowledge-sidebar" aria-label="Knowledge" className={styles.rail} data-expanded={expanded}>
			{expanded && (
				<div className={styles.railActions}>
					<Button
						className={styles.railAction}
						hierarchy="tertiary"
						iconStart={<AddIcon />}
						disabled={!canCreate}
						onClick={newNote}
					>
						New
					</Button>
					<Button className={styles.railAction} hierarchy="tertiary" iconStart={<SearchIcon />} onClick={search}>
						Search
					</Button>
					<div className={styles.phoneDestinations}>
						<button type="button" onClick={browse}>
							My notes
						</button>
						<button type="button" onClick={() => openExtra("graph")}>
							Graph
						</button>
						<button type="button" onClick={() => openExtra("chat")}>
							Chat
						</button>
					</div>
				</div>
			)}
			<footer>
				<a aria-label="Home" title="Home" href={href(homePath([], HomeApp))}>
					<PiMark size={20} />
				</a>
				<DockButton open={expanded} toggle={toggle} />
			</footer>
		</nav>
	);
}

export type PaneChoices = {
	main: boolean;
	graph: boolean;
	chat: boolean;
	browse: () => void;
	openExtra: (pane: ExtraPane) => void;
};

export function PaneBar({ title, close, choices }: { title?: string; close?: () => void; choices: PaneChoices }) {
	return (
		<header className={styles.paneBar}>
			{title && (
				<div className={styles.paneTitle}>
					<span>{title}</span>
					<button type="button" aria-label={`Close ${title}`} onClick={close}>
						<CloseIcon />
					</button>
				</div>
			)}
			<Menu.Root>
				<Menu.Trigger render={<IconButton hierarchy="tertiary" aria-label="Add pane" />}>
					<AddIcon />
				</Menu.Trigger>
				<Menu.Portal>
					<Menu.Positioner align="start" sideOffset={4}>
						<Menu.Popup>
							{!choices.main && (
								<Menu.Item icon={<DraftIcon />} onClick={choices.browse}>
									My notes
								</Menu.Item>
							)}
							{!choices.graph && (
								<Menu.Item icon={<AppsIcon />} onClick={() => choices.openExtra("graph")}>
									Graph
								</Menu.Item>
							)}
							{!choices.chat && (
								<Menu.Item icon={<ForumIcon />} onClick={() => choices.openExtra("chat")}>
									Chat
								</Menu.Item>
							)}
							{choices.main && choices.graph && choices.chat && (
								<Menu.Item disabled>All panes are open</Menu.Item>
							)}
						</Menu.Popup>
					</Menu.Positioner>
				</Menu.Portal>
			</Menu.Root>
		</header>
	);
}
