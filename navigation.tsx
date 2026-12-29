import { Button, ButtonLink, Drawer, IconButton, Sidebar, Stack } from "@earendil-works/elanor-react";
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
			className={styles.action}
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
	narrow,
	expanded,
	toggle,
	newNote,
	search,
	browse,
	canCreate,
	openExtra,
}: {
	narrow: boolean;
	expanded: boolean;
	toggle: () => void;
	newNote: () => void;
	search: () => void;
	browse: () => void;
	canCreate: boolean;
	openExtra: (pane: ExtraPane) => void;
}) {
	const href = useLinkHref();
	const home = (
		<ButtonLink
			className={`${styles.action} ${styles.homeMark}`}
			hierarchy="tertiary"
			aria-label="Home"
			title="Home"
			href={href(homePath([], HomeApp))}
			iconStart={<PiMark size={20} />}
		/>
	);
	const sidebar = (
		<Sidebar.Root
			className={styles.rail}
			render={<nav id="knowledge-sidebar" aria-label="Knowledge" />}
			collapsed={!expanded}
			onCollapsedChange={(next) => {
				if (next !== !expanded) toggle();
			}}
		>
			{expanded ? (
				<Sidebar.Content>
					<div className={styles.railActions}>
						<Button
							className={`${styles.action} ${styles.railAction}`}
							hierarchy="tertiary"
							iconStart={<AddIcon />}
							disabled={!canCreate}
							onClick={newNote}
						>
							New
						</Button>
						<Button
							className={`${styles.action} ${styles.railAction}`}
							hierarchy="tertiary"
							iconStart={<SearchIcon />}
							onClick={search}
						>
							Search
						</Button>
						{narrow && (
							<div className={styles.phoneDestinations}>
								<Button
									className={`${styles.action} ${styles.railAction}`}
									hierarchy="tertiary"
									onClick={browse}
								>
									Notes
								</Button>
								<Button
									className={`${styles.action} ${styles.railAction}`}
									hierarchy="tertiary"
									onClick={() => openExtra("graph")}
								>
									Graph
								</Button>
								<Button
									className={`${styles.action} ${styles.railAction}`}
									hierarchy="tertiary"
									onClick={() => openExtra("chat")}
								>
									Chat
								</Button>
							</div>
						)}
					</div>
				</Sidebar.Content>
			) : (
				<div className={styles.compactActions}>
					<IconButton
						className={styles.action}
						hierarchy="tertiary"
						aria-label="New note"
						title="New note"
						disabled={!canCreate}
						onClick={newNote}
					>
						<AddIcon />
					</IconButton>
					<IconButton
						className={styles.action}
						hierarchy="tertiary"
						aria-label="Search notes"
						title="Search notes"
						onClick={search}
					>
						<SearchIcon />
					</IconButton>
				</div>
			)}
			<Sidebar.Footer className={styles.railFooter} render={<footer />}>
				<Stack direction={expanded ? "row" : "column"} align="center" gap="small">
					{expanded && home}
					<Sidebar.Trigger
						className={styles.action}
						aria-controls="knowledge-sidebar"
						aria-expanded={expanded}
						aria-label={expanded ? "Collapse sidebar" : "Expand sidebar"}
					>
						<DockToRightIcon aria-hidden="true" />
					</Sidebar.Trigger>
					{!expanded && home}
				</Stack>
			</Sidebar.Footer>
		</Sidebar.Root>
	);

	if (!narrow) return sidebar;
	return (
		<Drawer.Root
			open={expanded}
			onOpenChange={(next) => {
				if (next !== expanded) toggle();
			}}
			swipeDirection="left"
		>
			<Drawer.Portal>
				<Drawer.Backdrop />
				<Drawer.Viewport>
					<Drawer.Popup className={styles.drawer}>
						<Drawer.Title className={styles.drawerTitle}>Knowledge</Drawer.Title>
						{sidebar}
					</Drawer.Popup>
				</Drawer.Viewport>
			</Drawer.Portal>
		</Drawer.Root>
	);
}

export function AddPane({ views, onOpen }: { views: readonly ViewName[]; onOpen: (name: ViewName) => void }) {
	if (views.length === 0) return null;
	return (
		<Menu.Root>
			<Menu.Trigger render={<IconButton className={styles.action} hierarchy="tertiary" aria-label="Add pane" />}>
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
	main: { title: "Notes", Icon: DraftIcon },
	graph: { title: "Graph", Icon: AppsIcon },
	chat: { title: "Chat", Icon: ForumIcon },
};
