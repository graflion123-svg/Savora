import { z } from 'zod';

export type SupportedLocale = 'uz' | 'ru';

export const SUPPORTED_LOCALES: SupportedLocale[] = ['uz', 'ru'];

export const UZ_PHONE_REGEX = /^\+998(20|33|50|55|70|71|77|88|90|91|93|94|95|97|98|99)\d{7}$/;

export function normalizeUzPhone(input: string): string {
  const digits = input.replace(/\D/g, '');
  if (digits.startsWith('998') && digits.length === 12) {
    return `+${digits}`;
  }
  if (digits.length === 9) {
    return `+998${digits}`;
  }
  return input.trim();
}

export const uzPhoneSchema = z
  .string()
  .transform(normalizeUzPhone)
  .refine((val) => /^\+998\d{9}$/.test(val), {
    message: 'Phone number must be a valid Uzbekistan number (+998XXXXXXXXX)',
  });

export const MARKETPLACE_CATEGORIES = [
  {
    slug: 'clothing',
    nameEn: 'Clothing',
    nameUz: 'Kiyim-kechak',
    nameRu: 'Одежда',
    icon: 'shirt',
    sortOrder: 1,
  },
  {
    slug: 'electronics',
    nameEn: 'Electronics',
    nameUz: 'Elektronika',
    nameRu: 'Электроника',
    icon: 'smartphone',
    sortOrder: 2,
  },
  {
    slug: 'cosmetics',
    nameEn: 'Cosmetics',
    nameUz: 'Kosmetika',
    nameRu: 'Косметика',
    icon: 'sparkles',
    sortOrder: 3,
  },
  {
    slug: 'accessories',
    nameEn: 'Accessories',
    nameUz: 'Aksessuarlar',
    nameRu: 'Аксессуары',
    icon: 'watch',
    sortOrder: 4,
  },
  {
    slug: 'shoes',
    nameEn: 'Shoes',
    nameUz: 'Oyoq kiyimlar',
    nameRu: 'Обувь',
    icon: 'footprints',
    sortOrder: 5,
  },
  {
    slug: 'home-furniture',
    nameEn: 'Home and furniture',
    nameUz: 'Uy va mebel',
    nameRu: 'Дом и мебель',
    icon: 'sofa',
    sortOrder: 6,
  },
  {
    slug: 'sports',
    nameEn: 'Sports',
    nameUz: 'Sport',
    nameRu: 'Спорт',
    icon: 'dumbbell',
    sortOrder: 7,
  },
  {
    slug: 'childrens-products',
    nameEn: "Children's products",
    nameUz: 'Bolalar mahsulotlari',
    nameRu: 'Детские товары',
    icon: 'baby',
    sortOrder: 8,
  },
  {
    slug: 'other',
    nameEn: 'Other',
    nameUz: 'Boshqalar',
    nameRu: 'Другое',
    icon: 'package',
    sortOrder: 9,
  },
] as const;

export const UZBEKISTAN_REGIONS = [
  'Tashkent City',
  'Tashkent Region',
  'Samarkand',
  'Bukhara',
  'Fergana',
  'Andijan',
  'Namangan',
  'Kashkadarya',
  'Surkhandarya',
  'Khorezm',
  'Navoi',
  'Jizzakh',
  'Syrdarya',
  'Karakalpakstan',
] as const;

export function formatUZS(amount: number | string, locale: SupportedLocale = 'uz'): string {
  const numeric = typeof amount === 'string' ? Number(amount) : amount;
  if (!Number.isFinite(numeric)) return locale === 'ru' ? '0 сум' : "0 so'm";
  const formatted = new Intl.NumberFormat('ru-RU', {
    maximumFractionDigits: 0,
  }).format(Math.round(numeric));
  const suffix = locale === 'ru' ? 'сум' : "so'm";
  return `${formatted} ${suffix}`;
}
