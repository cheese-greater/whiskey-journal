import {
	type Dispatch,
	type KeyboardEvent,
	type PointerEvent,
	type SetStateAction,
	useEffect,
	useId,
	useRef
} from 'react';

import { useAction } from '../api';
import { NO_AUTOFILL } from '../autofill';
import { fillFrame, FRAME, type Framing, MAX_ZOOM, MIN_ZOOM, moveTo, type Size, WHOLE_PHOTO, zoomTo } from '../framing';
import { drawPhoto, type PhotoDraft, removeBackground } from '../photo';

const ARROW_STEPS: Record<string, [number, number]> = {
	ArrowDown: [0, 0.02],
	ArrowLeft: [-0.02, 0],
	ArrowRight: [0.02, 0],
	ArrowUp: [0, -0.02]
};

interface Point {
	x: number;
	y: number;
}

// The middle of the fingers on the photo, and how far apart they are.
function measureTouch(points: Point[]) {
	const [first, second = first] = points;
	return {
		spread: Math.hypot(first.x - second.x, first.y - second.y),
		x: (first.x + second.x) / 2,
		y: (first.y + second.y) / 2
	};
}

interface PhotoFramerProps {
	onChange: Dispatch<SetStateAction<PhotoDraft | null>>;
	photo: PhotoDraft;
}

export function PhotoFramer({ onChange, photo }: PhotoFramerProps) {
	const id = useId();
	const { error, isBusy, run } = useAction();
	const canvas = useRef<HTMLCanvasElement>(null);
	const pointers = useRef(new Map<number, Point>());
	useEffect(() => {
		const drawing = canvas.current?.getContext('2d');
		if (drawing) drawPhoto(drawing, photo);
	}, [photo]);

	const reframe = (change: (image: Size, framing: Framing) => Framing) =>
		onChange((current) => current && { ...current, framing: change(current.image, current.framing) });
	const moveBy = (x: number, y: number) =>
		reframe((image, framing) => moveTo(image, { ...framing, x: framing.x + x, y: framing.y + y }));

	const cutOut = () =>
		run(async () => {
			const cutout = await removeBackground(photo);
			// Leaves things alone if another photo was chosen in the meantime.
			onChange((current) => (current?.image === photo.image ? cutout : current));
		});

	const startDrag = (event: PointerEvent<HTMLCanvasElement>) => {
		if (pointers.current.size === 2) return;
		event.currentTarget.setPointerCapture(event.pointerId);
		pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
	};
	const drag = (event: PointerEvent<HTMLCanvasElement>) => {
		if (!pointers.current.has(event.pointerId)) return;
		const before = measureTouch([...pointers.current.values()]);
		pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
		const after = measureTouch([...pointers.current.values()]);
		const { height, width } = event.currentTarget.getBoundingClientRect();
		moveBy((after.x - before.x) / width, (after.y - before.y) / height);
		if (before.spread && after.spread) {
			reframe((image, framing) => zoomTo(image, framing, (framing.zoom * after.spread) / before.spread));
		}
	};
	const endDrag = (event: PointerEvent<HTMLCanvasElement>) => pointers.current.delete(event.pointerId);
	const nudge = (event: KeyboardEvent) => {
		const step = ARROW_STEPS[event.key];
		if (!step) return;
		event.preventDefault();
		moveBy(...step);
	};

	return (
		<div className='framer'>
			<div className='framer-window'>
				<canvas
					aria-describedby={`${id}-hint`}
					aria-label='Bottle photo position'
					height={FRAME.height}
					onKeyDown={nudge}
					onLostPointerCapture={endDrag}
					onPointerDown={startDrag}
					onPointerMove={drag}
					ref={canvas}
					role='application'
					tabIndex={0}
					width={FRAME.width}
				/>
			</div>
			<div className='framer-tools'>
				<p className='hint' id={`${id}-hint`}>
					Drag the photo to move it, or use the arrow keys. Zoom in to crop, or out to add space around the
					bottle. Keep it inside the arch and above the dashed circle, where the rank badge goes. The dimmed
					corners are saved too, and show in lists.
				</p>
				<label htmlFor={`${id}-zoom`}>Zoom</label>
				{/* Doubling the zoom always takes the same distance on the slider. */}
				<input
					{...NO_AUTOFILL}
					aria-valuetext={`${Math.round(photo.framing.zoom * 100)}%`}
					id={`${id}-zoom`}
					max={Math.log2(MAX_ZOOM)}
					min={Math.log2(MIN_ZOOM)}
					onChange={(event) => {
						const zoom = 2 ** Number(event.target.value);
						reframe((image, framing) => zoomTo(image, framing, zoom));
					}}
					step='any'
					type='range'
					value={Math.log2(photo.framing.zoom)}
				/>
				<div className='actions'>
					<button className='quiet' onClick={() => reframe(() => WHOLE_PHOTO)} type='button'>
						Whole photo
					</button>
					<button className='quiet' onClick={() => reframe(fillFrame)} type='button'>
						Fill the frame
					</button>
					{photo.original ? (
						<button className='quiet' onClick={() => onChange(photo.original!)} type='button'>
							Put the background back
						</button>
					) : (
						photo.fill && (
							<button className='quiet' disabled={isBusy} onClick={cutOut} type='button'>
								{isBusy ? 'Removing background...' : 'Remove background'}
							</button>
						)
					)}
				</div>
				{error && <p role='alert'>{error}</p>}
			</div>
		</div>
	);
}
