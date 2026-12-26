import type { ReactNode } from 'react';

import { throwConfetti } from '../confetti';
import type { Season } from '../seasons';

// Small and flat, in faded paint colors, like a mark on a barrel head.
const MARKS: Record<Season, ReactNode> = {
	christmas: (
		<>
			<path
				d='M11 13C9 8 5 9 4 5 1 9 2 11 1 14c4-1 6 2 10-1zM13 13c2-5 6-4 7-8 3 4 2 6 3 9-4-1-6 2-10-1z'
				fill='#7d9a68'
			/>
			<g fill='#b9523f'>
				<circle cx='12' cy='13' r='2.6' />
				<circle cx='9.3' cy='17.2' r='2.6' />
				<circle cx='14.7' cy='17.2' r='2.6' />
			</g>
		</>
	),
	easter: (
		<>
			<path d='M12 2c4 0 7.5 7 7.5 12a7.5 7.5 0 0 1-15 0C4.5 9 8 2 12 2z' fill='#d9cdb8' />
			<path
				d='M5.5 10.5l2.2 2 2.2-2 2.1 2 2.1-2 2.2 2 2.2-2M5 16h14'
				fill='none'
				stroke='#8f7fa6'
				strokeWidth='1.8'
			/>
		</>
	),
	fourthofjuly: (
		<>
			<path d='M1 5q11 5 22 0' fill='none' stroke='#cbb99d' strokeWidth='1.4' />
			<path d='M2 6l6 1.5L5.5 17z' fill='#b04a3e' />
			<path d='M9 7.6h6L12 19z' fill='#e2d5bd' />
			<path d='M16 7.5L22 6l-3.5 11z' fill='#64809f' />
		</>
	),
	halloween: (
		<>
			<path d='M12 7c0-3 1-4 3-4.5' fill='none' stroke='#7d9a68' strokeLinecap='round' strokeWidth='2' />
			<ellipse cx='7.5' cy='14' fill='#b9662f' rx='5.5' ry='7' />
			<ellipse cx='16.5' cy='14' fill='#b9662f' rx='5.5' ry='7' />
			<ellipse cx='12' cy='14' fill='#cf7a3c' rx='4.8' ry='7.5' />
		</>
	),
	newyear: (
		<>
			<path
				d='M12 1v7M12 16v7M1 12h7M16 12h7M4.2 4.2l4.5 4.5M15.3 15.3l4.5 4.5M4.2 19.8l4.5-4.5M15.3 8.7l4.5-4.5'
				fill='none'
				stroke='#c9a357'
				strokeLinecap='round'
				strokeWidth='1.6'
			/>
			<circle cx='12' cy='12' fill='#e2cf9e' r='1.8' />
		</>
	),
	stpatrick: (
		<>
			<path d='M12 13c0 4 1 7 3 9' fill='none' stroke='#6d8f5c' strokeLinecap='round' strokeWidth='1.8' />
			<g fill='#7fa069'>
				<path d='M12 12C7 9 7 2.5 10 2.5c1.3 0 2 1.3 2 1.3s.7-1.3 2-1.3c3 0 3 6.5-2 9.5z' />
				<path d='M11.5 12.5c-3 5-9.5 4.5-9.5 1.5 0-1.3 1.3-2 1.3-2S2 11.3 2 10c0-3 6.5-3 9.5 2.5z' />
				<path d='M12.5 12.5c3 5 9.5 4.5 9.5 1.5 0-1.3-1.3-2-1.3-2s1.3-.7 1.3-2c0-3-6.5-3-9.5 2.5z' />
			</g>
		</>
	),
	thanksgiving: (
		<>
			<path d='M12 23V7' stroke='#a9803a' strokeLinecap='round' strokeWidth='1.6' />
			<path
				d='M12 1c2 2.5 2 4.5 0 7-2-2.5-2-4.5 0-7zM11.5 12C8 11.5 6.5 10 6.5 6.5 10 7 11.5 8.5 11.5 12zM12.5 12c3.5-.5 5-2 5-5.5-3.5.5-5 2-5 5.5zM11.5 17c-3.5-.5-5-2-5-5.5 3.5.5 5 2 5 5.5zM12.5 17c3.5-.5 5-2 5-5.5-3.5.5-5 2-5 5.5z'
				fill='#d3a851'
			/>
		</>
	),
	valentine: (
		<path
			d='M12 21.5C4 15.5 1.5 12 1.5 8A5.5 5.5 0 0 1 12 5.8 5.5 5.5 0 0 1 22.5 8c0 4-2.5 7.5-10.5 13.5z'
			fill='#b0524d'
		/>
	)
};

export function SeasonMark({ season }: { season: Season }) {
	return (
		<button
			aria-label='Throw confetti'
			className='season-mark'
			onClick={(event) => throwConfetti(event.currentTarget.firstElementChild!)}
			type='button'
		>
			<svg aria-hidden='true' viewBox='0 0 24 24'>
				{MARKS[season]}
			</svg>
		</button>
	);
}
