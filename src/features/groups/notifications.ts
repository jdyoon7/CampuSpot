import { useEffect } from 'react';
import { AccountError, client } from '../../shared/auth/account';

const pageSize = 20;

export function useGroupRealtime(
  userId: string | undefined,
  onChange: (groupId?: string) => void,
  refreshOnConnect = true,
) {
  useEffect(() => {
    if (!userId) return;
    const db = client();
    const subscription = db
      .channel('group-notifications:' + crypto.randomUUID())
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'group_notifications',
          filter: 'recipient_id=eq.' + userId,
        },
        ({ new: notification }) => onChange(notification.group_id),
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED' && refreshOnConnect) onChange();
      });
    return () => {
      void db.removeChannel(subscription);
    };
  }, [userId, onChange, refreshOnConnect]);
}

export async function listGroupNotifications(userId: string, page: number) {
  const start = page * pageSize;
  const { data, error } = await client()
    .from('group_notifications')
    .select('id,kind,created_at,read_at,group_recruitments(id,title,kind)')
    .eq('recipient_id', userId)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .range(start, start + pageSize);
  if (error)
    throw new AccountError(
      'group_alerts_failed',
      '모임 알림을 불러오지 못했습니다.',
      true,
    );
  return { items: data.slice(0, pageSize), hasNext: data.length > pageSize };
}

export async function markGroupNotificationRead(id: string) {
  const { error } = await client().rpc('read_group_notification', { p_id: id });
  if (error)
    throw new AccountError(
      'group_read_failed',
      '읽음 상태를 저장하지 못했습니다.',
      true,
    );
}
