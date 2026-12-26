const ICONS = {
	account: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5c.6-4 3.6-5.5 7.5-5.5s6.9 1.5 7.5 5.5',
	add: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8v8M8 12h8',
	admin: 'M12 3l7.5 2.7v5.6c0 4.6-3 7.9-7.5 9.7-4.5-1.8-7.5-5.1-7.5-9.7V5.7zM8.7 11.8l2.4 2.4 4.3-4.6',
	down: 'M5 8.5l7 7 7-7',
	filter: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 9.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM9 19.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
	home: 'M3.5 11.5L12 4l8.5 7.5M6 9.5V20h4.5v-5.5h3V20H18V9.5',
	list: 'M9 6h11.5M9 12h11.5M9 18h11.5M4 6h.01M4 12h.01M4 18h.01',
	order: 'M7 4v16M3.5 16.5L7 20l3.5-3.5M13.5 6h7M13.5 12h5M13.5 18h2.5',
	signIn: 'M13.5 4H19v16h-5.5M4 12h10.5M10.5 8l4 4-4 4',
	signOut: 'M10.5 4H5v16h5.5M9.5 12H20M16 8l4 4-4 4',
	star: 'M12 3.2l2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L12 17l-5.4 3 1.1-6.1-4.5-4.3 6.1-.8z',
	trash: 'M4 6.5h16M9 6.5V4h6v2.5M6 6.5l1 14h10l1-14M10 10.5v6M14 10.5v6',
	up: 'M5 15.5l7-7 7 7'
};

export type IconName = keyof typeof ICONS;

export function Icon({ name }: { name: IconName }) {
	return (
		<svg aria-hidden='true' className='icon' viewBox='0 0 24 24'>
			<path d={ICONS[name]} />
		</svg>
	);
}
