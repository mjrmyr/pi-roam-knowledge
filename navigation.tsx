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
	PersonAddIcon,
	PiMark,
	SettingsIcon,
	useLinkHref,
	useNarrowViewport,
} from "@earendil-works/pi-roam/v1/web";
import { TitleBarItem, usePhoneNavigation, useSharedPhoneBar } from "@earendil-works/pi-roam/v1/web/chrome";
import { useCallback, useContext, useMemo, useState } from "react";
import styles from "./notebook.module.css";
import { type NotebookEntry, NotebookPicker, NotebookSwitcher } from "./notebook-directory.tsx";
import { NotebookGlyph } from "./notebook-glyph.tsx";
export type ExtraPane = "graph" | "chat";

function PhoneDock({ open, toggle, shared }: { open: boolean; toggle: () => void; shared: boolean }) {
	const rail = useMemo(
		() => (
			<IconButton
				className={styles.action}
				hierarchy="tertiary"
				aria-controls="knowledge-sidebar"
				aria-expanded={open}
				aria-label={open ? "Collapse sidebar" : "Expand sidebar"}
				onClick={toggle}
			>
				<DockToRightIcon aria-hidden="true" />
			</IconButton>
		),
		[open, toggle],
	);
	usePhoneNavigation({ rail, row: null, notice: undefined });
	return shared ? null : <TitleBarItem id="mjrmyr.knowledge.rail-open">{rail}</TitleBarItem>;
}

type NotebookRail = {
	current: NotebookEntry;
	activeView: ViewName | "sources" | undefined;
	newNote: () => void;
	search: () => void;
	browse: () => void;
	browseSources: () => void;
	canCreate: boolean;
	share: (() => void) | undefined;
	openExtra: (pane: ExtraPane) => void;
};

export function useNotebookRail() {
	const narrow = useNarrowViewport();
	const [drawerOpen, setDrawerOpen] = useState(false);
	const [railExpanded, setRailExpanded] = useState(true);
	const closeDrawer = useCallback(() => setDrawerOpen(false), []);
	const toggle = useCallback(() => {
		if (narrow) setDrawerOpen((open) => !open);
		else setRailExpanded((expanded) => !expanded);
	}, [narrow]);
	return { narrow, expanded: narrow ? drawerOpen : railExpanded, toggle, closeDrawer };
}

export type NotebookRailState = ReturnType<typeof useNotebookRail>;

export function Rail({
	narrow,
	expanded,
	toggle,
	closeDrawer,
	notebook,
}: NotebookRailState & { notebook: NotebookRail | null }) {
	const href = useLinkHref();
	const shared = useSharedPhoneBar();
	const { openSettings } = useContext(NotebookPicker);
	const home = (
		<ButtonLink
			className={`${styles.footerIcon} ${styles.homeMark}`}
			hierarchy="tertiary"
			aria-label="Home"
			title="Home"
			href={href(homePath([], HomeApp))}
		>
			<PiMark size={20} />
		</ButtonLink>
	);
	const sidebar = (
		<Sidebar.Root
			className={`${styles.rail} ${styles.notebookPalette}`}
			render={<nav id="knowledge-sidebar" aria-label="Knowledge" />}
			collapsed={!expanded}
			onCollapsedChange={(next) => {
				if (next !== !expanded) toggle();
			}}
		>
			{expanded ? (
				<Sidebar.Content>
					<div className={styles.railActions}>
						<div className={styles.railGroup}>
							<div className={styles.railLabel}>Notebooks</div>
							<NotebookSwitcher current={notebook?.current ?? null} compact={false} closeDrawer={closeDrawer} />
						</div>
						{notebook && (
							<div className={styles.railGroup}>
								<div className={styles.railLabel}>In this notebook</div>
								{(["main", "sources", "graph", "chat"] as const).map((name) => {
									const { title, glyph } =
										name === "sources" ? { title: "Sources", glyph: "notebook" as const } : paneChoices[name];
									return (
										<Button
											key={name}
											className={styles.railRow}
											hierarchy="tertiary"
											aria-current={notebook.activeView === name ? "true" : undefined}
											onClick={() =>
												name === "main"
													? notebook.browse()
													: name === "sources"
														? notebook.browseSources()
														: notebook.openExtra(name)
											}
										>
											<NotebookGlyph name={glyph} />
											{title}
										</Button>
									);
								})}
							</div>
						)}
					</div>
				</Sidebar.Content>
			) : (
				<div className={styles.compactActions}>
					<NotebookSwitcher current={notebook?.current ?? null} compact closeDrawer={closeDrawer} />
					{notebook && (
						<>
							<IconButton
								className={styles.compactIcon}
								hierarchy="tertiary"
								aria-label="New note"
								title="New note"
								disabled={!notebook.canCreate}
								onClick={notebook.newNote}
							>
								<NotebookGlyph name="add" />
							</IconButton>
							<IconButton
								className={styles.compactIcon}
								hierarchy="tertiary"
								aria-label="Sources"
								title="Sources"
								onClick={notebook.browseSources}
							>
								<NotebookGlyph name="notebook" />
							</IconButton>
							<IconButton
								className={styles.compactIcon}
								hierarchy="tertiary"
								aria-label="Search notes"
								title="Search notes"
								onClick={notebook.search}
							>
								<NotebookGlyph name="search" />
							</IconButton>
							{notebook.share && (
								<IconButton
									className={`${styles.footerIcon} ${styles.shareIcon}`}
									hierarchy="tertiary"
									aria-label="Share notebook"
									title="Share notebook"
									onClick={notebook.share}
								>
									<PersonAddIcon />
								</IconButton>
							)}
						</>
					)}
				</div>
			)}
			<Sidebar.Footer className={styles.railFooter} render={<footer />}>
				<Stack direction={expanded ? "row" : "column"} align="center" gap="small">
					{expanded && home}
					{openSettings && (
						<IconButton
							className={styles.footerIcon}
							hierarchy="tertiary"
							aria-label="Knowledge settings"
							title="Knowledge settings"
							onClick={() => {
								closeDrawer();
								openSettings();
							}}
						>
							<SettingsIcon />
						</IconButton>
					)}
					{expanded && notebook?.share && (
						<IconButton
							className={`${styles.footerIcon} ${styles.shareIcon}`}
							hierarchy="tertiary"
							aria-label="Share notebook"
							title="Share notebook"
							onClick={notebook.share}
						>
							<PersonAddIcon />
						</IconButton>
					)}
					<Sidebar.Trigger
						className={styles.footerIcon}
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
		<>
			<PhoneDock open={expanded} toggle={toggle} shared={shared} />
			<Drawer.Root
				open={expanded}
				onOpenChange={(next) => {
					if (next !== expanded) toggle();
				}}
				swipeDirection="left"
			>
				<Drawer.Portal>
					<Drawer.Backdrop className={shared ? styles.belowPhoneBar : undefined} />
					<Drawer.Viewport className={shared ? styles.belowPhoneBar : undefined}>
						<Drawer.Popup className={styles.drawer}>
							<Drawer.Title className={styles.drawerTitle}>Knowledge</Drawer.Title>
							{sidebar}
						</Drawer.Popup>
					</Drawer.Viewport>
				</Drawer.Portal>
			</Drawer.Root>
		</>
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
export type ViewName = (typeof paneNames)[number];
const paneNames = ["main", "graph", "chat"] as const;
const paneChoices = {
	main: { title: "Notes", Icon: DraftIcon, glyph: "notes" as const },
	graph: { title: "Graph", Icon: AppsIcon, glyph: "graph" as const },
	chat: { title: "Chat", Icon: ForumIcon, glyph: "chat" as const },
};
