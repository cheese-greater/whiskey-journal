import type { WhiskeyType } from '../../shared/types';

interface BottleArt {
	body: string;
	// Corner x, corner y, width, height.
	cap: [number, number, number, number];
	capColor: string;
	// Drawn on the label in place of a name.
	emblem?: string;
	glass: string;
	label: [number, number, number, number];
	labelColor: string;
	labelInk: string;
	name?: string[];
}

// Generic drawings, one silhouette and glass color per type. None copies a real brand's bottle.
const BOTTLE_ART: Record<WhiskeyType, BottleArt> = {
	'American single malt': {
		body: 'M33 50V76C33 96 12 120 12 146V186Q12 194 20 194H60Q68 194 68 186V146C68 120 47 96 47 76V50Z',
		cap: [31, 34, 18, 17],
		capColor: '#2f3a40',
		glass: '#b4702a',
		label: [12, 144, 56, 36],
		labelColor: '#40545c',
		labelInk: '#eee6d2',
		name: ['American', 'malt']
	},
	Bourbon: {
		body: 'M34 62V84C34 98 14 98 14 118V184Q14 194 24 194H56Q66 194 66 184V118C66 98 46 98 46 84V62Z',
		cap: [30, 44, 20, 19],
		capColor: '#5b3a20',
		glass: '#99481a',
		label: [14, 124, 52, 46],
		labelColor: '#ecdfc0',
		labelInk: '#3a2113',
		name: ['Bourbon']
	},
	Canadian: {
		body: 'M34 44V70C34 78 12 76 11 90L16 188Q16.5 194 23 194H57Q63.5 194 64 188L69 90C68 76 46 78 46 70V44Z',
		cap: [32, 26, 16, 19],
		capColor: '#c3b48c',
		glass: '#a9602a',
		label: [18, 108, 44, 54],
		labelColor: '#7a2a22',
		labelInk: '#f1e6cf',
		name: ['Canadian']
	},
	Irish: {
		body: 'M35 26V38C30 46 30 58 34 66C34 78 19 84 19 100V186Q19 194 27 194H53Q61 194 61 186V100C61 84 46 78 46 66C50 58 50 46 45 38V26Z',
		cap: [33, 8, 14, 19],
		capColor: '#b39345',
		glass: '#3f6b3c',
		label: [19, 112, 42, 52],
		labelColor: '#efe8d0',
		labelInk: '#28492c',
		name: ['Irish']
	},
	Japanese: {
		body: 'M34 48V72L22 84L14 100V182L22 194H58L66 182V100L58 84L46 72V48Z',
		cap: [31, 30, 18, 19],
		capColor: '#26211e',
		// The kanji for Japan, drawn as strokes so it does not depend on the device having a Japanese font.
		emblem: 'M32 108H48V130H32ZM32 119H48M40 138V167M31 145H49M40 145L31 159M40 145L49 159M35.5 160H44.5',
		glass: '#bd7a2c',
		label: [27, 98, 26, 78],
		labelColor: '#f0ead9',
		labelInk: '#26211e'
	},
	Other: {
		body: 'M34 60V78C34 90 10 96 10 134C10 170 18 194 26 194H54C62 194 70 170 70 134C70 96 46 90 46 78V60Z',
		cap: [31, 43, 18, 18],
		capColor: '#6f4c30',
		glass: '#8a5a30',
		label: [20, 120, 40, 40],
		labelColor: '#ddd3bb',
		labelInk: '#3a2a1d',
		name: ['Whiskey']
	},
	Rye: {
		body: 'M34 32V58C34 68 20 70 20 84V188Q20 194 26 194H54Q60 194 60 188V84C60 70 46 68 46 58V32Z',
		cap: [32, 13, 16, 20],
		capColor: '#33302c',
		glass: '#b0521c',
		label: [20, 98, 40, 66],
		labelColor: '#5f7049',
		labelInk: '#f3ecd6',
		name: ['Rye']
	},
	Scotch: {
		body: 'M34 28V64C34 74 17 76 17 92V186Q17 194 25 194H55Q63 194 63 186V92C63 76 46 74 46 64V28Z',
		cap: [32, 8, 16, 21],
		capColor: '#1f2320',
		glass: '#24382c',
		label: [17, 112, 46, 50],
		labelColor: '#e9e0c6',
		labelInk: '#24382c',
		name: ['Scotch']
	},
	Tennessee: {
		body: 'M34 40V66L33 74L16 84V188Q16 194 22 194H58Q64 194 64 188V84L47 74L46 66V40Z',
		cap: [32, 21, 16, 20],
		capColor: '#8d857b',
		glass: '#7c3513',
		label: [16, 104, 48, 56],
		labelColor: '#d9b777',
		labelInk: '#2d1a10',
		name: ['Tennessee']
	}
};

export function StockBottle({ type }: { type: WhiskeyType | null }) {
	if (!type) {
		return (
			<svg aria-label='No photo yet' className='cutout stock-bottle' role='img' viewBox='0 0 80 200'>
				<path
					className='outline-glass'
					d='M32 6h16v14h-2v40c0 14 22 16 22 38v90c0 5-3 8-8 8H20c-5 0-8-3-8-8V98c0-22 22-24 22-38V20h-2z'
				/>
				<path className='outline-label' d='M12 112h56v52H12z' />
			</svg>
		);
	}
	const { body, cap, capColor, emblem, glass, label, labelColor, labelInk, name = [] } = BOTTLE_ART[type];
	const [labelX, labelY, labelWidth, labelHeight] = label;
	const middleX = labelX + labelWidth / 2;
	const middleY = labelY + labelHeight / 2;
	const longestWord = Math.max(...name.map((word) => word.length));
	const fontSize = Math.min(17, (labelWidth - 8) / (longestWord * 0.47));
	return (
		<svg aria-label={`${type}, no photo yet`} className='cutout stock-bottle' role='img' viewBox='0 0 80 200'>
			<path d={body} fill={glass} />
			<rect fill={capColor} height={cap[3]} rx='2' width={cap[2]} x={cap[0]} y={cap[1]} />
			<rect fill={labelColor} height={labelHeight} width={labelWidth} x={labelX} y={labelY} />
			<path
				d={`M${labelX} ${labelY + 4}h${labelWidth}M${labelX} ${labelY + labelHeight - 4}h${labelWidth}`}
				stroke={labelInk}
			/>
			{emblem ? (
				<path className='emblem' d={emblem} stroke={labelInk} />
			) : (
				<text dominantBaseline='central' fill={labelInk} fontSize={fontSize} textAnchor='middle'>
					{name.map((word, index) => (
						<tspan key={word} x={middleX} y={middleY + (index - (name.length - 1) / 2) * fontSize}>
							{word}
						</tspan>
					))}
				</text>
			)}
			<path
				className='glint'
				d={`M${labelX + 5} ${labelY - 5}v-12M${labelX + 5} ${labelY + labelHeight + 5}v6`}
			/>
		</svg>
	);
}
