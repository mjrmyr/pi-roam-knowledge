import { Button, IconButton } from "@earendil-works/elanor-react";
import { HomeApp } from "@earendil-works/pi-roam/v1/home";
import {
	AddIcon,
	DockToRightIcon,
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

export function PaneBar({
	main,
	graph,
	chat,
	closeMain,
	closeGraph,
	closeChat,
	browse,
	openExtra,
}: {
	main: string | null;
	graph: boolean;
	chat: boolean;
	closeMain: () => void;
	closeGraph: () => void;
	closeChat: () => void;
	browse: () => void;
	openExtra: (pane: ExtraPane) => void;
}) {
	return (
		<div className={styles.paneBar}>
			{main !== null && <PaneTitle title={main} close={closeMain} />}
			{graph && <PaneTitle title="Graph" close={closeGraph} />}
			{chat && <PaneTitle title="Chat" close={closeChat} />}
			<Menu.Root>
				<Menu.Trigger render={<IconButton hierarchy="tertiary" aria-label="Add pane" />}>
					<AddIcon />
				</Menu.Trigger>
				<Menu.Portal>
					<Menu.Positioner align="start" sideOffset={4}>
						<Menu.Popup>
							{main === null && <Menu.Item onClick={browse}>My notes</Menu.Item>}
							<Menu.Item disabled={graph} onClick={() => openExtra("graph")}>
								Graph
							</Menu.Item>
							<Menu.Item disabled={chat} onClick={() => openExtra("chat")}>
								Chat
							</Menu.Item>
						</Menu.Popup>
					</Menu.Positioner>
				</Menu.Portal>
			</Menu.Root>
		</div>
	);
}

function PaneTitle({ title, close }: { title: string; close: () => void }) {
	return (
		<div className={styles.paneTitle}>
			{title}
			<button type="button" aria-label={`Close ${title}`} onClick={close}>
				×
			</button>
		</div>
	);
}
