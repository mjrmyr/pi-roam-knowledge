const shapes = {
	notebook: (
		<>
			<rect x="5" y="4" width="14" height="16" rx="2" />
			<path d="M8 4v16m3-11h5m-5 4h4" />
		</>
	),
	notebooks: (
		<>
			<rect x="4" y="4" width="6" height="6" rx="1" />
			<rect x="14" y="4" width="6" height="6" rx="1" />
			<rect x="4" y="14" width="6" height="6" rx="1" />
			<rect x="14" y="14" width="6" height="6" rx="1" />
		</>
	),
	add: <path d="M12 5v14M5 12h14" />,
	search: (
		<>
			<circle cx="10" cy="10" r="5" />
			<path d="m14 14 5 5" />
		</>
	),
	check: <path d="m5 12 4 4L19 6" />,
	chevron: <path d="m7 10 5 5 5-5" />,
	notes: <path d="M5 6h14M5 12h14M5 18h10" />,
	graph: (
		<>
			<circle cx="5" cy="12" r="2" />
			<circle cx="18" cy="6" r="2" />
			<circle cx="18" cy="18" r="2" />
			<path d="m7 11 9-4m-9 6 9 4" />
		</>
	),
	chat: <path d="M5 5h14v11h-8l-5 4v-4H5z" />,
};

export function NotebookGlyph({ name }: { name: keyof typeof shapes }) {
	return (
		<svg
			aria-hidden="true"
			width="15"
			height="15"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="1.55"
			strokeLinecap="round"
			strokeLinejoin="round"
		>
			{shapes[name]}
		</svg>
	);
}
