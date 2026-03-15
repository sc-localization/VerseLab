import { createBrowserRouter, Navigate } from 'react-router-dom';
import Auth from '../pages/Auth';
import Dashboard from '../pages/Dashboard';
import Workspace from '../pages/Workspace';
import ProtectedRoute from './ProtectedRoute';
import AdminRoute from './AdminRoute';
import ProjectSettings from '../pages/ProjectSettings';
import Profile from '../pages/Profile';
import MembersManagement from '../pages/admin/MembersManagement';
import InvitationsManagement from '../pages/admin/InvitationsManagement';
import AuditLog from '../pages/admin/AuditLog';
import TaskBrowser from '../pages/TaskBrowser';
import ProjectStats from '../pages/ProjectStats';
import ProjectGlossary from '../pages/ProjectGlossary';
import ProjectReview from '../pages/ProjectReview';

const router = createBrowserRouter([
  { path: '/auth', element: <Auth /> },

  {
    element: <ProtectedRoute />,
    children: [
      { path: '/', element: <Navigate to="/dashboard" replace /> },
      { path: '/dashboard', element: <Dashboard /> },
      { path: '/profile', element: <Profile /> },
      { path: '/projects/:projectId/workspace', element: <Workspace /> },
      { path: '/projects/:projectId/settings', element: <ProjectSettings /> },
      { path: '/projects/:projectId/tasks', element: <TaskBrowser /> },
      { path: '/projects/:projectId/stats', element: <ProjectStats /> },
      { path: '/projects/:projectId/glossary', element: <ProjectGlossary /> },
      { path: '/projects/:projectId/review', element: <ProjectReview /> },

      // Admin routes
      {
        element: <AdminRoute />,
        children: [
          { path: '/admin/members', element: <MembersManagement /> },
          { path: '/admin/invitations', element: <InvitationsManagement /> },
          { path: '/admin/audit-log', element: <AuditLog /> },
        ],
      },
    ],
  },

  { path: '*', element: <Navigate to="/" replace /> },
]);

export default router;
