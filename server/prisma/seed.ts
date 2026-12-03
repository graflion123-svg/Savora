import { PrismaClient } from '@prisma/client';
import { MARKETPLACE_CATEGORIES, ROLE_PERMISSIONS, ROLES } from '@savat/shared';
import { hashPassword } from '../src/utils/password';

const prisma = new PrismaClient();

async function seed() {
  console.log('[Seed] Initializing Savat.uz PostgreSQL database...');

  // 1. Seed Roles & Permissions
  const roleEntries = Object.entries(ROLE_PERMISSIONS);
  for (const [name, permissions] of roleEntries) {
    await prisma.role.upsert({
      where: { name },
      update: { permissions },
      create: {
        name,
        description: `${name} platform role`,
        permissions,
      },
    });
  }

  // 2. Seed Uzbekistan Marketplace Categories
  for (const cat of MARKETPLACE_CATEGORIES) {
    await prisma.category.upsert({
      where: { slug: cat.slug },
      update: {
        nameEn: cat.nameEn,
        nameUz: cat.nameUz,
        nameRu: cat.nameRu,
        icon: cat.icon,
        sortOrder: cat.sortOrder,
      },
      create: {
        slug: cat.slug,
        nameEn: cat.nameEn,
        nameUz: cat.nameUz,
        nameRu: cat.nameRu,
        icon: cat.icon,
        sortOrder: cat.sortOrder,
      },
    });
  }

  // 3. Seed Platform Settings
  const defaultSettings = [
    { key: 'platform_commission_percent', value: { rate: 5 } },
    {
      key: 'subscription_plans',
      value: {
        FREE: { monthlyPriceUzs: 0, maxProducts: 25, maxVideosPerWeek: 5 },
        PRO: { monthlyPriceUzs: 199000, maxProducts: 1000, maxVideosPerWeek: 100 },
      },
    },
    { key: 'supported_currencies', value: ['UZS'] },
  ];

  for (const s of defaultSettings) {
    await prisma.platformSetting.upsert({
      where: { key: s.key },
      update: {},
      create: { key: s.key, value: s.value as object },
    });
  }

  const adminRole = await prisma.role.findUniqueOrThrow({ where: { name: ROLES.ADMIN } });
  const customerRole = await prisma.role.findUniqueOrThrow({ where: { name: ROLES.CUSTOMER } });
  const sellerRole = await prisma.role.findUniqueOrThrow({ where: { name: ROLES.SELLER } });

  // 4. Seed Default Admin Account
  const adminPassword = await hashPassword('Admin1234!');
  const admin = await prisma.user.upsert({
    where: { username: 'admin' },
    update: {},
    create: {
      fullName: 'Sardorbek Karimov',
      username: 'admin',
      phone: '+998901000001',
      email: 'admin@savat.uz',
      passwordHash: adminPassword,
      phoneVerified: true,
      preferredLanguage: 'uz',
      userRoles: {
        create: [{ roleId: adminRole.id }, { roleId: customerRole.id }],
      },
    },
  });

  // 5. Seed Sample Verified Seller + Store ("tashkent.style")
  const sellerPassword = await hashPassword('Seller1234!');
  const sellerUser = await prisma.user.upsert({
    where: { username: 'tashkent_style' },
    update: {},
    create: {
      fullName: 'Madina Alimova',
      username: 'tashkent_style',
      phone: '+998901234567',
      email: 'madina@tashkentstyle.uz',
      passwordHash: sellerPassword,
      phoneVerified: true,
      preferredLanguage: 'uz',
      userRoles: {
        create: [{ roleId: customerRole.id }, { roleId: sellerRole.id }],
      },
    },
  });

  const existingSellerProfile = await prisma.sellerProfile.findUnique({
    where: { userId: sellerUser.id },
  });

  if (!existingSellerProfile) {
    const sp = await prisma.sellerProfile.create({
      data: {
        userId: sellerUser.id,
        businessName: 'Tashkent Style Studio MCHJ',
        approvalStatus: 'APPROVED',
        approvedAt: new Date(),
        approvedBy: admin.id,
        subscriptionPlan: 'PRO',
      },
    });

    const store = await prisma.store.create({
      data: {
        sellerProfileId: sp.id,
        name: 'Tashkent Style Studio',
        username: 'tashkentstyle',
        description:
          'Curated modest fashion, linen coats, and everyday essentials crafted in Tashkent. Same-day courier across Tashkent.',
        contactPhone: '+998901234567',
        telegramHandle: '@tashkentstyle_uz',
        instagramHandle: '@tashkentstyle.uz',
        region: 'Tashkent City',
        address: 'Chilonzor 9, Bunyodkor Ave, Tashkent',
        deliveryInfo: 'Tashkent same-day 25,000 UZS · Regions via BTS 2-3 days',
        workingHours: '09:00 - 21:00 (Mon-Sun)',
        status: 'ACTIVE',
        isVerified: true,
        isFeatured: true,
        ratingAvg: 4.9,
        ratingCount: 42,
        followerCount: 1280,
      },
    });

    await prisma.storeVerification.create({
      data: {
        storeId: store.id,
        phoneStatus: 'APPROVED',
        identityStatus: 'APPROVED',
        businessStatus: 'APPROVED',
        reviewedBy: admin.id,
        reviewedAt: new Date(),
      },
    });

    await prisma.subscription.create({
      data: {
        sellerProfileId: sp.id,
        plan: 'PRO',
        status: 'ACTIVE',
        priceUzs: 199000,
      },
    });

    // 6. Seed Second Verified Store (empty catalog for user testing)
    const techUser = await prisma.user.upsert({
      where: { username: 'malika_tech' },
      update: {},
      create: {
        fullName: 'Jasur Toshmatov',
        username: 'malika_tech',
        phone: '+998935554433',
        email: 'jasur@malikatech.uz',
        passwordHash: sellerPassword,
        phoneVerified: true,
        preferredLanguage: 'ru',
        userRoles: {
          create: [{ roleId: customerRole.id }, { roleId: sellerRole.id }],
        },
      },
    });

    const techSp = await prisma.sellerProfile.create({
      data: {
        userId: techUser.id,
        businessName: 'Malika Tech Electronics',
        approvalStatus: 'APPROVED',
        approvedAt: new Date(),
        approvedBy: admin.id,
        subscriptionPlan: 'FREE',
      },
    });

    const techStore = await prisma.store.create({
      data: {
        sellerProfileId: techSp.id,
        name: 'Malika Tech Zone',
        username: 'malikatech',
        description: 'Official smartphones, wireless earbuds, and accessories with warranty in Tashkent.',
        contactPhone: '+998935554433',
        region: 'Tashkent City',
        address: 'Malika Bazaar, B-14, Tashkent',
        deliveryInfo: 'Free Tashkent delivery over 1,000,000 UZS',
        workingHours: '10:00 - 20:00',
        status: 'ACTIVE',
        isVerified: true,
        ratingAvg: 4.8,
        ratingCount: 31,
        followerCount: 840,
      },
    });

    await prisma.storeVerification.create({
      data: {
        storeId: techStore.id,
        phoneStatus: 'APPROVED',
        identityStatus: 'APPROVED',
        businessStatus: 'PENDING',
      },
    });
  }

  // 7. Seed Sample Customer
  const customerPassword = await hashPassword('Customer1234!');
  await prisma.user.upsert({
    where: { username: 'aziz_buyer' },
    update: {},
    create: {
      fullName: 'Azizbek Rahimov',
      username: 'aziz_buyer',
      phone: '+998977771122',
      email: 'aziz@example.uz',
      passwordHash: customerPassword,
      phoneVerified: true,
      preferredLanguage: 'uz',
      userRoles: {
        create: [{ roleId: customerRole.id }],
      },
    },
  });

  console.log('[Seed] Done.');
}

seed()
  .catch((err) => {
    console.error('[Seed] Error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
