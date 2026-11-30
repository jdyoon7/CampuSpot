import { AccountPage } from '../features/auth/AccountPage';
import { NavLink, Route, Routes } from 'react-router-dom';
import {
  House,
  Users,
  CalendarDays,
  BadgePercent,
  MessageSquare,
  UserRound,
} from 'lucide-react';
import { groupsRoutes } from '../features/groups/routes';
import { eventsRoutes } from '../features/events/routes';
import { discountsRoutes } from '../features/discounts/routes';
import { AdminPage } from '../features/admin/AdminPage';
import { HomePage } from '../features/home/HomePage';
import { CommunityPage } from '../features/community/CommunityPage';
import '../styles/core-pages.css';
export function App() {
  return (
    <>
      <nav aria-label="주 메뉴">
        <NavLink to="/" end>
          <House size={20} />홈
        </NavLink>
        <NavLink to="/groups">
          <Users size={20} />
          모임
        </NavLink>
        <NavLink to="/events">
          <CalendarDays size={20} />
          행사·장소
        </NavLink>
        <NavLink to="/discounts">
          <BadgePercent size={20} />
          할인·혜택
        </NavLink>
        <NavLink to="/community">
          <MessageSquare size={20} aria-hidden="true" />
          자유게시판
        </NavLink>
        <NavLink to="/me">
          <UserRound size={20} />
          마이페이지
        </NavLink>
      </nav>
      <main>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="/community" element={<CommunityPage />} />
          <Route path="/community/:postId" element={<CommunityPage />} />
          {groupsRoutes}
          {eventsRoutes}
          {discountsRoutes}
          <Route path="/me" element={<AccountPage />} />
          <Route path="/me/reset" element={<AccountPage />} />
          <Route path="*" element={<h1>페이지를 찾을 수 없습니다.</h1>} />
        </Routes>
      </main>
    </>
  );
}
