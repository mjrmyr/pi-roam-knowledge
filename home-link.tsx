import { HomeApp } from "@earendil-works/pi-roam/v1/home";
import { homePath, useLinkHref } from "@earendil-works/pi-roam/v1/web";

export function HomeLink() {
	const href = useLinkHref();
	return <a href={href(homePath([], HomeApp))}>← Home</a>;
}
