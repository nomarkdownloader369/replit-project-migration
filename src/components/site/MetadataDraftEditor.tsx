import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { categoryIds, type MetadataDraft, type metadataFields } from '@/lib/metadata-contract';

export function MetadataDraftEditor({ field, value, onChange }: { field: typeof metadataFields[number]; value: MetadataDraft; onChange: (value: MetadataDraft) => void }) {
  if (field === 'duration' || field === 'quality') return <p className="text-sm">{value[field] ?? 'Unknown — needs verification'}</p>;
  if (field === 'category') return <Select value={value.category} onValueChange={category => {
    const valid = categoryIds.find(item => item === category);
    if (valid) onChange({ ...value, category: valid });
  }}><SelectTrigger aria-label="Edit primary category"><SelectValue /></SelectTrigger><SelectContent>{categoryIds.map(category => <SelectItem key={category} value={category}>{category}</SelectItem>)}</SelectContent></Select>;
  if (field === 'additionalCategories') return <div className="flex flex-wrap gap-2">{categoryIds.filter(category => category !== value.category).map(category => <label key={category} className="flex items-center gap-1 text-xs"><input type="checkbox" checked={value.additionalCategories.includes(category)} onChange={event => onChange({ ...value, additionalCategories: event.target.checked ? [...value.additionalCategories, category].slice(0, 3) : value.additionalCategories.filter(item => item !== category) })} />{category}</label>)}</div>;
  if (field === 'tags') return <Input aria-label="Edit tags" value={value.tags.join(', ')} onChange={event => onChange({ ...value, tags: event.target.value.split(',').map(tag => tag.trim()).filter(Boolean) })} />;
  if (field === 'descriptionEn' || field === 'descriptionAr') return <Textarea aria-label={`Edit ${field}`} dir="auto" value={value[field]} maxLength={1000} onChange={event => onChange({ ...value, [field]: event.target.value })} />;
  return <Input aria-label={`Edit ${field}`} dir="auto" value={value[field]} maxLength={160} onChange={event => onChange({ ...value, [field]: event.target.value })} />;
}
