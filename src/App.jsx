import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import StudentDatabase from './pages/StudentDatabase';
import Scheduler from './pages/Scheduler';
import Settings from './pages/Settings';
import UserManagement from './pages/UserManagement';
import Login from './pages/Login';
import ActivityForm from './pages/ActivityForm';
import MonitoringList from './pages/MonitoringList';
import LeadsRecap from './pages/LeadsRecap';
import Guidance from './pages/Guidance';
import MonevRecap from './pages/MonevRecap';
import LoginLogs from './pages/LoginLogs';
import TeamChat from './pages/TeamChat';
import ArrivalTracking from './pages/ArrivalTracking';
import Leaderboard from './pages/Leaderboard';
import ProgressReferral from './pages/ProgressReferral';
import ReferralMonitoring from './pages/ReferralMonitoring';
import MonthlyMonitoring from './pages/MonthlyMonitoring';
import TeamNotes from './pages/TeamNotes';
import ReceiptAssignments from './pages/ReceiptAssignments';
import { useStore } from './store/useStore';

// ProtectedRoute Wrapper
const ProtectedRoute = ({ children }) => {
  const isAuthenticated = useStore((state) => state.isAuthenticated);
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return <Layout>{children}</Layout>;
};

function App() {
  return (
    <Router>
      <Routes>
        {/* Public Route */}
        <Route path="/login" element={<Login />} />

        {/* Protected Routes */}
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
        <Route path="/database" element={<ProtectedRoute><StudentDatabase /></ProtectedRoute>} />
        <Route path="/scheduler" element={<ProtectedRoute><Scheduler /></ProtectedRoute>} />
        <Route path="/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />
        <Route path="/users" element={<ProtectedRoute><UserManagement /></ProtectedRoute>} />
        <Route path="/activity" element={<ProtectedRoute><ActivityForm /></ProtectedRoute>} />
        <Route path="/monitoring" element={<ProtectedRoute><MonitoringList /></ProtectedRoute>} />
        <Route path="/recap" element={<ProtectedRoute><LeadsRecap /></ProtectedRoute>} />
        <Route path="/monev-recap" element={<ProtectedRoute><MonevRecap /></ProtectedRoute>} />
        <Route path="/login-logs" element={<ProtectedRoute><LoginLogs /></ProtectedRoute>} />
        <Route path="/guidance" element={<ProtectedRoute><Guidance /></ProtectedRoute>} />
        <Route path="/chat" element={<ProtectedRoute><TeamChat /></ProtectedRoute>} />
        <Route path="/arrival" element={<ProtectedRoute><ArrivalTracking /></ProtectedRoute>} />
        <Route path="/leaderboard" element={<ProtectedRoute><Leaderboard /></ProtectedRoute>} />
        <Route path="/progress-referral" element={<ProtectedRoute><ProgressReferral /></ProtectedRoute>} />
        <Route path="/referral-monitoring" element={<ProtectedRoute><ReferralMonitoring /></ProtectedRoute>} />
        <Route path="/monthly-monitoring" element={<ProtectedRoute><MonthlyMonitoring /></ProtectedRoute>} />
        <Route path="/notes" element={<ProtectedRoute><TeamNotes /></ProtectedRoute>} />
        <Route path="/receipt-assignments" element={<ProtectedRoute><ReceiptAssignments /></ProtectedRoute>} />
      </Routes>
    </Router>
  );
}

export default App;
