import { useEffect, useState } from 'react';
import { z } from 'zod';
import { AccountError, client, errorFor } from '../../shared/auth/account';
import { supabase } from '../../shared/lib/supabase';
import type { Database } from '../../shared/types/database.generated';

export type GroupCategory =
  Database['public']['Tables']['group_categories']['Row'];

async function listGroupCategories() {
  const items: GroupCategory[] = [];
  for (let offset = 0; ; offset += 100) {
    const { data, error } = await client()
      .from('group_categories')
      .select('*')
      .order('active', { ascending: false })
      .order('label')
      .order('slug')
      .range(offset, offset + 99);
    if (error)
      throw new AccountError(
        'category_load_failed',
        '활동 분야를 불러오지 못했습니다.',
        true,
      );
    items.push(...data);
    if (data.length < 100) return items;
  }
}

export function useGroupCategories() {
  const [items, setItems] = useState<GroupCategory[]>();
  const [failure, setFailure] = useState('');
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (!supabase) return;
    let active = true;
    void listGroupCategories().then(
      (data) => {
        if (active) setItems(data);
      },
      (error) => {
        if (active) setFailure(errorFor(error).message);
      },
    );
    return () => {
      active = false;
    };
  }, [version]);
  return {
    items,
    failure,
    refresh: () => {
      setFailure('');
      setVersion((value) => value + 1);
    },
  };
}

const categoryInput = z.object({
  slug: z.string().regex(/^[a-z][a-z0-9-]{1,39}$/),
  label: z.string().trim().min(1).max(40),
});

export async function saveCategory(form: FormData, previous?: GroupCategory) {
  const parsed = categoryInput.safeParse({
    slug: previous?.slug ?? form.get('slug'),
    label: form.get('label'),
  });
  if (!parsed.success)
    throw new AccountError(
      'invalid_category',
      '분야 이름과 영문 식별자를 확인해 주세요.',
    );
  const { error } = await client().rpc('save_group_category', {
    p_slug: parsed.data.slug,
    p_label: parsed.data.label,
    p_active: form.has('active'),
    p_expected_updated_at: previous?.updated_at,
  });
  if (error?.code === '23505')
    throw new AccountError(
      'duplicate_category',
      '이미 쓰는 활동 분야 이름 또는 식별자입니다.',
    );
  if (error?.code === '40001')
    throw new AccountError(
      'stale_category',
      '다른 관리자가 먼저 변경했습니다. 목록을 새로고침해 주세요.',
    );
  if (error)
    throw new AccountError(
      'category_save_failed',
      '활동 분야를 저장하지 못했습니다.',
      true,
    );
}

export async function listCategorySubscriptions() {
  const slugs: string[] = [];
  for (let offset = 0; ; offset += 100) {
    const { data, error } = await client()
      .from('group_category_subscriptions')
      .select('category_slug')
      .order('category_slug')
      .range(offset, offset + 99);
    if (error)
      throw new AccountError(
        'subscriptions_failed',
        '관심 분야를 불러오지 못했습니다.',
        true,
      );
    slugs.push(...data.map((entry) => entry.category_slug));
    if (data.length < 100) return slugs;
  }
}

export async function setCategorySubscription(
  slug: string,
  subscribed: boolean,
) {
  const { error } = await client().rpc('set_group_category_subscription', {
    p_slug: slug,
    p_subscribed: subscribed,
  });
  if (error)
    throw new AccountError(
      'subscription_failed',
      '관심 분야를 저장하지 못했습니다. 활동 분야가 사용 중인지 확인해 주세요.',
      true,
    );
}
