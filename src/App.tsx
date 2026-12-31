import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { ToastContainer } from './components/ui';
import Dashboard from './pages/Dashboard';
import CaneProcurementPage from './pages/CaneProcurement';
import ProductsBatchPage from './pages/ProductsBatch';
import ReviewGradePage from './pages/ReviewGrade';
import PackingInventoryPage from './pages/PackingInventory';
import WholesaleOrdersPage from './pages/WholesaleOrders';
import CostsAccountsPage from './pages/CostsAccounts';
import ReportsPage from './pages/Reports';
import AssistantPage from './pages/Assistant';
import CommunicationsPage from './pages/Communications';
import SettingsPage from './pages/Settings';

export default function App() {
  return (
    <BrowserRouter>
      <Layout>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/procurement" element={<CaneProcurementPage />} />
          <Route path="/batches" element={<ProductsBatchPage />} />
          <Route path="/review" element={<ReviewGradePage />} />
          <Route path="/packing" element={<PackingInventoryPage />} />
          <Route path="/orders" element={<WholesaleOrdersPage />} />
          <Route path="/accounts" element={<CostsAccountsPage />} />
          <Route path="/reports" element={<ReportsPage />} />
          <Route path="/assistant" element={<AssistantPage />} />
          <Route path="/communications" element={<CommunicationsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Layout>
      <ToastContainer />
    </BrowserRouter>
  );
}
