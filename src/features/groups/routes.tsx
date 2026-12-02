import { Route } from 'react-router-dom';
import GroupsPage from './GroupsPage';
import { GroupCreatePage } from './GroupForm';
import { GroupDetailPage } from './GroupDetailPage';
import { MyGroupsPage } from './MyGroupsPage';
import { GroupNotificationsPage } from './GroupNotificationsPage';
import { GroupCategoriesAdminPage } from './GroupCategoriesAdminPage';
import './groups.css';

export const groupsRoutes = (
  <>
    <Route path="/groups" element={<GroupsPage />} />
    <Route path="/groups/categories" element={<GroupCategoriesAdminPage />} />
    <Route path="/groups/notifications" element={<GroupNotificationsPage />} />
    <Route path="/groups/mine" element={<MyGroupsPage />} />
    <Route path="/groups/new" element={<GroupCreatePage kind="meetup" />} />
    <Route
      path="/groups/:groupId"
      element={<GroupDetailPage kind="meetup" />}
    />
    <Route path="/groups/matches" element={<GroupsPage kind="match" />} />
    <Route
      path="/groups/matches/new"
      element={<GroupCreatePage kind="match" />}
    />
    <Route
      path="/groups/matches/:groupId"
      element={<GroupDetailPage kind="match" />}
    />
  </>
);
