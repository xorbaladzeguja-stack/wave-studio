import { MODULAR_EFFECTS } from '../effects/registry';
import type { EffectCategory } from '../effects/types';
import type { LayerType } from '../types/visualizer';

export interface VisualizerCatalogItem {
  type: LayerType;
  label: string;
  shortDesc: string;
  category: EffectCategory;
  isClassic: boolean;
}

export const CLASSIC_VISUALIZER_CATALOG: VisualizerCatalogItem[] = [
  {
    type: 'circle',
    label: 'წრიული სპექტრი',
    shortDesc: 'კლასიკური NCS სტილის წრიული სხივები',
    category: 'spectrum',
    isClassic: true,
  },
  {
    type: 'mountain',
    label: 'მთის სპექტრი + პლეერი',
    shortDesc: 'თეთრი სილუეტი, საბაზისო ხაზი და მინი-პლეერი',
    category: 'spectrum',
    isClassic: true,
  },
  {
    type: 'mountainLines',
    label: 'ხაზოვანი სპექტრი + პლეერი',
    shortDesc: 'მთის სილუეტის ვერტიკალური ხაზები + პლეერი',
    category: 'spectrum',
    isClassic: true,
  },
  {
    type: 'equalizer',
    label: 'ცენტრალური ეკვალაიზერი',
    shortDesc: 'ცენტრალური ღერძიდან ორმხრივი ბარები',
    category: 'spectrum',
    isClassic: true,
  },
  {
    type: 'heart',
    label: 'გულის სპექტრი',
    shortDesc: 'გულის ფორმაზე აწყობილი სიმეტრიული სპექტრი',
    category: 'spectrum',
    isClassic: true,
  },
  {
    type: 'spectrum',
    label: 'აუდიო სპექტრი',
    shortDesc: 'სარკისებრი ან ზევით მიმართული ბარები',
    category: 'spectrum',
    isClassic: true,
  },
  {
    type: 'ribbon',
    label: 'ტალღისებრი სპექტრი',
    shortDesc: 'შევსებული მრავალფენიანი სინუს-ტალღა',
    category: 'spectrum',
    isClassic: true,
  },
  {
    type: 'bars',
    label: 'ბარები',
    shortDesc: 'კლასიკური ვერტიკალური ბარები ქვემოდან',
    category: 'spectrum',
    isClassic: true,
  },
  {
    type: 'wave',
    label: 'ტალღა',
    shortDesc: 'ოსცილოსკოპის რეალურ დროში მორბენალი ხაზი',
    category: 'spectrum',
    isClassic: true,
  },
  {
    type: 'particles',
    label: 'ნაწილაკები',
    shortDesc: 'ბასზე ცენტრიდან გაშლილი მანათობელი წერტილები',
    category: 'particles',
    isClassic: true,
  },
  {
    type: 'particleSpectrum',
    label: 'ნაწილაკების სპექტრი',
    shortDesc: 'მთელ ეკრანზე გაშლილი სიხშირული ველი',
    category: 'particles',
    isClassic: true,
  },
];

export const ALL_VISUALIZER_EFFECTS: VisualizerCatalogItem[] = [
  ...CLASSIC_VISUALIZER_CATALOG,
  ...MODULAR_EFFECTS.map((ef) => ({
    type: ef.type,
    label: ef.label,
    shortDesc: ef.shortDesc,
    category: ef.category,
    isClassic: false,
  })),
];

export const MEDIA_UTILITY_TYPES: LayerType[] = ['lyrics', 'text', 'logo', 'image', 'bg'];

const VISUALIZER_TYPE_SET = new Set<LayerType>(ALL_VISUALIZER_EFFECTS.map((item) => item.type));

export function isVisualizerEffectType(type: LayerType): boolean {
  return VISUALIZER_TYPE_SET.has(type);
}
