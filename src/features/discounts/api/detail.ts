import { z } from 'zod';
import { AccountError, client } from '../../../shared/auth/account';

export const offerPath = (id: string) => '/discounts/offers/' + id;

export async function getPublicOffer(id: string) {
  if (!z.uuid().safeParse(id).success) return null;
  const { data, error } = await client()
    .rpc('get_public_discount_offer', { p_offer_id: id })
    .maybeSingle();
  if (error)
    throw new AccountError(
      'offer_failed',
      '혜택을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.',
      true,
    );
  return data;
}
