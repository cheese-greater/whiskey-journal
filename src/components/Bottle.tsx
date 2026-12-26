import { useState } from 'react';

import type { Whiskey } from '../../shared/types';
import { findEdgeColor } from '../photo';
import { StockBottle } from './StockBottle';

// For places that need one string, such as alt text and confirmations.
export function fullName(whiskey: Pick<Whiskey, 'batch' | 'name'>): string {
	return [whiskey.name, whiskey.batch].filter(Boolean).join(' ');
}

export function WhiskeyName({ whiskey }: { whiskey: Pick<Whiskey, 'batch' | 'name'> }) {
	return (
		<>
			{whiskey.name}
			{whiskey.batch && <span className='batch'> {whiskey.batch}</span>}
		</>
	);
}

export function describeWhiskey(whiskey: Whiskey): string {
	return [
		whiskey.type,
		whiskey.region ?? whiskey.country,
		whiskey.age && `${whiskey.age} years`,
		whiskey.abv && `${whiskey.abv}% ABV`
	]
		.filter(Boolean)
		.join(', ');
}

// Catalog images are cut-out bottles on a plain background; members send real photos.
export function isMemberPhoto(url: string | null): boolean {
	return !!url?.startsWith('/api/');
}

export function Bottle({ whiskey }: { whiskey: Whiskey }) {
	const [failedUrl, setFailedUrl] = useState<string | null>(null);
	const [edge, setEdge] = useState<{ color: string | null; url: string } | null>(null);
	const { imageUrl } = whiskey;
	if (imageUrl && imageUrl !== failedUrl) {
		return (
			<div
				className='alcove'
				style={edge?.url === imageUrl && edge.color ? { background: edge.color } : undefined}
			>
				<img
					alt={`Bottle of ${fullName(whiskey)}`}
					className='bottle-image'
					loading='lazy'
					onError={() => setFailedUrl(imageUrl)}
					onLoad={(event) => {
						// Browsers do not let pages read pictures from other sites, such as the catalog's cut-outs.
						if (isMemberPhoto(imageUrl)) {
							setEdge({ color: findEdgeColor(event.currentTarget), url: imageUrl });
						}
					}}
					src={imageUrl}
				/>
			</div>
		);
	}
	return (
		<div className='alcove'>
			<StockBottle type={whiskey.type} />
		</div>
	);
}

export function BarrelHead({ rank }: { rank: number }) {
	return (
		<span className='barrel-head'>
			<span className='visually-hidden'>Number </span>
			{rank}
		</span>
	);
}
