import crypto from 'crypto';
import { and, eq, isNull } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  approvalRequests,
  auditEvents,
  conversations,
  customers,
  knowledgeSources,
  leads,
  memberships,
  messages,
  orders,
  products,
  tenants,
  usageRecords,
} from '../db/schema.ts';
import { hashPayload, createCorrelationId } from './audit.ts';
import type { AuthUserRecord } from '../middleware/auth.ts';

const IMG_LAPTOP = '/src/assets/images/product_laptop_pro_1796517444594.jpg';
const IMG_EARBUDS = '/src/assets/images/product_wireless_earbuds_1796517447202.jpg';
const IMG_WATCH = '/src/assets/images/product_smart_watch_1796517445648.jpg';
const IMG_HEADPHONES = '/src/assets/images/product_noise_headphones_1796517446624.jpg';

export async function ensureUserWorkspaces(user: AuthUserRecord) {
  // Claim any pending invitations matching user's email
  await db
    .update(memberships)
    .set({ userId: user.id, memberName: user.displayName, status: 'active' })
    .where(
      and(
        eq(memberships.invitedEmail, user.email.toLowerCase()),
        isNull(memberships.userId)
      )
    );

  const existing = await db
    .select({ id: memberships.id })
    .from(memberships)
    .where(and(eq(memberships.userId, user.id), eq(memberships.status, 'active')))
    .limit(1);

  if (existing.length > 0) {
    return;
  }

  const suffix = crypto.randomBytes(3).toString('hex');
  const now = new Date();
  const hoursAgo = (h: number) => new Date(now.getTime() - h * 3600 * 1000);
  const daysAgo = (d: number) => new Date(now.getTime() - d * 24 * 3600 * 1000);
  const hoursFromNow = (h: number) => new Date(now.getTime() + h * 3600 * 1000);

  // 1. Primary Pilot Workspace: Nile Tech Electronics
  const [nileTenant] = await db
    .insert(tenants)
    .values({
      slug: `nile-tech-${suffix}`,
      name: 'Nile Tech Electronics',
      nameAr: 'النيل تك للإلكترونيات',
      industry: 'electronics_retail',
      currency: 'EGP',
      plan: 'growth',
      monthlyTokenLimit: 500000,
      delayThresholdHours: 48,
      isSampleData: true,
      webhookSecretHash: crypto
        .createHash('sha256')
        .update(`whsec_${suffix}_nile`)
        .digest('hex'),
    })
    .returning();

  await db.insert(memberships).values([
    {
      tenantId: nileTenant.id,
      userId: user.id,
      invitedEmail: user.email,
      memberName: user.displayName,
      role: 'owner',
      status: 'active',
    },
    {
      tenantId: nileTenant.id,
      userId: null,
      invitedEmail: 'sara.support@niletech.example',
      memberName: 'Sara Mansour',
      role: 'support',
      status: 'invited',
    },
    {
      tenantId: nileTenant.id,
      userId: null,
      invitedEmail: 'karim.sales@niletech.example',
      memberName: 'Karim Adel',
      role: 'sales',
      status: 'invited',
    },
    {
      tenantId: nileTenant.id,
      userId: null,
      invitedEmail: 'omar.ops@niletech.example',
      memberName: 'Omar Farouk',
      role: 'operations',
      status: 'invited',
    },
  ]);

  const insertedProducts = await db
    .insert(products)
    .values([
      {
        tenantId: nileTenant.id,
        sku: 'NT-LAP-15PRO',
        name: 'Laptop 15" Pro (16GB / 512GB NVMe)',
        nameAr: 'لابتوب 15 بوصة برو (16 جيجا / 512 SSD)',
        category: 'Laptops',
        price: 21900,
        stockQty: 6,
        reorderPoint: 4,
        specs: '15.6" IPS FHD, Core i7 13th Gen, 16GB DDR5, 512GB NVMe SSD, Aluminum chassis, 12-month warranty',
        imageUrl: IMG_LAPTOP,
        sourceName: 'catalog_db',
        lastSyncedAt: hoursAgo(1),
      },
      {
        tenantId: nileTenant.id,
        sku: 'NT-AUD-EARPRO',
        name: 'Wireless Earbuds Pro ANC',
        nameAr: 'سماعة أذن لاسلكية برو عازلة للضوضاء',
        category: 'Audio',
        price: 2850,
        stockQty: 19,
        reorderPoint: 8,
        specs: 'Active Noise Cancellation, 32h battery with USB-C case, IPX5 water resistant, Bluetooth 5.3',
        imageUrl: IMG_EARBUDS,
        sourceName: 'catalog_db',
        lastSyncedAt: hoursAgo(1),
      },
      {
        tenantId: nileTenant.id,
        sku: 'NT-WRB-S2TIT',
        name: 'Smart Watch S2 Titanium',
        nameAr: 'ساعة ذكية S2 تيتانيوم',
        category: 'Wearables',
        price: 3900,
        stockQty: 11,
        reorderPoint: 5,
        specs: 'AMOLED 1.43" display, dual-band GPS, 5ATM waterproof, 10-day battery, heart-rate & SpO2',
        imageUrl: IMG_WATCH,
        sourceName: 'catalog_db',
        lastSyncedAt: hoursAgo(2),
      },
      {
        tenantId: nileTenant.id,
        sku: 'NT-AUD-STANC',
        name: 'Studio ANC Wireless Headphones',
        nameAr: 'سماعة رأس استوديو لاسلكية ANC',
        category: 'Audio',
        price: 4200,
        stockQty: 3,
        reorderPoint: 5,
        specs: '40mm studio drivers, hybrid 42dB ANC, 45h playback, multipoint Bluetooth, foldable case',
        imageUrl: IMG_HEADPHONES,
        sourceName: 'catalog_db',
        lastSyncedAt: hoursAgo(2),
      },
      {
        tenantId: nileTenant.id,
        sku: 'NT-MON-27UHD',
        name: '27" 4K IPS USB-C Monitor',
        nameAr: 'شاشة 27 بوصة 4K IPS مع USB-C',
        category: 'Monitors',
        price: 14500,
        stockQty: 4,
        reorderPoint: 3,
        specs: '3840x2160 60Hz IPS, 99% sRGB, 65W USB-C power delivery, height-adjustable stand',
        imageUrl: '',
        sourceName: 'catalog_db',
        lastSyncedAt: hoursAgo(3),
      },
      {
        tenantId: nileTenant.id,
        sku: 'NT-ACC-GAN100',
        name: '100W GaN 4-Port Fast Charger',
        nameAr: 'شاحن سريع 100 وات GaN أربع منافذ',
        category: 'Accessories',
        price: 1150,
        stockQty: 28,
        reorderPoint: 10,
        specs: '3x USB-C PD 3.0 + 1x USB-A QC, compact GaN III thermal control, UK/EU plug included',
        imageUrl: '',
        sourceName: 'catalog_db',
        lastSyncedAt: hoursAgo(3),
      },
    ])
    .returning();

  const [laptop, earbuds, watch, headphones, monitor] = insertedProducts;

  await db.insert(knowledgeSources).values([
    {
      tenantId: nileTenant.id,
      title: 'Return & Refund Policy (14-Day Window)',
      titleAr: 'سياسة الاسترجاع والاسترداد (خلال 14 يوماً)',
      category: 'returns',
      content:
        'Customers may return or exchange electronics within 14 calendar days of delivery with original invoice and undamaged packaging. Manufacturing defects within 14 days qualify for direct replacement or full refund. Requests after 14 days are outside standard return policy and MUST be escalated to a human specialist and require Owner/Admin approval before any refund is issued.',
      contentAr:
        'يحق للعميل استرجاع أو استبدال الأجهزة الإلكترونية خلال 14 يوماً من تاريخ الاستلام مع الفاتورة الأصلية والعبوة السليمة. في حالة وجود عيب صناعة خلال 14 يوماً يتم الاستبدال أو الاسترداد الكامل. الطلبات بعد مرور 14 يوماً تكون خارج سياسة الاسترجاع المعتادة ويجب تحويلها إلى موظف مختص وتتطلب موافقة الإدارة قبل تنفيذ أي استرداد مالي.',
      version: 2,
      status: 'published',
      effectiveDate: '2026-11-15',
      updatedBy: user.email,
    },
    {
      tenantId: nileTenant.id,
      title: 'Delivery & Shipping SLA',
      titleAr: 'سياسة الشحن والتوصيل',
      category: 'delivery',
      content:
        'Cairo & Giza delivery takes 1-2 business days (shipping fee 65 EGP, free for orders over 5,000 EGP). Alexandria & Delta governorates take 2-3 business days (90 EGP). Upper Egypt & Red Sea take 3-5 business days (120 EGP). Orders unshipped beyond 48 hours are flagged as delayed.',
      contentAr:
        'التوصيل داخل القاهرة والجيزة خلال 1 إلى 2 يوم عمل (65 ج.م، ومجاني للطلبات فوق 5,000 ج.م). الإسكندرية والدلتا خلال 2 إلى 3 أيام عمل (90 ج.م). الصعيد والبحر الأحمر خلال 3 إلى 5 أيام عمل (120 ج.م). أي طلب يتأخر شحنه عن 48 ساعة يتم تصنيفه كطلب متأخر.',
      version: 1,
      status: 'published',
      effectiveDate: '2026-10-01',
      updatedBy: user.email,
    },
    {
      tenantId: nileTenant.id,
      title: 'Official Hardware Warranty',
      titleAr: 'سياسة الضمان الرسمي للأجهزة',
      category: 'warranty',
      content:
        'All laptops, monitors, smart watches, and audio hardware include a 12-month official distributor warranty against hardware and battery defects. Warranty does not cover liquid damage, cracked screens, or unauthorized repair.',
      contentAr:
        'جميع اللابتوبات والشاشات والساعات الذكية والسماعات مشمولة بضمان الوكيل الرسمي لمدة 12 شهراً ضد عيوب الصناعة والبطارية. لا يشمل الضمان أضرار السوائل أو الكسر أو الصيانة خارج مراكز الخدمة المعتمدة.',
      version: 1,
      status: 'published',
      effectiveDate: '2026-10-01',
      updatedBy: user.email,
    },
    {
      tenantId: nileTenant.id,
      title: 'Corporate & Bulk Pricing Governance (Draft)',
      titleAr: 'سياسة أسعار الجملة والشركات (مسودة)',
      category: 'pricing_policy',
      content:
        'Orders of 5+ laptops or 10+ accessories may request a custom corporate quote. Discounts above 5% or any catalog price edit require explicit Owner/Admin approval.',
      contentAr:
        'طلبات الشركات (5 لابتوبات أو 10 إكسسوارات فأكثر) مؤهلة لعرض سعر مخصص. أي خصم يتجاوز 5% أو تعديل لسعر منتج يتطلب موافقة الإدارة.',
      version: 1,
      status: 'draft',
      effectiveDate: '2026-12-10',
      updatedBy: user.email,
    },
  ]);

  const insertedCustomers = await db
    .insert(customers)
    .values([
      {
        tenantId: nileTenant.id,
        name: 'Ahmed Mohamed',
        phone: '+20 100 541 2290',
        email: 'ahmed.m@example.com',
        channel: 'web',
        totalOrders: 3,
        totalSpent: 39250,
      },
      {
        tenantId: nileTenant.id,
        name: 'Sara Ali',
        phone: '+20 111 892 4401',
        email: 'sara.ali@example.com',
        channel: 'whatsapp',
        totalOrders: 2,
        totalSpent: 8400,
      },
      {
        tenantId: nileTenant.id,
        name: 'Mahmoud Hassan',
        phone: '+20 122 301 9912',
        email: 'm.hassan@example.com',
        channel: 'web',
        totalOrders: 2,
        totalSpent: 7800,
      },
      {
        tenantId: nileTenant.id,
        name: 'Al-Nour Trading Co.',
        phone: '+20 109 770 1120',
        email: 'procurement@alnour.example',
        channel: 'store',
        totalOrders: 4,
        totalSpent: 112400,
      },
      {
        tenantId: nileTenant.id,
        name: 'Kareem Adel',
        phone: '+20 155 420 8871',
        email: 'kareem.adel@example.com',
        channel: 'whatsapp',
        totalOrders: 1,
        totalSpent: 2850,
      },
    ])
    .returning();

  const [cAhmed, cSara, cMahmoud, cAlNour, cKareem] = insertedCustomers;

  const insertedOrders = await db
    .insert(orders)
    .values([
      {
        tenantId: nileTenant.id,
        orderNumber: '1048',
        customerId: cAhmed.id,
        customerName: cAhmed.name,
        productId: laptop.id,
        productName: laptop.name,
        quantity: 1,
        totalAmount: 21900,
        status: 'delivered',
        exceptionReason: '',
        orderedAt: hoursAgo(18),
        deliveredAt: hoursAgo(3),
        lastSyncedAt: hoursAgo(1),
      },
      {
        tenantId: nileTenant.id,
        orderNumber: '1047',
        customerId: cSara.id,
        customerName: cSara.name,
        productId: headphones.id,
        productName: headphones.name,
        quantity: 1,
        totalAmount: 4200,
        status: 'delayed',
        exceptionReason: 'Courier sorting hub delay in Nasr City (>48h SLA exceeded)',
        orderedAt: hoursAgo(68),
        deliveredAt: null,
        lastSyncedAt: hoursAgo(1),
      },
      {
        tenantId: nileTenant.id,
        orderNumber: '1046',
        customerId: cMahmoud.id,
        customerName: cMahmoud.name,
        productId: watch.id,
        productName: watch.name,
        quantity: 1,
        totalAmount: 3900,
        status: 'delivered',
        exceptionReason: '',
        orderedAt: daysAgo(2),
        deliveredAt: daysAgo(1),
        lastSyncedAt: hoursAgo(1),
      },
      {
        tenantId: nileTenant.id,
        orderNumber: '1045',
        customerId: cAlNour.id,
        customerName: cAlNour.name,
        productId: laptop.id,
        productName: laptop.name,
        quantity: 2,
        totalAmount: 43800,
        status: 'processing',
        exceptionReason: '',
        orderedAt: hoursAgo(12),
        deliveredAt: null,
        lastSyncedAt: hoursAgo(1),
      },
      {
        tenantId: nileTenant.id,
        orderNumber: '1044',
        customerId: cKareem.id,
        customerName: cKareem.name,
        productId: earbuds.id,
        productName: earbuds.name,
        quantity: 1,
        totalAmount: 2850,
        status: 'delayed',
        exceptionReason: 'Customer unreachable at Maadi delivery address (56h elapsed)',
        orderedAt: hoursAgo(56),
        deliveredAt: null,
        lastSyncedAt: hoursAgo(1),
      },
      {
        tenantId: nileTenant.id,
        orderNumber: '1043',
        customerId: cAhmed.id,
        customerName: cAhmed.name,
        productId: monitor.id,
        productName: monitor.name,
        quantity: 1,
        totalAmount: 14500,
        status: 'shipped',
        exceptionReason: '',
        orderedAt: daysAgo(3),
        deliveredAt: null,
        lastSyncedAt: hoursAgo(1),
      },
      {
        tenantId: nileTenant.id,
        orderNumber: '1042',
        customerId: cSara.id,
        customerName: cSara.name,
        productId: headphones.id,
        productName: headphones.name,
        quantity: 1,
        totalAmount: 4200,
        status: 'delivered',
        exceptionReason: '',
        orderedAt: daysAgo(22),
        deliveredAt: daysAgo(20),
        lastSyncedAt: hoursAgo(1),
      },
    ])
    .returning();

  const order1042 = insertedOrders.find((o) => o.orderNumber === '1042')!;

  await db.insert(leads).values([
    {
      tenantId: nileTenant.id,
      customerName: 'Sara Ahmed',
      contact: '+20 101 234 5510',
      needSummary: 'Looking for Laptop 15" Pro for graphic design & office work',
      productInterest: 'Laptop 15" Pro',
      budget: 22000,
      stage: 'new',
      source: 'ai_chat',
      ownerName: 'Karim Adel',
      nextAction: 'Confirm Cairo 1-2 day delivery & send invoice link',
      nextActionDue: '2026-12-06',
    },
    {
      tenantId: nileTenant.id,
      customerName: 'Mahmoud Ali',
      contact: '+20 114 980 2231',
      needSummary: 'Interested in Smart Watch S2 Titanium with waterproof GPS',
      productInterest: 'Smart Watch S2 Titanium',
      budget: 4000,
      stage: 'qualified',
      source: 'whatsapp',
      ownerName: 'Karim Adel',
      nextAction: 'Follow up after seasonal price review',
      nextActionDue: '2026-12-06',
    },
    {
      tenantId: nileTenant.id,
      customerName: 'Nour El Din Co.',
      contact: 'it@noureldin.example',
      needSummary: 'Bulk procurement for 10 laptops + USB-C hubs for engineering team',
      productInterest: 'Laptop 15" Pro (x10)',
      budget: 215000,
      stage: 'offer',
      source: 'web',
      ownerName: user.displayName,
      nextAction: 'Present corporate quote & warranty terms',
      nextActionDue: '2026-12-07',
    },
    {
      tenantId: nileTenant.id,
      customerName: 'Heba Mohamed',
      contact: '+20 120 441 7788',
      needSummary: 'Laptop + Wireless Earbuds Pro bundle for remote work',
      productInterest: 'Laptop 15" Pro + Earbuds Pro',
      budget: 25000,
      stage: 'qualified',
      source: 'ai_chat',
      ownerName: 'Karim Adel',
      nextAction: 'Call to verify payment method (COD vs Card)',
      nextActionDue: '2026-12-06',
    },
    {
      tenantId: nileTenant.id,
      customerName: 'Tech Solutions Egypt',
      contact: 'ops@techsolutions.example',
      needSummary: '5x 27" 4K IPS Monitors for design studio',
      productInterest: '27" 4K IPS USB-C Monitor',
      budget: 72500,
      stage: 'won',
      source: 'store',
      ownerName: user.displayName,
      nextAction: 'Schedule warehouse dispatch',
      nextActionDue: '2026-12-05',
    },
  ]);

  const [conv1, conv2] = await db
    .insert(conversations)
    .values([
      {
        tenantId: nileTenant.id,
        customerId: cAhmed.id,
        customerName: 'Ahmed Mohamed',
        channel: 'web_chat',
        status: 'open',
        assignedAgent: 'support',
        escalationReason: '',
        automationPaused: false,
        lastMessageAt: hoursAgo(1),
      },
      {
        tenantId: nileTenant.id,
        customerId: cSara.id,
        customerName: 'Sara Ali',
        channel: 'whatsapp_sim',
        status: 'escalated',
        assignedAgent: 'human',
        escalationReason: 'Return requested 20 days after delivery (exceeds 14-day return policy)',
        automationPaused: true,
        lastMessageAt: hoursAgo(2),
      },
    ])
    .returning();

  await db.insert(messages).values([
    {
      tenantId: nileTenant.id,
      conversationId: conv1.id,
      senderType: 'customer',
      senderName: 'Ahmed Mohamed',
      body: 'هل عندكم Laptop 15" Pro؟ وكام سعره؟',
      factLabel: 'verified_data',
      citationsJson: '[]',
      isApprovedToSend: true,
      createdAt: hoursAgo(2),
    },
    {
      tenantId: nileTenant.id,
      conversationId: conv1.id,
      senderType: 'ai_sent',
      senderName: 'Support Agent',
      body: 'نعم متوفر! سعر Laptop 15" Pro هو 21,900 ج.م، والمخزون المتاح حالياً 6 قطع. التوصيل داخل القاهرة والجيزة خلال 1-2 يوم عمل (شحن مجاني للطلبات فوق 5,000 ج.م).',
      factLabel: 'verified_data',
      citationsJson: JSON.stringify([
        { source: 'products', ref: 'NT-LAP-15PRO', detail: '21,900 EGP · 6 in stock' },
        { source: 'knowledge_sources', ref: 'Delivery & Shipping SLA v1', detail: 'Cairo/Giza 1-2 business days' },
      ]),
      isApprovedToSend: true,
      createdAt: hoursAgo(1),
    },
    {
      tenantId: nileTenant.id,
      conversationId: conv2.id,
      senderType: 'customer',
      senderName: 'Sara Ali',
      body: 'اشتريت سماعة Studio ANC (طلب #1042) من 20 يوم وفيها مشكلة في الصوت وعايزة أرجعها.',
      factLabel: 'verified_data',
      citationsJson: '[]',
      isApprovedToSend: true,
      createdAt: hoursAgo(3),
    },
    {
      tenantId: nileTenant.id,
      conversationId: conv2.id,
      senderType: 'ai_sent',
      senderName: 'Support Agent',
      body: 'تمت مراجعة طلبك رقم #1042 (تاريخ الاستلام منذ 20 يوماً). سياسة الاسترجاع المعتادة هي 14 يوماً، لذلك تم تحويل طلب الاسترداد (4,200 ج.م) للمراجعة البشرية وموافقة الإدارة بسبب العيب الفني، وسيتواصل معك موظف مختص قريباً.',
      factLabel: 'needs_human_review',
      citationsJson: JSON.stringify([
        { source: 'orders', ref: 'Order #1042', detail: 'Delivered 20 days ago · 4,200 EGP' },
        { source: 'knowledge_sources', ref: 'Return & Refund Policy v2', detail: '14-day standard window; >14d requires approval' },
      ]),
      isApprovedToSend: true,
      createdAt: hoursAgo(2),
    },
  ]);

  const refundPayload = {
    orderId: order1042.id,
    orderNumber: '1042',
    refundAmount: 4200,
    currency: 'EGP',
    newStatus: 'refunded',
  };
  const pricePayload = {
    productId: watch.id,
    sku: watch.sku,
    previousPrice: 3900,
    proposedPrice: 3500,
    currency: 'EGP',
  };

  await db.insert(approvalRequests).values([
    {
      tenantId: nileTenant.id,
      actionType: 'refund_order',
      resourceType: 'order',
      resourceId: order1042.id,
      resourceLabel: 'Refund Request #1042 — Studio ANC Headphones',
      requestedByAgent: 'support',
      reason: 'Customer reported right-channel audio defect on day 20 (outside 14-day return window). Warranty exception refund proposed.',
      evidenceJson: JSON.stringify([
        'Order #1042 delivered 20 days ago (4,200 EGP)',
        'Return & Refund Policy v2 requires human approval beyond 14 days',
      ]),
      payloadJson: JSON.stringify(refundPayload),
      payloadHash: hashPayload(refundPayload),
      idempotencyKey: `apr_refund_1042_${suffix}`,
      impactSummary: 'Refund 4,200 EGP to Sara Ali & mark Order #1042 as refunded',
      status: 'pending',
      expiresAt: hoursFromNow(48),
    },
    {
      tenantId: nileTenant.id,
      actionType: 'price_change',
      resourceType: 'product',
      resourceId: watch.id,
      resourceLabel: 'Price Update — Smart Watch S2 Titanium',
      requestedByAgent: 'analyst',
      reason: 'Competitor benchmark & inventory velocity analysis recommends seasonal adjustment from 3,900 EGP to 3,500 EGP (-10.3%).',
      evidenceJson: JSON.stringify([
        'Current stock: 11 units (healthy margin)',
        'Catalog price changes require Owner/Admin approval',
      ]),
      payloadJson: JSON.stringify(pricePayload),
      payloadHash: hashPayload(pricePayload),
      idempotencyKey: `apr_price_watch_${suffix}`,
      impactSummary: 'Update SKU NT-WRB-S2TIT catalog price from 3,900 EGP to 3,500 EGP',
      status: 'pending',
      expiresAt: hoursFromNow(72),
    },
  ]);

  await db.insert(auditEvents).values([
    {
      tenantId: nileTenant.id,
      actorType: 'system',
      actorId: 'tenant_bootstrap',
      eventType: 'workspace_created',
      resourceType: 'tenant',
      resourceId: String(nileTenant.id),
      outcome: 'success',
      correlationId: createCorrelationId('boot'),
      summary: 'Initialized Nile Tech Electronics pilot workspace with isolated tenant boundary',
      metadataJson: JSON.stringify({ sampleData: true }),
    },
    {
      tenantId: nileTenant.id,
      actorType: 'agent',
      actorId: 'support_agent',
      eventType: 'tool_invocation_succeeded',
      resourceType: 'product',
      resourceId: 'NT-LAP-15PRO',
      outcome: 'success',
      correlationId: createCorrelationId('tool'),
      summary: 'Retrieved verified price (21,900 EGP) and stock (6 units) for Laptop 15" Pro',
      metadataJson: JSON.stringify({ tool: 'lookup_products' }),
    },
    {
      tenantId: nileTenant.id,
      actorType: 'agent',
      actorId: 'support_agent',
      eventType: 'conversation_escalated',
      resourceType: 'conversation',
      resourceId: String(conv2.id),
      outcome: 'escalated',
      correlationId: createCorrelationId('esc'),
      summary: 'Escalated Order #1042 return inquiry (20 days > 14-day policy) and queued human approval',
      metadataJson: JSON.stringify({ orderNumber: '1042', daysSinceDelivery: 20 }),
    },
    {
      tenantId: nileTenant.id,
      actorType: 'agent',
      actorId: 'analyst_agent',
      eventType: 'approval_requested',
      resourceType: 'product',
      resourceId: String(watch.id),
      outcome: 'success',
      correlationId: createCorrelationId('apr'),
      summary: 'Proposed price adjustment for Smart Watch S2 Titanium (3,900 -> 3,500 EGP) pending Owner approval',
      metadataJson: JSON.stringify({ actionType: 'price_change' }),
    },
  ]);

  await db.insert(usageRecords).values([
    {
      tenantId: nileTenant.id,
      model: 'gemini-4-hydrogen',
      agentRole: 'support',
      inputTokens: 1420,
      outputTokens: 310,
      estimatedCostUsd: '0.0005',
      correlationId: createCorrelationId('usg'),
    },
    {
      tenantId: nileTenant.id,
      model: 'gemini-4-hydrogen',
      agentRole: 'sales',
      inputTokens: 1890,
      outputTokens: 420,
      estimatedCostUsd: '0.0007',
      correlationId: createCorrelationId('usg'),
    },
    {
      tenantId: nileTenant.id,
      model: 'gemini-4-hydrogen',
      agentRole: 'analyst',
      inputTokens: 2640,
      outputTokens: 580,
      estimatedCostUsd: '0.0010',
      correlationId: createCorrelationId('usg'),
    },
  ]);

  // 2. Secondary Isolated Workspace: Delta Smart Store (proves real multi-tenant isolation!)
  const [deltaTenant] = await db
    .insert(tenants)
    .values({
      slug: `delta-smart-${suffix}`,
      name: 'Delta Smart Store',
      nameAr: 'دلتا سمارت ستور',
      industry: 'electronics_retail',
      currency: 'EGP',
      plan: 'starter',
      monthlyTokenLimit: 200000,
      delayThresholdHours: 24,
      isSampleData: true,
      webhookSecretHash: crypto
        .createHash('sha256')
        .update(`whsec_${suffix}_delta`)
        .digest('hex'),
    })
    .returning();

  await db.insert(memberships).values({
    tenantId: deltaTenant.id,
    userId: user.id,
    invitedEmail: user.email,
    memberName: user.displayName,
    role: 'owner',
    status: 'active',
  });

  const [dProd1, dProd2] = await db
    .insert(products)
    .values([
      {
        tenantId: deltaTenant.id,
        sku: 'DS-NET-WIFI6',
        name: 'Tri-Band Wi-Fi 6 Mesh Router (2-Pack)',
        nameAr: 'راوتر ميش واي فاي 6 ثلاثي النطاق (قطعتان)',
        category: 'Networking',
        price: 7400,
        stockQty: 9,
        reorderPoint: 3,
        specs: 'AX5400 coverage up to 450 sqm, 2.5Gbps WAN, parental controls',
        imageUrl: '',
        sourceName: 'catalog_db',
      },
      {
        tenantId: deltaTenant.id,
        sku: 'DS-STR-SSD1T',
        name: 'Rugged Portable NVMe SSD 1TB',
        nameAr: 'قرص تخزين خارجي NVMe سعة 1 تيرابايت',
        category: 'Storage',
        price: 4650,
        stockQty: 14,
        reorderPoint: 5,
        specs: '1050 MB/s read/write, USB-C 3.2 Gen 2, IP65 dust/water resistant',
        imageUrl: '',
        sourceName: 'catalog_db',
      },
    ])
    .returning();

  await db.insert(knowledgeSources).values({
    tenantId: deltaTenant.id,
    title: 'Delta 7-Day Exchange Policy',
    titleAr: 'سياسة الاستبدال خلال 7 أيام — دلتا سمارت',
    category: 'returns',
    content:
      'Delta Smart Store offers 7-day sealed-box returns in Alexandria and Delta branches. Defective networking hardware is exchanged within 14 days after technical check.',
    contentAr:
      'يوفر دلتا سمارت ستور الاسترجاع خلال 7 أيام للعبوات المغلقة في فروع الإسكندرية والدلتا، واستبدال أعطال الشبكات خلال 14 يوماً بعد الفحص الفني.',
    version: 1,
    status: 'published',
    effectiveDate: '2026-11-01',
    updatedBy: user.email,
  });

  const [dCust] = await db
    .insert(customers)
    .values({
      tenantId: deltaTenant.id,
      name: 'Youssef El-Masry',
      phone: '+20 102 661 3340',
      email: 'youssef.m@example.com',
      channel: 'web',
      totalOrders: 1,
      totalSpent: 7400,
    })
    .returning();

  await db.insert(orders).values([
    {
      tenantId: deltaTenant.id,
      orderNumber: '2001',
      customerId: dCust.id,
      customerName: dCust.name,
      productId: dProd1.id,
      productName: dProd1.name,
      quantity: 1,
      totalAmount: 7400,
      status: 'delivered',
      exceptionReason: '',
      orderedAt: daysAgo(1),
      deliveredAt: hoursAgo(4),
    },
    {
      tenantId: deltaTenant.id,
      orderNumber: '2002',
      customerId: dCust.id,
      customerName: dCust.name,
      productId: dProd2.id,
      productName: dProd2.name,
      quantity: 2,
      totalAmount: 9300,
      status: 'processing',
      exceptionReason: '',
      orderedAt: hoursAgo(6),
    },
  ]);

  await db.insert(leads).values({
    tenantId: deltaTenant.id,
    customerName: 'Alexandria Coworking Hub',
    contact: '+20 128 991 0041',
    needSummary: 'Needs 4x Wi-Fi 6 Mesh kits for office expansion',
    productInterest: 'Tri-Band Wi-Fi 6 Mesh Router',
    budget: 30000,
    stage: 'qualified',
    source: 'web',
    ownerName: user.displayName,
    nextAction: 'Send formal quotation for 4 mesh kits',
    nextActionDue: '2026-12-07',
  });

  await db.insert(auditEvents).values({
    tenantId: deltaTenant.id,
    actorType: 'system',
    actorId: 'tenant_bootstrap',
    eventType: 'workspace_created',
    resourceType: 'tenant',
    resourceId: String(deltaTenant.id),
    outcome: 'success',
    correlationId: createCorrelationId('boot'),
    summary: 'Initialized isolated Delta Smart Store workspace',
    metadataJson: JSON.stringify({ sampleData: true }),
  });
}
