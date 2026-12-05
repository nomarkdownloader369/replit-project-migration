import { z } from 'zod';
export const metadataFields = ['titleEn','titleAr','descriptionEn','descriptionAr','category','additionalCategories','duration','quality','tags'] as const;
export const categoryIds = ['action','drama','thriller','horror','documentary','music','sports','classic'] as const;
export const generatedMetadataSchema = z.object({
  titleEn: z.string().trim().min(1).max(160), titleAr: z.string().trim().min(1).max(160),
  descriptionEn: z.string().trim().max(1000), descriptionAr: z.string().trim().max(1000),
  category: z.enum(categoryIds), additionalCategories: z.array(z.enum(categoryIds)).max(3),
  tags: z.array(z.string().trim().min(1).max(40)).max(10),
  safety: z.enum(['needs_review','blocked']), evidenceNote: z.string().max(500),
});
export const draftSchema = generatedMetadataSchema.extend({
  duration: z.string().nullable(), quality: z.enum(['480p','720p','1080p','1440p','2160p']).nullable(),
  analysisMethod: z.enum(['video','provider-thumbnail','provider-filename']), model: z.string(), generatedAt: z.string(),
});
export type MetadataDraft = z.infer<typeof draftSchema>;
export const editableMetadataSchema = generatedMetadataSchema.omit({ safety: true, evidenceNote: true });
export function finalizeDraft(generated: z.infer<typeof generatedMetadataSchema>, measured: { duration: string | null; quality: MetadataDraft['quality'] }, tagsEnabled: boolean, method: MetadataDraft['analysisMethod'], model: string): MetadataDraft {
  return { ...generated, additionalCategories: [...new Set(generated.additionalCategories)].filter(c => c !== generated.category), tags: tagsEnabled ? generated.tags : [], duration: measured.duration, quality: measured.quality, analysisMethod: method, model, generatedAt: new Date().toISOString() };
}
export const queueMetadataInput = z.object({ ids: z.array(z.string().min(1).max(200)).min(1).max(100), fields: z.array(z.enum(metadataFields)).min(1).default(metadataFields.filter(f => f !== 'tags')), tagsEnabled: z.boolean().default(false), regenerate: z.boolean().default(false) });
