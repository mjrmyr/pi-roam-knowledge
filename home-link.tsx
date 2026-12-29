import { ButtonLink } from "@earendil-works/elanor-react";
import { HomeApp } from "@earendil-works/pi-roam/v1/home";
import { homePath, useLinkHref } from "@earendil-works/pi-roam/v1/web";
import styles from "./notebook.module.css";

export function HomeLink() {
	const href = useLinkHref();
	return (
		<ButtonLink className={styles.action} hierarchy="tertiary" href={href(homePath([], HomeApp))}>
			Home
		</ButtonLink>
	);
}
