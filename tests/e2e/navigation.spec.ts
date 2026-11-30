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

test('홈과 주 메뉴에서 자유게시판으로 이동할 수 있다', async ({ page }) => {
  await page.goto('/');
  await expect(
    page.getByRole('heading', { name: 'CampuSpot', exact: true }),
  ).toBeVisible();
  const recent = page.getByRole('region', { name: '최근 공개 혜택' });
  await expect(recent.getByRole('status')).toContainText('혜택 서비스 연결');
  await page
    .getByRole('region', { name: '서비스 바로가기' })
    .getByRole('link', { name: /자유게시판/ })
    .click();
  await expect(
    page.getByRole('heading', { name: '자유게시판', exact: true }),
  ).toBeVisible();
  await page.goto('/discounts');
  await page
    .getByRole('navigation', { name: '주 메뉴' })
    .getByRole('link', { name: '자유게시판', exact: true })
    .click();
  await expect(page).toHaveURL(/\/community$/);
  await page.goto('/admin');
  await expect(page.getByRole('status')).toContainText('계정 서비스 연결');
  await expect(page.getByRole('region', { name: '관리 작업' })).toHaveCount(0);
});

test('모임 메뉴에서 대결과 모집 등록 경로를 열 수 있다', async ({ page }) => {
  await page.goto('/groups');
  await page.getByRole('link', { name: '단체 대결 보기' }).click();
  await expect(page.getByRole('heading', { name: '단체 대결' })).toBeVisible();
  await page.goto('/groups/matches/new');
  await expect(
    page.getByRole('heading', { name: '대결 모집하기' }),
  ).toBeVisible();
  await expect(page.getByRole('status')).toContainText('계정 서비스 연결');
});
