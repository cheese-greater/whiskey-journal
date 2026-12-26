import { type InputHTMLAttributes, type ReactNode, useId, useState } from 'react';

import {
	type KnownNames,
	type Whiskey,
	WHISKEY_TYPES,
	type WhiskeyDetails,
	type WhiskeyType
} from '../../shared/types';
import { useLoad } from '../api';
import { autofillProps, NO_AUTOFILL } from '../autofill';
import { CountryField } from './CountryField';
import { KnownNameField } from './KnownNameField';

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
	hint?: string;
	label: string;
}

export function Field({ autoComplete, hint, label, ...inputProps }: FieldProps) {
	const id = useId();
	return (
		<div className='field'>
			<label htmlFor={id}>{label}</label>
			<input {...autofillProps(autoComplete)} aria-describedby={hint && `${id}-hint`} id={id} {...inputProps} />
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
				{...NO_AUTOFILL}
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
			<select {...NO_AUTOFILL} id={id} onChange={(event) => onChange(event.target.value)} value={value}>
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
			<textarea {...NO_AUTOFILL} defaultValue={defaultValue} id={id} maxLength={1000} name='note' rows={3} />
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
	const { data: known } = useLoad<KnownNames>('/whiskeys/known-names');
	return (
		<>
			<div className='field-names'>
				<Field
					defaultValue={whiskey?.name ?? initialName}
					autoComplete='whiskey-name'
					label='Whiskey name'
					maxLength={120}
					name='bottle'
					onChange={(event) => onNameChange?.(event.target.value)}
					required
				/>
				<KnownNameField
					defaultValue={whiskey?.distillery}
					knownNames={known?.distilleries}
					label='Distillery'
					maxLength={100}
					name='maker'
					required
				/>
			</div>
			{children}
			{withType && <TypeField defaultValue={whiskey?.type} />}
			<div className='field-row'>
				<CountryField defaultValue={whiskey?.country} />
				<KnownNameField
					autoComplete='whiskey-region'
					className='region'
					defaultValue={whiskey?.region}
					knownNames={known?.regions}
					label='Region (optional)'
					maxLength={60}
					name='area'
				/>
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
		country: text('origin'),
		distillery: text('maker'),
		name: text('bottle'),
		region: text('area'),
		type: readType(form)
	};
}

export function hasChanges(details: WhiskeyDetails, whiskey: Whiskey): boolean {
	const fields = Object.keys(details) as (keyof WhiskeyDetails)[];
	return fields.some((field) => (details[field] || null) !== (whiskey[field] || null));
}
