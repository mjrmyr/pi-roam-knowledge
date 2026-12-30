import { Drawer, IconButton, Modal } from "@earendil-works/elanor-react";
import { CloseIcon, useNarrowViewport } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode, RefObject } from "react";
import styles from "./notebook-creation.module.css";

export function NotebookDialog({
	title,
	children,
	focus,
	closeButton,
	onClose,
	wide,
}: {
	title: string;
	wide?: boolean;
	children: ReactNode;
	focus: RefObject<HTMLElement | null>;
	closeButton: RefObject<HTMLButtonElement | null>;
	onClose: () => void;
}) {
	const narrow = useNarrowViewport();
	const sheet = wide ? `${styles.createSheet} ${styles.wideSheet}` : styles.createSheet;
	const close = (
		<IconButton
			ref={closeButton}
			className={styles.createClose}
			hierarchy="tertiary"
			aria-label="Close"
			onClick={onClose}
		>
			<CloseIcon />
		</IconButton>
	);
	function closeOnDismiss(open: boolean) {
		if (!open) onClose();
	}
	if (narrow) {
		return (
			<Drawer.Root open onOpenChange={closeOnDismiss} swipeDirection="down">
				<Drawer.Portal>
					<Drawer.Backdrop className={styles.createBackdrop} />
					<Drawer.Viewport className={styles.createDrawerViewport}>
						<Drawer.Popup className={`${sheet} ${styles.createDrawer}`} initialFocus={focus}>
							<header className={styles.createHeader}>
								<Drawer.Title>{title}</Drawer.Title>
								{close}
							</header>
							{children}
						</Drawer.Popup>
					</Drawer.Viewport>
				</Drawer.Portal>
			</Drawer.Root>
		);
	}
	return (
		<Modal.Root open onOpenChange={closeOnDismiss}>
			<Modal.Portal>
				<Modal.Backdrop className={styles.createBackdrop} />
				<Modal.Viewport className={styles.createViewport}>
					<Modal.Popup className={sheet} initialFocus={focus}>
						<header className={styles.createHeader}>
							<Modal.Title>{title}</Modal.Title>
							{close}
						</header>
						{children}
					</Modal.Popup>
				</Modal.Viewport>
			</Modal.Portal>
		</Modal.Root>
	);
}
