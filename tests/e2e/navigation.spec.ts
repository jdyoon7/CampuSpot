import { test, expect } from '@playwright/test';
test('모바일에서 세 기능의 진입 경로를 사용할 수 있다', async ({ page }) => {
  await page.goto('/');
  for (const [label, title] of [
    ['모임', '모임·대결'],
    ['행사·장소', '행사·장소'],
    ['할인·혜택', '할인·혜택'],
  ]) {
    await page.getByRole('link', { name: label, exact: true }).click();
    await expect(
      page.getByRole('heading', { name: title, exact: true }),
    ).toBeVisible();
  }
});

test('홈에서 커뮤니티로 이동하고 미연결 관리자 경로를 확인한다', async ({
  page,
}) => {
  await page.goto('/');
  await expect(
    page.getByRole('heading', { name: 'CampuSpot', exact: true }),
  ).toBeVisible();
  const recent = page.getByRole('region', { name: '최근 공개 혜택' });
  await expect(recent.getByRole('status')).toContainText('혜택 서비스 연결');
  await page.getByRole('link', { name: /커뮤니티/ }).click();
  await expect(page.getByRole('heading', { name: '커뮤니티' })).toBeVisible();
  await page.goto('/admin');
  await expect(page.getByRole('status')).toContainText('계정 서비스 연결');
  await expect(page.getByRole('region', { name: '관리 작업' })).toHaveCount(0);
});
