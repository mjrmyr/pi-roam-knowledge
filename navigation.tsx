import { Button, IconButton } from "@earendil-works/elanor-react";
import { HomeApp } from "@earendil-works/pi-roam/v1/home";
import {
	AddIcon,
	AppsIcon,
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

export function AddPane({ views, onOpen }: { views: readonly ViewName[]; onOpen: (name: ViewName) => void }) {
	if (views.length === 0) return null;
	return (
		<Menu.Root>
			<Menu.Trigger render={<IconButton hierarchy="tertiary" aria-label="Add pane" />}>
				<AddIcon />
			</Menu.Trigger>
			<Menu.Portal>
				<Menu.Positioner align="start" sideOffset={4}>
					<Menu.Popup>
						{views.map((name) => {
							const { title, Icon } = paneChoices[name];
							return (
								<Menu.Item key={name} icon={<Icon />} onClick={() => onOpen(name)}>
									{title}
								</Menu.Item>
							);
						})}
					</Menu.Popup>
				</Menu.Positioner>
			</Menu.Portal>
		</Menu.Root>
	);
}
export type ViewName = "main" | ExtraPane;
const paneChoices = {
	main: { title: "My notes", Icon: DraftIcon },
	graph: { title: "Graph", Icon: AppsIcon },
	chat: { title: "Chat", Icon: ForumIcon },
};
