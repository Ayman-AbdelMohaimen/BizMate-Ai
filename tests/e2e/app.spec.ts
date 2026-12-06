import { test, expect } from '@playwright/test';

test.describe('BizMate AI E2E — All Screens, RTL/LTR, Dark/Light & Mobile 320px', () => {
  test('registers, navigates all 8 screens in EN LTR + AR RTL + Dark/Light, and checks 320px responsiveness', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/');

    // 1. AuthGate: Verify theme & language toggle before login
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
    await page.getByRole('button', { name: /العربية/i }).click();
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await page.getByRole('button', { name: /English/i }).click();
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');

    await page.getByRole('button', { name: 'Toggle color theme' }).click();
    await expect(page.locator('html')).not.toHaveClass(/dark/);
    await page.getByRole('button', { name: 'Toggle color theme' }).click();
    await expect(page.locator('html')).toHaveClass(/dark/);

    // 2. Register a fresh user via UI
    const uniqueEmail = `e2e_${Date.now()}@niletech.eg`;
    await page.getByRole('button', { name: 'Create Account' }).click();
    await page.getByPlaceholder('Store Owner').fill('E2E Store Owner');
    await page.getByPlaceholder('owner@store.eg').fill(uniqueEmail);
    await page.getByPlaceholder('••••••••').fill('StrongPass!2026');
    await page.getByRole('button', { name: /Create Account & Continue/i }).click();

    // Wait for Overview screen after pilot workspaces auto-seed
    await expect(page.getByRole('heading', { name: 'Store Overview' })).toBeVisible({
      timeout: 20000,
    });

    // Verify Brand Kit Copilot Avatar & Logo render with valid image dimensions
    const copilotLoaded = await page.evaluate(() => {
      const imgs = Array.from(document.querySelectorAll('img[src*="/brand/"]')) as HTMLImageElement[];
      return imgs.length > 0 && imgs.every((img) => img.complete && img.naturalWidth > 0);
    });
    expect(copilotLoaded).toBe(true);

    // Verify Ctrl+K Quick Command Jump micro-option
    await page.keyboard.press('Control+k');
    await expect(page.getByPlaceholder('Jump to module...')).toBeVisible();
    await page.keyboard.press('Escape');

    // 3. Visit all 8 modules in English LTR
    const enNavExpectations: Array<[string, string]> = [
      ['AI Workspace', 'AI Workspace'],
      ['CRM & Leads', 'CRM & Sales Pipeline'],
      ['Orders', 'Orders & Operations'],
      ['Products & Inventory', 'Products & Inventory'],
      ['Knowledge Base', 'Knowledge Base & Store Policies'],
      ['Approvals & Audit', 'Approvals & Activity Audit'],
      ['Settings & Usage', 'Settings, Team & Usage Metering'],
      ['Overview', 'Store Overview'],
    ];

    for (const [navLabel, headingText] of enNavExpectations) {
      await page.getByRole('navigation').getByRole('button', { name: navLabel }).click();
      await expect(page.getByRole('heading', { name: headingText })).toBeVisible({
        timeout: 15000,
      });
    }

    // 4. Switch to Arabic RTL + Light Mode and verify all 8 modules
    await page.locator('aside').getByRole('button', { name: /العربية/i }).click();
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ar');

    await page.locator('aside').getByRole('button', { name: 'Toggle theme' }).click();
    await expect(page.locator('html')).not.toHaveClass(/dark/);

    const arNavExpectations: Array<[string, string]> = [
      ['نظرة عامة', 'نظرة عامة على المتجر'],
      ['مساحة الذكاء الاصطناعي', 'مساحة الذكاء الاصطناعي'],
      ['العملاء والفرص', 'إدارة العملاء وفرص المبيعات'],
      ['الطلبات والعمليات', 'الطلبات والعمليات'],
      ['المنتجات والمخزون', 'المنتجات والمخزون'],
      ['قاعدة المعرفة والسياسات', 'قاعدة المعرفة وسياسات المتجر'],
      ['الموافقات وسجل التدقيق', 'الموافقات وسجل التدقيق'],
      ['الإعدادات والاستهلاك', 'الإعدادات والفريق واستهلاك الذكاء الاصطناعي'],
    ];

    for (const [navLabel, headingText] of arNavExpectations) {
      await page.getByRole('navigation').getByRole('button', { name: navLabel }).click();
      await expect(page.getByRole('heading', { name: headingText })).toBeVisible({
        timeout: 15000,
      });
    }

    // 5. Switch back to Dark Mode & verify Mobile-First 320px layout has zero horizontal overflow
    await page.locator('aside').getByRole('button', { name: 'Toggle theme' }).click();
    await expect(page.locator('html')).toHaveClass(/dark/);

    await page.setViewportSize({ width: 320, height: 640 });
    await page.getByRole('button', { name: 'Menu' }).click();
    await page.getByRole('navigation').getByRole('button', { name: 'نظرة عامة' }).click();
    await expect(page.getByRole('heading', { name: 'نظرة عامة على المتجر' })).toBeVisible();

    const overflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > window.innerWidth;
    });
    expect(overflow).toBe(false);

    expect(pageErrors).toEqual([]);
  });
});
