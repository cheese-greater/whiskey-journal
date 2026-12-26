import { type ChangeEvent, type InputHTMLAttributes, type ReactNode, useEffect, useId, useMemo, useState } from 'react';

import { type Whiskey, WHISKEY_TYPES, type WhiskeyDetails, type WhiskeyType } from '../../shared/types';

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
	hint?: string;
	label: string;
}

export function Field({ hint, label, ...inputProps }: FieldProps) {
	const id = useId();
	return (
		<div className='field'>
			<label htmlFor={id}>{label}</label>
			<input aria-describedby={hint && `${id}-hint`} id={id} {...inputProps} />
			{hint && (
				<small className='hint' id={`${id}-hint`}>
					{hint}
				</small>
			)}
		</div>
	);
}

export function TypeField({ defaultValue, hint }: { defaultValue?: WhiskeyType | null; hint?: string }) {
	const id = useId();
	return (
		<div className='field'>
			<label htmlFor={id}>Type</label>
			<select
				aria-describedby={hint && `${id}-hint`}
				defaultValue={defaultValue ?? ''}
				id={id}
				name='type'
				required
			>
				{/* An empty value makes the browser insist on a real choice. */}
				<option disabled value=''>
					Choose a type
				</option>
				{WHISKEY_TYPES.map((type) => (
					<option key={type}>{type}</option>
				))}
			</select>
			{hint && (
				<small className='hint' id={`${id}-hint`}>
					{hint}
				</small>
			)}
		</div>
	);
}

function readType(form: FormData): WhiskeyType | null {
	return WHISKEY_TYPES.find((type) => type === form.get('type')) ?? null;
}

interface PickerProps {
	label: string;
	onChange: (value: string) => void;
	options: { label: string; value: string }[];
	value: string;
}

export function Picker({ label, onChange, options, value }: PickerProps) {
	const id = useId();
	return (
		<div className='field'>
			<label htmlFor={id}>{label}</label>
			<select id={id} onChange={(event) => onChange(event.target.value)} value={value}>
				{options.map((option) => (
					<option key={option.value} value={option.value}>
						{option.label}
					</option>
				))}
			</select>
		</div>
	);
}

export function NoteField({ defaultValue }: { defaultValue?: string }) {
	const id = useId();
	return (
		<div className='field'>
			<label htmlFor={id}>Why it's a favorite (optional)</label>
			<textarea defaultValue={defaultValue} id={id} maxLength={1000} name='note' rows={3} />
		</div>
	);
}

function usePhotoChoice(onChange: (file: File | null) => void) {
	const [file, setFile] = useState<File | null>(null);
	const previewUrl = useMemo(() => file && URL.createObjectURL(file), [file]);
	useEffect(
		() => () => {
			if (previewUrl) URL.revokeObjectURL(previewUrl);
		},
		[previewUrl]
	);
	const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
		const chosen = event.target.files?.[0] ?? null;
		setFile(chosen);
		onChange(chosen);
	};
	return { handleChange, previewUrl };
}

interface PhotoFieldProps {
	hasPhoto: boolean;
	onChange: (file: File | null) => void;
}

export function PhotoField({ hasPhoto, onChange }: PhotoFieldProps) {
	const label = hasPhoto ? 'Suggest a better photo of the bottle (optional)' : 'Photo of the bottle (optional)';
	const { handleChange, previewUrl } = usePhotoChoice(onChange);
	return (
		<>
			<Field
				accept='image/*'
				hint='Show just the bottle: the whole thing, upright, label facing you. Everyone sees this picture, and if several people send one, an admin picks the best and the rest are deleted.'
				label={label}
				onChange={handleChange}
				type='file'
			/>
			{previewUrl && <img alt='Your chosen photo' className='photo-preview' src={previewUrl} />}
		</>
	);
}

interface PhotoLineProps extends PhotoFieldProps {
	pendingPhotoUrl: string | null;
}

// The one-line version for the edit panel, where the bottle's picture is already on screen.
export function PhotoLine({ hasPhoto, onChange, pendingPhotoUrl }: PhotoLineProps) {
	const id = useId();
	const { handleChange, previewUrl } = usePhotoChoice(onChange);
	const shownUrl = previewUrl ?? pendingPhotoUrl;
	const status = previewUrl
		? 'This will be sent when you save.'
		: pendingPhotoUrl
			? 'You sent this one. An admin will pick which photo the bottle keeps.'
			: 'Just the bottle, upright, label facing you. An admin picks the best.';
	return (
		<div className='photo-line'>
			{shownUrl && <img alt='The bottle photo you chose' src={shownUrl} />}
			<label className='quiet'>
				{shownUrl ? 'Change bottle photo' : hasPhoto ? 'Suggest a better bottle photo' : 'Add a bottle photo'}
				<input
					accept='image/*'
					aria-describedby={`${id}-status`}
					className='visually-hidden'
					onChange={handleChange}
					type='file'
				/>
			</label>
			<small className='hint' id={`${id}-status`}>
				{status}
			</small>
		</div>
	);
}

// US proof is twice the ABV. Rounding hides floating point noise such as 62.349999.
function scaleStrength(value: string, factor: number): string {
	return value && String(Number((Number(value) * factor).toFixed(3)));
}

// Filling in either box calculates the other. Only the ABV has a name, so only the ABV is saved.
function StrengthFields({ initialAbv }: { initialAbv: number | null }) {
	const [abv, setAbv] = useState(String(initialAbv ?? ''));
	const [proof, setProof] = useState(scaleStrength(abv, 2));
	return (
		<div className='field-pair'>
			<Field
				label='ABV % (optional)'
				max={100}
				min={0}
				name='abv'
				onChange={(event) => {
					setAbv(event.target.value);
					setProof(scaleStrength(event.target.value, 2));
				}}
				step='any'
				type='number'
				value={abv}
			/>
			<Field
				label='Proof (optional)'
				max={200}
				min={0}
				onChange={(event) => {
					setProof(event.target.value);
					setAbv(scaleStrength(event.target.value, 0.5));
				}}
				step='any'
				type='number'
				value={proof}
			/>
		</div>
	);
}

export const ADMIN_CHANGES_NOTE = "An admin may adjust a bottle's details to match the rest of the database.";

interface DetailFieldsProps {
	// Shown right under the name.
	children?: ReactNode;
	initialName?: string;
	onNameChange?: (name: string) => void;
	whiskey?: Whiskey;
	withType?: boolean;
}

export function DetailFields({ children, initialName, onNameChange, whiskey, withType = true }: DetailFieldsProps) {
	return (
		<>
			<div className='field-names'>
				<Field
					defaultValue={whiskey?.name ?? initialName}
					label='Whiskey name'
					maxLength={120}
					name='name'
					onChange={(event) => onNameChange?.(event.target.value)}
					required
				/>
				<Field
					defaultValue={whiskey?.distillery}
					label='Distillery'
					maxLength={100}
					name='distillery'
					required
				/>
			</div>
			{children}
			{withType && <TypeField defaultValue={whiskey?.type} />}
			<div className='field-row'>
				<Field defaultValue={whiskey?.country ?? ''} label='Country (optional)' maxLength={60} name='country' />
				<Field defaultValue={whiskey?.region ?? ''} label='Region (optional)' maxLength={60} name='region' />
			</div>
			<div className='field-row'>
				<Field
					defaultValue={whiskey?.batch ?? ''}
					label='Batch or year (optional)'
					maxLength={40}
					name='batch'
				/>
				<Field
					defaultValue={whiskey?.age ?? ''}
					label='Age in years (optional)'
					max={100}
					min={0}
					name='age'
					type='number'
				/>
				<StrengthFields initialAbv={whiskey?.abv ?? null} />
			</div>
		</>
	);
}

export function readDetails(form: FormData): WhiskeyDetails {
	const text = (name: string) => String(form.get(name) ?? '').trim();
	const number = (name: string) => (text(name) ? Number(text(name)) : null);
	return {
		abv: number('abv'),
		age: number('age'),
		batch: text('batch'),
		country: text('country'),
		distillery: text('distillery'),
		name: text('name'),
		region: text('region'),
		type: readType(form)
	};
}

export function hasChanges(details: WhiskeyDetails, whiskey: Whiskey): boolean {
	const fields = Object.keys(details) as (keyof WhiskeyDetails)[];
	return fields.some((field) => (details[field] || null) !== (whiskey[field] || null));
}
