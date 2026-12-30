import { Button, ButtonLink, Heading, Search } from "@earendil-works/elanor-react";
import { Children, type ReactNode, type Ref } from "react";
import styles from "./knowledge-list.module.css";

export function KnowledgeList({
	title,
	narrow,
	search,
	create,
	status,
	children,
}: {
	title: string;
	narrow: boolean;
	search: { label: string; query: string; change: (query: string) => void; inputRef: Ref<HTMLInputElement> | null };
	create: ReactNode;
	status: ReactNode;
	children: ReactNode;
}) {
	return (
		<section className={styles.list}>
			<header className={styles.header}>
				<Heading level={2}>{title}</Heading>
				<div className={styles.actions}>
					<Search
						density={narrow ? "default" : "compact"}
						rootClassName={styles.search}
						aria-label={search.label}
						placeholder={search.label}
						ref={search.inputRef}
						value={search.query}
						onChange={(event) => search.change(event.target.value)}
					/>
					{create}
				</div>
			</header>
			{status}
			{Children.count(children) > 0 && <ul className={styles.rows}>{children}</ul>}
		</section>
	);
}

export function KnowledgeListRow({ title, open }: { title: string; open: { href: string } | { select: () => void } }) {
	return (
		<li>
			{"href" in open ? (
				<ButtonLink className={styles.row} hierarchy="tertiary" href={open.href}>
					{title}
				</ButtonLink>
			) : (
				<Button className={styles.row} hierarchy="tertiary" onClick={open.select}>
					{title}
				</Button>
			)}
		</li>
	);
}
