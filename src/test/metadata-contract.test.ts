import { describe, expect, it } from 'vitest';
import { finalizeDraft, queueMetadataInput } from '@/lib/metadata-contract';
const generated = { titleEn:'Studio session', titleAr:'جلسة استوديو', descriptionEn:'Neutral description.', descriptionAr:'وصف محايد.', category:'drama' as const, additionalCategories:['drama','music'] as ('drama'|'music')[], tags:['one'], safety:'needs_review' as const, evidenceNote:'Filename only.' };
describe('metadata drafts', () => {
  it('keeps optional tags disabled by default', () => { expect(queueMetadataInput.parse({ ids:['cf-a'] }).tagsEnabled).toBe(false); expect(finalizeDraft(generated,{duration:null,quality:null},false,'provider-filename','m').tags).toEqual([]); });
  it('keeps unmeasured duration and quality unknown', () => { const d=finalizeDraft(generated,{duration:null,quality:null},false,'provider-filename','m'); expect(d.duration).toBeNull(); expect(d.quality).toBeNull(); });
  it('uses measured media values, not model output', () => { const d=finalizeDraft(generated,{duration:'12:04',quality:'1080p'},true,'video','m'); expect([d.duration,d.quality,d.tags]).toEqual(['12:04','1080p',['one']]); });
  it('does not repeat the primary category', () => { expect(finalizeDraft(generated,{duration:null,quality:null},false,'video','m').additionalCategories).toEqual(['music']); });
  it('limits one bulk request to 100 videos', () => { expect(() => queueMetadataInput.parse({ ids:Array.from({length:101},(_,i)=>`cf-${i}`) })).toThrow(); });
});
