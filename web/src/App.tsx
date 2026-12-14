import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import AdminLayout from './pages/admin/AdminLayout';
import ClientsPage from './pages/admin/ClientsPage';
import EventsPage from './pages/admin/EventsPage';
import SyncPage from './pages/admin/SyncPage';
import UsersPage from './pages/admin/UsersPage';
import ConsentPage from './pages/ConsentPage';
import ErrorPage from './pages/ErrorPage';
import LoginPage from './pages/LoginPage';
import SelectAccountPage from './pages/SelectAccountPage';
import MePage from './pages/MePage';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/me" element={<MePage />} />
        <Route path="/select-account" element={<SelectAccountPage />} />
        <Route path="/consent" element={<ConsentPage />} />
        <Route path="/error" element={<ErrorPage />} />
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<Navigate to="clients" replace />} />
          <Route path="clients" element={<ClientsPage />} />
          <Route path="users" element={<UsersPage />} />
          <Route path="events" element={<EventsPage />} />
          <Route path="sync" element={<SyncPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
