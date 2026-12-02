import { z } from 'zod';
import { AccountError, client } from '../../shared/auth/account';
import type { Database } from '../../shared/types/database.generated';

export const formats = { offline: '오프라인', online: '온라인' };
export const statusLabels: Record<string, string> = {
  pending: '승인 대기',
  approved: '승인',
  rejected: '거절',
  withdrawn: '신청 취소',
  removed: '참가 해제',
};
export type Group =
  Database['public']['Tables']['group_recruitments']['Row'] & {
    group_categories: { label: string } | null;
  };
const groupFields = '*,group_categories(label)';
export type ApplicationStatus =
  'approved' | 'rejected' | 'withdrawn' | 'removed';
export type GroupStatus = 'open' | 'closed' | 'canceled';
export type Filters = {
  query: string;
  category: string;
  format: string;
  openOnly: boolean;
  freeOnly: boolean;
  startsOn?: string;
  endsOn?: string;
  maxFee?: number;
  minSeats?: number;
  venue?: string;
  recurringOnly?: boolean;
  schoolOnly?: boolean;
};

const pageSize = 20;
const category = z.string().regex(/^[a-z][a-z0-9-]{1,39}$/);
const format = z.enum(['offline', 'online']);
const kind = z.enum(['meetup', 'match']);
const formText = (max: number) => z.string().trim().min(1).max(max);
const groupInput = z
  .object({
    title: formText(100),
    description: formText(2000),
    category,
    starts_at: z.iso.datetime({ local: true, precision: -1 }),
    format,
    venue: formText(160),
    party_name: z.string().trim().max(100),
    kind,
    fee_krw: z.coerce.number().int().min(0).max(10000000),
    capacity: z.coerce.number().int().min(1).max(200),
  })
  .refine((value) => value.kind !== 'match' || value.party_name.length > 0);
const applicationInput = z
  .object({
    party_size: z.coerce.number().int().min(1).max(200),
    party_name: z.string().trim().max(100),
    message: z.string().trim().max(500),
  })
  .refine((value) => value.party_size === 1 || value.party_name.length > 0);

function failure(error: { code: string } | null, fallback: string) {
  if (error?.code === 'PGRST205' || error?.code === 'PGRST202')
    return new AccountError(
      'unconfigured',
      '모임 DB 연결을 기다리고 있습니다.',
    );
  if (error?.code === '42501')
    return new AccountError(
      'forbidden',
      '로그인이나 학교 인증, 또는 모집자 권한을 확인해 주세요.',
    );
  if (error?.code === 'P0002')
    return new AccountError(
      'unavailable',
      '이미 종료됐거나 볼 수 없는 모집 또는 신청입니다.',
    );
  if (error?.code === '23505')
    return new AccountError(
      'duplicate',
      '이미 신청했습니다. 최신 상태를 확인해 주세요.',
    );
  return new AccountError('groups_request_failed', fallback, true);
}

export async function listGroups(
  type: 'meetup' | 'match',
  filters: Filters,
  page: number,
  verifiedSchool?: string | null,
) {
  if (filters.schoolOnly && !verifiedSchool)
    return { items: [], hasNext: false };
  const query = client()
    .from('group_recruitments')
    .select(groupFields)
    .eq('kind', type);
  if (filters.schoolOnly && verifiedSchool)
    query.eq('university_id', verifiedSchool);
  if (filters.query) {
    const literal = filters.query.replace(/[\\%_]/g, '\\$&');
    query.ilike('title', '%' + literal + '%');
  }
  if (filters.category) query.eq('category', filters.category);
  if (filters.format) query.eq('format', filters.format);
  if (filters.freeOnly) query.eq('fee_krw', 0);
  if (filters.startsOn) query.gte('starts_at', filters.startsOn);
  if (filters.endsOn) query.lt('starts_at', filters.endsOn);
  if (filters.maxFee !== undefined) query.lte('fee_krw', filters.maxFee);
  if (filters.minSeats !== undefined)
    query.gte('remaining_seats', filters.minSeats);
  if (filters.venue) {
    const literal = filters.venue.replace(/[\\%_]/g, '\\$&');
    query.ilike('venue', '%' + literal + '%');
  }
  if (filters.recurringOnly) query.not('series_id', 'is', null);
  if (filters.openOnly)
    query
      .eq('status', 'open')
      .gt('remaining_seats', 0)
      .gt('starts_at', new Date().toISOString());
  const { data, error } = await query
    .order('starts_at', { ascending: filters.openOnly })
    .order('id')
    .range(page * pageSize, page * pageSize + pageSize);
  if (error) throw failure(error, '모집 목록을 불러오지 못했습니다.');
  return { items: data.slice(0, pageSize), hasNext: data.length > pageSize };
}

export async function getGroup(id: string) {
  if (!z.uuid().safeParse(id).success) return null;
  const { data, error } = await client()
    .from('group_recruitments')
    .select(groupFields)
    .eq('id', id)
    .maybeSingle();
  if (error) throw failure(error, '모집 정보를 불러오지 못했습니다.');
  return data;
}

export async function saveGroup(form: FormData, group?: Group) {
  const parsed = groupInput.safeParse(Object.fromEntries(form));
  if (!parsed.success)
    throw new AccountError(
      'invalid_group',
      '제목, 날짜, 장소, 정원과 참가비를 확인해 주세요.',
    );
  const values = parsed.data;
  const start = new Date(values.starts_at + '+09:00');
  if (!(start.getTime() > Date.now()))
    throw new AccountError(
      'invalid_start',
      '현재보다 뒤의 모임 시간을 선택해 주세요.',
    );
  const args = {
    p_title: values.title,
    p_description: values.description,
    p_category: values.category,
    p_starts_at: start.toISOString(),
    p_format: values.format,
    p_venue: values.venue,
    p_fee_krw: values.fee_krw,
    p_capacity: values.capacity,
    p_party_name: values.party_name,
    p_school_only: group
      ? group.university_id !== null
      : form.has('school_only'),
  };
  const occurrences = z.coerce
    .number()
    .int()
    .min(1)
    .max(8)
    .parse(form.get('occurrences') ?? 1);
  const { data, error } =
    !group && values.kind === 'meetup' && occurrences > 1
      ? await client().rpc('create_weekly_group_series', {
          ...args,
          p_occurrences: occurrences,
        })
      : await client().rpc('save_group_recruitment', {
          ...args,
          p_kind: values.kind,
          p_id: group?.id,
        });
  if (error)
    throw failure(
      error,
      '저장하지 못했습니다. 승인 인원 이상으로 정원을 설정해 주세요.',
    );
  return data;
}

export async function applyToGroup(id: string, form: FormData) {
  const parsed = applicationInput.safeParse(Object.fromEntries(form));
  if (!parsed.success)
    throw new AccountError(
      'invalid_application',
      '참가 인원과 팀 이름을 확인해 주세요.',
    );
  const { error } = await client().rpc('apply_to_group', {
    p_id: id,
    p_party_size: parsed.data.party_size,
    p_party_name: parsed.data.party_name,
    p_message: parsed.data.message,
  });
  if (error)
    throw failure(
      error,
      '신청하지 못했습니다. 모집 상태와 남은 자리를 확인해 주세요.',
    );
}

export async function getMyApplication(groupId: string, userId: string) {
  const { data, error } = await client()
    .from('group_applications')
    .select('*')
    .eq('group_id', groupId)
    .eq('applicant_id', userId)
    .maybeSingle();
  if (error) throw failure(error, '신청 상태를 불러오지 못했습니다.');
  return data;
}

export async function listApplications(groupId: string, page: number) {
  const start = page * pageSize;
  const { data, error } = await client()
    .from('group_applications')
    .select('*,profiles(nickname)')
    .eq('group_id', groupId)
    .order('created_at')
    .order('id')
    .range(start, start + pageSize);
  if (error) throw failure(error, '참가 신청 목록을 불러오지 못했습니다.');
  return { items: data.slice(0, pageSize), hasNext: data.length > pageSize };
}

export async function setGroupStatus(id: string, status: GroupStatus) {
  const { error } = await client().rpc('set_group_recruitment_status', {
    p_id: id,
    p_status: status,
  });
  if (error) throw failure(error, '모집 상태를 변경하지 못했습니다.');
}

export async function changeApplication(
  groupId: string,
  id: string,
  status: ApplicationStatus,
) {
  const { error } = await client().rpc('change_group_application', {
    p_group_id: groupId,
    p_id: id,
    p_status: status,
  });
  if (error)
    throw failure(
      error,
      '상태를 변경하지 못했습니다. 남은 자리와 모집 상태를 확인해 주세요.',
    );
}

export const groupListPath = (kind: string) =>
  kind === 'match' ? '/groups/matches' : '/groups';
export const groupPath = (id: string, kind: string) =>
  groupListPath(kind) + '/' + id;

export function groupState(group: Group) {
  if (group.status === 'canceled') return '취소됨';
  if (Date.parse(group.starts_at) <= Date.now()) return '종료';
  if (group.status === 'closed' || group.approved_seats >= group.capacity)
    return '모집 마감';
  return '모집 중';
}

export async function listOwnedGroups(userId: string, page: number) {
  const start = page * pageSize;
  const { data, error } = await client()
    .from('group_recruitments')
    .select(groupFields)
    .eq('organizer_id', userId)
    .order('created_at', { ascending: false })
    .order('id')
    .range(start, start + pageSize);
  if (error) throw failure(error, '내 모집을 불러오지 못했습니다.');
  return { items: data.slice(0, pageSize), hasNext: data.length > pageSize };
}

export async function listOwnApplications(userId: string, page: number) {
  const start = page * pageSize;
  const { data, error } = await client()
    .from('group_applications')
    .select('id,status,party_size,group_recruitments(id,title,kind,status)')
    .eq('applicant_id', userId)
    .order('updated_at', { ascending: false })
    .order('id')
    .range(start, start + pageSize);
  if (error) throw failure(error, '내 신청을 불러오지 못했습니다.');
  return { items: data.slice(0, pageSize), hasNext: data.length > pageSize };
}
