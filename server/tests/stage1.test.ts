import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import { exec } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import request from 'supertest';
import { startLocalPgServer, type LocalPgHandle } from '../src/db/local-pg';
import { generateTotpCode } from '../src/utils/totp';

const execAsync = promisify(exec);

let pgHandle: LocalPgHandle;
let app: ReturnType<(typeof import('../src/app'))['createApp']>;
let prisma: (typeof import('../src/db/prisma'))['prisma'];

describe('Stage 1: Architecture, PostgreSQL, Auth, RBAC, Customer/Seller/Admin APIs', () => {
  beforeAll(async () => {
    pgHandle = await startLocalPgServer({ port: 55432, dataDir: 'memory://' });
    process.env.DATABASE_URL = pgHandle.connectionUrl;
    process.env.NODE_ENV = 'test';

    const serverDir = path.resolve(__dirname, '..');
    await execAsync('npx prisma db push --skip-generate', {
      cwd: serverDir,
      env: { ...process.env, DATABASE_URL: pgHandle.connectionUrl },
    });
    await execAsync('npx tsx prisma/seed.ts', {
      cwd: serverDir,
      env: { ...process.env, DATABASE_URL: pgHandle.connectionUrl },
    });

    const appMod = await import('../src/app');
    const prismaMod = await import('../src/db/prisma');
    app = appMod.createApp();
    prisma = prismaMod.prisma;
  });

  afterAll(async () => {
    if (prisma) await prisma.$disconnect();
    if (pgHandle) await pgHandle.close();
  });

  it('health endpoint confirms live PostgreSQL connection', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.data.database).toBe('connected');
  });

  it('allows guests to browse categories, stores, and public store profile without auth', async () => {
    const catRes = await request(app).get('/api/catalog/categories');
    expect(catRes.status).toBe(200);
    expect(catRes.body.data.length).toBe(9);

    const storesRes = await request(app).get('/api/catalog/stores?verifiedOnly=true');
    expect(storesRes.status).toBe(200);
    expect(storesRes.body.data.items.length).toBeGreaterThanOrEqual(2);

    const publicStore = await request(app).get('/api/catalog/stores/tashkentstyle');
    expect(publicStore.status).toBe(200);
    expect(publicStore.body.data.name).toBe('Tashkent Style Studio');
    expect(Array.isArray(publicStore.body.data.products)).toBe(true);
  });

  it('supports seller product CRUD, video/post publishing, and customer Reels interactions', async () => {
    const sellerLogin = await request(app).post('/api/auth/login').send({
      identifier: 'tashkent_style',
      password: 'Seller1234!',
    });
    expect(sellerLogin.status).toBe(200);
    const sellerToken = sellerLogin.body.data.accessToken as string;

    const catsRes = await request(app).get('/api/catalog/categories');
    const firstCatId = catsRes.body.data[0].id as string;

    const createdProd = await request(app)
      .post('/api/seller/products')
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({
        title: 'Yozgi ko‘ylak',
        description: '100% paxta mato',
        priceUzs: 250000,
        discountUzs: 199000,
        categoryId: firstCatId,
        stockQty: 15,
        imageUrls: ['/uploads/sample-shirt.jpg'],
      });
    expect(createdProd.status).toBe(201);
    const productId = createdProd.body.data.id as string;

    const createdPost = await request(app)
      .post('/api/seller/posts')
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({
        type: 'VIDEO',
        caption: 'Yangi kolleksiya Reels!',
        hashtags: ['toshkent', 'yangi'],
        videoUrl: '/uploads/sample-reel.mp4',
        productId,
        status: 'PUBLISHED',
      });
    expect(createdPost.status).toBe(201);
    const postId = createdPost.body.data.id as string;

    const feedRes = await request(app).get('/api/catalog/feed?filter=reels');
    expect(feedRes.status).toBe(200);
    expect(feedRes.body.data.items.some((p: { id: string }) => p.id === postId)).toBe(true);

    const custLogin = await request(app).post('/api/auth/login').send({
      identifier: 'aziz_buyer',
      password: 'Customer1234!',
    });
    const custToken = custLogin.body.data.accessToken as string;

    const likeRes = await request(app)
      .post(`/api/social/posts/${postId}/like`)
      .set('Authorization', `Bearer ${custToken}`);
    expect(likeRes.status).toBe(200);
    expect(likeRes.body.data.liked).toBe(true);

    const commentRes = await request(app)
      .post(`/api/social/posts/${postId}/comments`)
      .set('Authorization', `Bearer ${custToken}`)
      .send({ body: 'Zo‘r mahsulot ekan!' });
    expect(commentRes.status).toBe(201);

    // Follow store & verify both customer profile follows and seller followers list
    const storeId = createdProd.body.data.storeId as string;
    const followRes = await request(app)
      .post(`/api/social/stores/${storeId}/follow`)
      .set('Authorization', `Bearer ${custToken}`);
    expect(followRes.status).toBe(200);
    expect(followRes.body.data.following).toBe(true);

    const custFollows = await request(app)
      .get('/api/users/me/follows')
      .set('Authorization', `Bearer ${custToken}`);
    expect(custFollows.status).toBe(200);
    expect(custFollows.body.data.some((f: { store: { id: string } }) => f.store.id === storeId)).toBe(true);

    const sellerFollowers = await request(app)
      .get('/api/seller/followers')
      .set('Authorization', `Bearer ${sellerToken}`);
    expect(sellerFollowers.status).toBe(200);
    expect(sellerFollowers.body.data.some((f: { user: { username: string } }) => f.user.username === 'aziz_buyer')).toBe(true);
  });

  it('registers customer, verifies phone OTP, sets up 2FA, and rotates refresh tokens', async () => {
    const reg = await request(app).post('/api/auth/register').send({
      fullName: 'Dilshod Muminov',
      username: 'dilshod_uz',
      phone: '+998909876543',
      email: 'dilshod@example.uz',
      password: 'Password123!',
      preferredLanguage: 'uz',
    });

    expect(reg.status).toBe(201);
    expect(reg.body.data.user.roles).toContain('CUSTOMER');
    const accessToken = reg.body.data.accessToken as string;
    const refreshToken = reg.body.data.refreshToken as string;

    // Phone OTP flow
    const otpReq = await request(app)
      .post('/api/auth/phone/send-otp')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(otpReq.status).toBe(200);
    const devOtp = otpReq.body.data.devOtpCode as string;
    expect(devOtp).toMatch(/^\d{6}$/);

    const otpVerify = await request(app)
      .post('/api/auth/phone/verify-otp')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ code: devOtp });
    expect(otpVerify.status).toBe(200);
    expect(otpVerify.body.data.phoneVerified).toBe(true);

    // 2FA setup + enable + login challenge
    const setup2fa = await request(app)
      .post('/api/auth/2fa/setup')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(setup2fa.status).toBe(200);
    const secret = setup2fa.body.data.secret as string;
    const totpCode = generateTotpCode(secret);

    const enable2fa = await request(app)
      .post('/api/auth/2fa/enable')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ code: totpCode });
    expect(enable2fa.status).toBe(200);

    const loginNoTotp = await request(app).post('/api/auth/login').send({
      identifier: 'dilshod_uz',
      password: 'Password123!',
    });
    expect(loginNoTotp.status).toBe(200);
    expect(loginNoTotp.body.data.requiresTwoFactor).toBe(true);

    const loginWithTotp = await request(app).post('/api/auth/login').send({
      identifier: '+998909876543',
      password: 'Password123!',
      totpCode: generateTotpCode(secret),
    });
    expect(loginWithTotp.status).toBe(200);
    expect(loginWithTotp.body.data.accessToken).toBeTruthy();

    // Refresh token rotation
    const refreshed = await request(app).post('/api/auth/refresh').send({ refreshToken });
    expect(refreshed.status).toBe(200);
    expect(refreshed.body.data.refreshToken).not.toBe(refreshToken);

    const reusedOld = await request(app).post('/api/auth/refresh').send({ refreshToken });
    expect(reusedOld.status).toBe(401);
  });

  it('enforces RBAC, seller approval gating, admin approval, and user suspension', async () => {
    // Login as seeded customer
    const custLogin = await request(app).post('/api/auth/login').send({
      identifier: 'aziz_buyer',
      password: 'Customer1234!',
    });
    expect(custLogin.status).toBe(200);
    const custToken = custLogin.body.data.accessToken as string;

    // Customer cannot access Admin panel
    const forbiddenAdmin = await request(app)
      .get('/api/admin/overview')
      .set('Authorization', `Bearer ${custToken}`);
    expect(forbiddenAdmin.status).toBe(403);

    // Customer applies to become Seller
    const applyRes = await request(app)
      .post('/api/seller/apply')
      .set('Authorization', `Bearer ${custToken}`)
      .send({
        businessName: 'Aziz Craft MCHJ',
        storeName: 'Aziz Craft',
        storeUsername: 'azizcraft',
        region: 'Samarkand',
      });
    expect(applyRes.status).toBe(201);
    const sellerProfileId = applyRes.body.data.sellerProfile.id as string;

    // Pending seller can view dashboard & edit store settings, but CANNOT access restricted selling routes
    const pendingDash = await request(app)
      .get('/api/seller/dashboard')
      .set('Authorization', `Bearer ${custToken}`);
    expect(pendingDash.status).toBe(200);
    expect(pendingDash.body.data.approvalStatus).toBe('PENDING');

    const blockedProducts = await request(app)
      .get('/api/seller/products')
      .set('Authorization', `Bearer ${custToken}`);
    expect(blockedProducts.status).toBe(403);
    expect(blockedProducts.body.error.code).toBe('SELLER_NOT_APPROVED');

    // Admin logs in and approves seller
    const adminLogin = await request(app).post('/api/auth/login').send({
      identifier: 'admin',
      password: 'Admin1234!',
    });
    expect(adminLogin.status).toBe(200);
    const adminToken = adminLogin.body.data.accessToken as string;

    const approveRes = await request(app)
      .patch(`/api/admin/sellers/${sellerProfileId}/approval`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ approvalStatus: 'APPROVED', isVerified: true });
    expect(approveRes.status).toBe(200);

    // Approved seller can now access restricted selling routes & update store settings
    const unlockedProducts = await request(app)
      .get('/api/seller/products')
      .set('Authorization', `Bearer ${custToken}`);
    expect(unlockedProducts.status).toBe(200);

    const updateStore = await request(app)
      .patch('/api/seller/store')
      .set('Authorization', `Bearer ${custToken}`)
      .send({ workingHours: '09:00 - 20:00' });
    expect(updateStore.status).toBe(200);
    expect(updateStore.body.data.workingHours).toBe('09:00 - 20:00');

    // Admin suspends user & verifies token is blocked + audit log recorded
    const customerUserId = custLogin.body.data.user.id as string;
    const suspendRes = await request(app)
      .patch(`/api/admin/users/${customerUserId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'SUSPENDED', reason: 'Test suspension' });
    expect(suspendRes.status).toBe(200);

    const blockedAfterSuspend = await request(app)
      .get('/api/users/me')
      .set('Authorization', `Bearer ${custToken}`);
    expect(blockedAfterSuspend.status).toBe(403);

    const logsRes = await request(app)
      .get('/api/admin/logs')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(logsRes.status).toBe(200);
    expect(logsRes.body.data.items.length).toBeGreaterThanOrEqual(2);
  });

  it('supports 1-to-1 real-time chat between customer and seller', async () => {
    const custReg = await request(app).post('/api/auth/register').send({
      fullName: 'Chat Test Buyer',
      username: 'chat_test_buyer',
      phone: '+998907778899',
      password: 'Customer1234!',
      preferredLanguage: 'uz',
    });
    expect(custReg.status).toBe(201);
    const custToken = custReg.body.data.accessToken as string;

    const sellerLogin = await request(app).post('/api/auth/login').send({
      identifier: 'tashkent_style',
      password: 'Seller1234!',
    });
    expect(sellerLogin.status).toBe(200);
    const sellerToken = sellerLogin.body.data.accessToken as string;

    // Customer starts conversation with tashkentstyle
    const openRes = await request(app)
      .post('/api/chat/conversations')
      .set('Authorization', `Bearer ${custToken}`)
      .send({ storeUsername: 'tashkentstyle' });
    expect(openRes.status).toBe(200);
    const convoId = openRes.body.data.id as string;

    // Customer sends message
    const custMsgRes = await request(app)
      .post(`/api/chat/conversations/${convoId}/messages`)
      .set('Authorization', `Bearer ${custToken}`)
      .send({ body: 'Assalomu alaykum, yetkazib berish bormi?' });
    expect(custMsgRes.status).toBe(201);

    // Seller sees unread conversation & reads messages
    const sellerConvos = await request(app)
      .get('/api/chat/conversations?scope=seller')
      .set('Authorization', `Bearer ${sellerToken}`);
    expect(sellerConvos.status).toBe(200);
    const target = (sellerConvos.body.data as { id: string; sellerUnread: number }[]).find(
      (c) => c.id === convoId,
    );
    expect(target?.sellerUnread).toBeGreaterThanOrEqual(1);

    const sellerMsgs = await request(app)
      .get(`/api/chat/conversations/${convoId}/messages?scope=seller`)
      .set('Authorization', `Bearer ${sellerToken}`);
    expect(sellerMsgs.status).toBe(200);
    expect(sellerMsgs.body.data.length).toBeGreaterThanOrEqual(1);

    // Seller replies
    const sellerReply = await request(app)
      .post(`/api/chat/conversations/${convoId}/messages?scope=seller`)
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({ body: 'Va alaykum assalom! Toshkent bo‘ylab bepul yetkazib beramiz.' });
    expect(sellerReply.status).toBe(201);

    // Customer reads full thread including seller's reply
    const custMsgs = await request(app)
      .get(`/api/chat/conversations/${convoId}/messages?scope=customer`)
      .set('Authorization', `Bearer ${custToken}`);
    expect(custMsgs.status).toBe(200);
    expect(custMsgs.body.data.length).toBeGreaterThanOrEqual(2);
  });

  it('tracks real store followers, profile visits, views, orders, and seller revenue statistics', async () => {
    const sellerLogin = await request(app).post('/api/auth/login').send({
      identifier: 'tashkent_style',
      password: 'Seller1234!',
    });
    const sellerToken = sellerLogin.body.data.accessToken as string;

    const custReg = await request(app).post('/api/auth/register').send({
      fullName: 'Stats Test Buyer',
      username: 'stats_test_buyer',
      phone: '+998907776655',
      password: 'Customer1234!',
      preferredLanguage: 'uz',
    });
    expect(custReg.status).toBe(201);
    const custToken = custReg.body.data.accessToken as string;

    // Dashboard starts with exact real follower count (not fake 1280)
    const dashBefore = await request(app)
      .get('/api/seller/dashboard')
      .set('Authorization', `Bearer ${sellerToken}`);
    expect(dashBefore.status).toBe(200);
    const followersBefore = dashBefore.body.data.metrics.storeFollowers as number;
    expect(followersBefore).toBeLessThan(10);

    const followersListRes = await request(app)
      .get('/api/seller/followers')
      .set('Authorization', `Bearer ${sellerToken}`);
    expect(followersListRes.status).toBe(200);
    expect(followersBefore).toBe(followersListRes.body.data.length);

    // Visit public store -> increments profileVisits; view product & post -> increments views
    const storeVisitRes = await request(app).get('/api/catalog/stores/tashkentstyle');
    expect(storeVisitRes.status).toBe(200);
    expect(storeVisitRes.body.data.profileVisits).toBeGreaterThanOrEqual(1);

    const sellerProducts = await request(app)
      .get('/api/seller/products')
      .set('Authorization', `Bearer ${sellerToken}`);
    const productId = sellerProducts.body.data[0].id as string;

    const prodViewRes = await request(app).get(`/api/catalog/products/${productId}`);
    expect(prodViewRes.status).toBe(200);

    const sellerPosts = await request(app)
      .get('/api/seller/posts')
      .set('Authorization', `Bearer ${sellerToken}`);
    const postId = sellerPosts.body.data[0].id as string;
    await request(app).post(`/api/social/posts/${postId}/view`);

    // Customer places order -> seller accepts & delivers -> revenue & order stats update
    const orderRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${custToken}`)
      .send({
        productId,
        quantity: 2,
        deliveryAddress: 'Chilonzor 9, 14-uy',
        region: 'Tashkent City',
        customerPhone: '+998977771122',
      });
    expect(orderRes.status).toBe(201);
    const orderId = orderRes.body.data.id as string;
    const orderTotal = orderRes.body.data.totalUzs as number;
    expect(orderTotal).toBeGreaterThan(0);

    const acceptRes = await request(app)
      .patch(`/api/seller/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({ status: 'DELIVERED' });
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.data.status).toBe('DELIVERED');

    const dashAfter = await request(app)
      .get('/api/seller/dashboard')
      .set('Authorization', `Bearer ${sellerToken}`);
    expect(dashAfter.status).toBe(200);
    expect(dashAfter.body.data.metrics.totalOrders).toBeGreaterThanOrEqual(1);
    expect(dashAfter.body.data.metrics.completedOrders).toBeGreaterThanOrEqual(1);
    expect(dashAfter.body.data.metrics.totalRevenueUzs).toBeGreaterThanOrEqual(orderTotal);
    expect(dashAfter.body.data.metrics.todayRevenueUzs).toBeGreaterThanOrEqual(orderTotal);
    expect(dashAfter.body.data.metrics.productViews).toBeGreaterThanOrEqual(1);
    expect(dashAfter.body.data.metrics.postViews).toBeGreaterThanOrEqual(1);
    expect(dashAfter.body.data.metrics.totalViews).toBeGreaterThanOrEqual(2);
    expect(dashAfter.body.data.store.profileVisits).toBeGreaterThanOrEqual(1);
  });
});
