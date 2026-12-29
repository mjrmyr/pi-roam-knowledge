import { Button } from "@earendil-works/elanor-react";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import styles from "./graph.module.css";
import controls from "./notebook.module.css";
import type { Note } from "./notes.ts";

const cellWidth = 108;
const cellHeight = 68;

function arrangeNotes(notes: readonly Note[], columns: number) {
	const rows = Math.ceil(notes.length / columns);
	const nodes = notes.map(({ id, title }) => ({ id, title, neighbors: new Set<string>(), left: 0, top: 0 }));
	const byId = new Map(nodes.map((node) => [node.id, node]));
	const edges = [];
	for (const note of notes) {
		const source = byId.get(note.id);
		if (!source) continue;
		for (const id of note.links) {
			const target = byId.get(id);
			if (!target || target === source || source.neighbors.has(id)) continue;
			source.neighbors.add(id);
			target.neighbors.add(source.id);
			edges.push({ source, target });
		}
	}
	const slots = nodes.map((_, index) => {
		const row = Math.floor(index / columns);
		const column = index % columns;
		const count = Math.min(columns, notes.length - row * columns);
		return {
			left: column + (columns - count + 1) / 2 + (columns > 1 ? 0.1 * Math.sin(row * 3.9) : 0),
			top: row + 0.5 + (rows > 1 ? 0.14 * Math.sin(column * 4 + row) : 0),
		};
	});
	nodes.sort((first, second) => second.neighbors.size - first.neighbors.size || first.id.localeCompare(second.id));
	for (const node of nodes) {
		let centerLeft = columns / 2;
		let centerTop = rows / 2;
		let weight = 1;
		for (const id of node.neighbors) {
			const neighbor = byId.get(id);
			if (neighbor?.left) {
				centerLeft += neighbor.left;
				centerTop += neighbor.top;
				weight++;
			}
		}
		let closest = 0;
		let shortest = Infinity;
		for (const [index, slot] of slots.entries()) {
			const distance = (slot.left - centerLeft / weight) ** 2 + (slot.top - centerTop / weight) ** 2;
			if (distance < shortest) {
				closest = index;
				shortest = distance;
			}
		}
		Object.assign(node, slots.splice(closest, 1)[0]);
	}
	for (const node of nodes) {
		node.left = (node.left * 100) / columns;
		node.top = (node.top * 100) / rows;
	}
	return { nodes, edges, rows, byId };
}

export function Graph({ notes, active, open }: { notes: readonly Note[]; active: string; open: (id: string) => void }) {
	const viewport = useRef<HTMLDivElement>(null);

	const [columns, setColumns] = useState(1);
	useLayoutEffect(() => {
		const element = viewport.current;
		if (!element) return;
		function fit(width: number, height: number) {
			const capacity = Math.floor(width / cellWidth);
			const ideal = Math.ceil(
				Math.sqrt((notes.length * width * cellHeight) / (Math.max(height, cellHeight) * cellWidth)),
			);
			setColumns(Math.max(1, Math.min(notes.length, capacity, ideal)));
		}
		fit(element.clientWidth, element.clientHeight);
		const observer = new ResizeObserver((entries) => {
			for (const { contentRect } of entries) fit(contentRect.width, contentRect.height);
		});
		observer.observe(element);
		return () => observer.disconnect();
	}, [notes.length]);
	const { nodes, edges, rows, byId } = useMemo(() => arrangeNotes(notes, columns), [notes, columns]);
	const selected = byId.get(active);
	const selectedTop = selected?.top;
	useLayoutEffect(() => {
		const element = viewport.current;
		if (!element || selectedTop === undefined) return;
		const center = (rows * cellHeight * selectedTop) / 100;
		if (center - 22 < element.scrollTop || center + 22 > element.scrollTop + element.clientHeight) {
			element.scrollTop = center - element.clientHeight / 2;
		}
	}, [selectedTop, rows]);
	return (
		<div ref={viewport} className={styles.viewport}>
			<div className={styles.map} style={{ minHeight: rows * cellHeight }}>
				<svg width="100%" height="100%" aria-hidden="true">
					{edges.map(({ source, target }) => (
						<line
							key={JSON.stringify([source.id, target.id])}
							x1={`${source.left}%`}
							y1={`${source.top}%`}
							x2={`${target.left}%`}
							y2={`${target.top}%`}
							data-linked={source.id === active || target.id === active}
						/>
					))}
				</svg>
				{nodes.map((node) => (
					<Button
						hierarchy="tertiary"
						className={`${styles.node} ${controls.action}`}
						key={node.id}
						title={node.title}
						aria-current={node.id === active}
						data-linked={selected?.neighbors.has(node.id)}
						onClick={() => open(node.id)}
						style={{ left: `${node.left}%`, top: `${node.top}%`, width: `${80 / columns}%` }}
					>
						<span className={styles.nodeContent}>
							<span
								className={styles.dot}
								style={{ width: 10 + Math.min(10, Math.sqrt(node.neighbors.size) * 3) }}
							/>
							<span className={styles.nodeLabel}>{node.title}</span>
						</span>
					</Button>
				))}
			</div>
		</div>
	);
}
