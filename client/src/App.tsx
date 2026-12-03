import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ROLES } from '@savat/shared';
import { ThemeProvider } from './context/ThemeContext';
import { I18nProvider } from './i18n/I18nContext';
import { ToastProvider } from './context/ToastContext';
import { AuthProvider } from './context/AuthContext';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { CustomerShell } from './components/layout/CustomerShell';
import { SellerShell } from './components/layout/SellerShell';
import { AdminShell } from './components/layout/AdminShell';

import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { ApplySellerPage } from './pages/auth/ApplySellerPage';

import { HomeFeedPage } from './pages/customer/HomeFeedPage';
import { DiscoverStoresPage } from './pages/customer/DiscoverStoresPage';
import { ExplorePage } from './pages/customer/ExplorePage';
import { ChatsPage } from './pages/customer/ChatsPage';
import { ProfilePage } from './pages/customer/ProfilePage';
import { StorePublicPage } from './pages/customer/StorePublicPage';

import { SellerDashboardPage } from './pages/seller/SellerDashboardPage';
import { SellerProductsPage } from './pages/seller/SellerProductsPage';
import { ContentStudioPage } from './pages/seller/ContentStudioPage';
import {
  SellerOrdersPage,
  SellerMessagesPage,
} from './pages/seller/SellerSectionPages';
import { SellerSettingsPage } from './pages/seller/SellerSettingsPage';

import { AdminOverviewPage } from './pages/admin/AdminOverviewPage';
import { AdminUsersPage } from './pages/admin/AdminUsersPage';
import { AdminSellersPage } from './pages/admin/AdminSellersPage';
import {
  AdminModerationPage,
  AdminOrdersPage,
  AdminReportsPage,
  AdminSettingsPage,
  AdminLogsPage,
} from './pages/admin/AdminOperationsPages';

export function App() {
  return (
    <ThemeProvider>
      <I18nProvider>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              {/* Auth */}
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />

              {/* Customer Panel (5 exact nav sections + public store) */}
              <Route element={<CustomerShell />}>
                <Route path="/" element={<HomeFeedPage />} />
                <Route path="/stores" element={<DiscoverStoresPage />} />
                <Route path="/explore" element={<ExplorePage />} />
                <Route path="/chats" element={<ChatsPage />} />
                <Route path="/profile" element={<ProfilePage />} />
                <Route path="/store/:username" element={<StorePublicPage />} />
                <Route
                  path="/apply-seller"
                  element={
                    <ProtectedRoute>
                      <ApplySellerPage />
                    </ProtectedRoute>
                  }
                />
              </Route>

              {/* Seller Panel (5 exact nav sections + settings) */}
              <Route
                path="/seller"
                element={
                  <ProtectedRoute roles={[ROLES.SELLER]}>
                    <SellerShell />
                  </ProtectedRoute>
                }
              >
                <Route index element={<SellerDashboardPage />} />
                <Route path="products" element={<SellerProductsPage />} />
                <Route path="studio" element={<ContentStudioPage />} />
                <Route path="orders" element={<SellerOrdersPage />} />
                <Route path="messages" element={<SellerMessagesPage />} />
                <Route path="settings" element={<SellerSettingsPage />} />
              </Route>

              {/* Admin Panel */}
              <Route
                path="/admin"
                element={
                  <ProtectedRoute roles={[ROLES.ADMIN, ROLES.MODERATOR]}>
                    <AdminShell />
                  </ProtectedRoute>
                }
              >
                <Route index element={<AdminOverviewPage />} />
                <Route path="users" element={<AdminUsersPage />} />
                <Route path="sellers" element={<AdminSellersPage />} />
                <Route path="moderation" element={<AdminModerationPage />} />
                <Route path="orders" element={<AdminOrdersPage />} />
                <Route path="reports" element={<AdminReportsPage />} />
                <Route path="settings" element={<AdminSettingsPage />} />
                <Route path="logs" element={<AdminLogsPage />} />
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </I18nProvider>
    </ThemeProvider>
  );
}

export default App;
